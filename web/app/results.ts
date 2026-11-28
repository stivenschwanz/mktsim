export type Unit = "BRL" | "ratio" | "count";
export type Distribution = {
  metric: { name: string; unit: Unit; formula: string };
  mean: number;
  p05: number;
  p50: number;
  p95: number;
  samples: number[];
};

export type Result = {
  experiment: { scenario: { name: string }; seed: number; rounds: number };
  distributions: Distribution[];
};

export function formatMetric(value: number, unit: Unit) {
  const options: Intl.NumberFormatOptions =
    unit === "BRL"
      ? { style: "currency", currency: "BRL" }
      : { style: unit === "ratio" ? "percent" : "decimal", maximumFractionDigits: 2 };
  return new Intl.NumberFormat("en-US", options).format(value);
}

export function histogram(samples: number[], buckets = 12) {
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  if (min === max) return { min, max, counts: [samples.length] };
  const counts = Array<number>(buckets).fill(0);
  for (const sample of samples) {
    const index = Math.min(buckets - 1, Math.floor(((sample - min) / (max - min)) * buckets));
    counts[index]++;
  }
  return { min, max, counts };
}


export type Comparison = {
  baseline: Result;
  simulation: Result;
  trace: unknown;
  model_calls: number;
  failed_model_calls: number;
  provider_error?: string;
  fallback_rate: number;
  elapsed_seconds: number;
};
