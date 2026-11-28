import { z } from "zod";
import type { Result } from "./results.ts";

const count = z.number().int().min(1).max(500);
const money = z.union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/).transform(Number)])
  .pipe(z.number().min(0).max(1_000_000))
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    "Use até duas casas decimais.");
const range = z.strictObject({ minimum: money, maximum: money })
  .refine(({ minimum, maximum }) => minimum <= maximum, "O mínimo deve ser menor ou igual ao máximo.");
const profile = { description: z.string().min(1).max(300), count };
const atom = String.raw`(?:COUNT\((?:attempts|sales)\)|SUM\(sales\.price\))`;
const metric = z.strictObject({
  name: z.string().min(1).max(60),
  unit: z.enum(["BRL", "ratio", "count"]),
  formula: z.string().regex(new RegExp(`^${atom}(?: / ${atom})?(?![\\s\\S])`), "Fórmula inválida."),
});
const experiment = z.strictObject({
  rounds: z.number().int().min(1).max(1000).default(200),
  seed: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(42),
  scenario: z.strictObject({
    name: z.string().min(1).max(100),
    buyers: z.strictObject({ ...profile, willingness_to_pay: range }),
    sellers: z.strictObject({ ...profile, asking_price: range, units_per_seller: count }),
    rules: z.strictObject({
      matching: z.enum(["random_available_seller", "cheapest_available_seller"]),
      steps: z.number().int().min(1).max(365),
    }),
    metrics: z.array(metric).min(1).max(12).refine(
      (metrics) => new Set(metrics.map(({ name }) => name)).size === metrics.length,
      "Os nomes das métricas devem ser únicos.",
    ),
  }),
}).refine(({ scenario, rounds }) =>
  rounds * (scenario.buyers.count * scenario.rules.steps + scenario.sellers.count) <= 4_000_000,
  "Reduza as rodadas, os passos ou o tamanho da população.");

function randomIndex(seed: number) {
  // Park–Miller generator with a nonzero initial state and safe integer arithmetic.
  let state = seed % 2147483646 + 1;
  return (limit: number) => {
    state = (state * 16807) % 2147483647;
    return Math.floor((state - 1) / 2147483646 * limit);
  };
}

function percentile(sorted: number[], fraction: number) {
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.min(lower + 1, sorted.length - 1);
  return sorted[lower] + (position - lower) * (sorted[upper] - sorted[lower]);
}

export function simulateInBrowser(input: unknown): Result {
  const parsed = experiment.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map(({ path, message }) => path.join(".") + " — " + message).join("\n"));
  }
  const { scenario, seed, rounds } = parsed.data;
  const random = randomIndex(seed);
  const price = ({ minimum, maximum }: z.output<typeof range>) => {
    const cents = Math.round(minimum * 100);
    return cents + random(Math.round(maximum * 100) - cents + 1);
  };
  const randomMatching = scenario.rules.matching === "random_available_seller";
  const distributions = scenario.metrics.map((metric) => ({ metric, samples: [] as number[] }));

  for (let round = 0; round < rounds; round++) {
    let buyers = Array.from({ length: scenario.buyers.count }, () => price(scenario.buyers.willingness_to_pay));
    const sellers = Array.from({ length: scenario.sellers.count }, () => ({
      price: price(scenario.sellers.asking_price),
      stock: scenario.sellers.units_per_seller,
    }));
    if (!randomMatching) sellers.sort((a, b) => b.price - a.price);

    let attempts = 0;
    let sales = 0;
    let revenue = 0;
    for (let step = 0; step < scenario.rules.steps && buyers.length && sellers.length; step++) {
      for (let i = buyers.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [buyers[i], buyers[j]] = [buyers[j], buyers[i]];
      }
      const remaining: number[] = [];
      for (const budget of buyers) {
        if (!sellers.length) break;
        const index = randomMatching ? random(sellers.length) : sellers.length - 1;
        const seller = sellers[index];
        attempts++;
        if (budget < seller.price) {
          remaining.push(budget);
          continue;
        }
        sales++;
        revenue += seller.price;
        if (--seller.stock === 0) {
          sellers[index] = sellers[sellers.length - 1];
          sellers.pop();
        }
      }
      buyers = remaining;
    }

    const totals: Record<string, number> = {
      "COUNT(attempts)": attempts,
      "COUNT(sales)": sales,
      "SUM(sales.price)": revenue / 100,
    };
    for (const { metric, samples } of distributions) {
      const [numerator, denominator] = metric.formula.split(" / ");
      const divisor = denominator ? totals[denominator] : 1;
      samples.push(divisor ? totals[numerator] / divisor : 0);
    }
  }

  return {
    experiment: parsed.data,
    distributions: distributions.map(({ metric, samples }) => {
      const ordered = [...samples].sort((a, b) => a - b);
      return {
        metric,
        samples,
        mean: samples.reduce((sum, sample) => sum + sample, 0) / rounds,
        p05: percentile(ordered, 0.05),
        p50: percentile(ordered, 0.5),
        p95: percentile(ordered, 0.95),
      };
    }),
  };
}
