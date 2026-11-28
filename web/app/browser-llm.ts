import { z } from "zod";
import { parseExperiment, ruleBasedDecision, simulateInBrowser, simulateMarket } from "./browser-simulation.ts";
import type { BuyerAction } from "./browser-simulation.ts";
import type { Comparison } from "./results.ts";

export const browserModel = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
export type LlmMode = "generated" | "live";
type Complete = (prompt: string, schema: string) => Promise<string>;

const generatedPolicy = z.strictObject({
  max_budget_percent: z.number().int().min(0).max(100),
  exit_after_step: z.number().int().min(1).max(365).nullable(),
});
const liveDecision = z.strictObject({ action: z.enum(["buy", "wait", "exit"]) });

export function parseLlmExperiment(input: unknown) {
  const experiment = parseExperiment(input);
  const { scenario, rounds } = experiment;
  if (rounds * scenario.buyers.count * scenario.rules.steps > 5000) {
    throw new Error("Use at most 5,000 possible buyer decisions in LLM mode. Try setting rounds to 2.");
  }
  return experiment;
}

export async function compareBrowserPolicies(
  input: ReturnType<typeof parseLlmExperiment>,
  mode: LlmMode,
  complete: Complete,
  model = browserModel,
): Promise<Comparison> {
  const start = performance.now();
  const profile = JSON.stringify(input.scenario.buyers);
  const baseline = simulateInBrowser(input, true);
  const simulation = simulateMarket(input, true, true);
  const decisions = [];
  let calls = 0;
  let failures = 0;
  let fallbacks = 0;

  async function ask<T extends z.ZodType>(prompt: string, schema: T): Promise<z.output<T> | undefined> {
    calls++;
    try {
      return schema.parse(JSON.parse(await complete(prompt, JSON.stringify(z.toJSONSchema(schema)))));
    } catch {
      failures++;
      return undefined;
    }
  }

  const generated = mode === "generated" ? await ask(
    `Buyer profile: ${profile}. Select the maximum percentage of each buyer's budget to spend, and the step at which they exit if the offer is too expensive. Use null for no early exit.`,
    generatedPolicy,
  ) : undefined;

  let next = simulation.next();
  while (!next.done) {
    const observation = next.value;
    const { budget_cents, asking_price_cents, step } = observation;
    let action: BuyerAction | undefined;
    if (generated) {
      if (asking_price_cents * 100 <= budget_cents * generated.max_budget_percent) action = "buy";
      else action = generated.exit_after_step !== null && step >= generated.exit_after_step ? "exit" : "wait";
    } else if (mode === "live" && calls < 10 && performance.now() - start < 25_000) {
      action = (await ask(
        `Buyer profile: ${profile}. Observation: ${JSON.stringify(observation)}. Choose buy, wait for another offer, or exit the round. Stay within the budget.`,
        liveDecision,
      ))?.action;
    }

    const fallback = action === undefined || (action === "buy" && asking_price_cents > budget_cents);
    if (fallback) {
      fallbacks++;
      action = ruleBasedDecision(observation);
    }
    const decision = action ?? ruleBasedDecision(observation);
    decisions.push({ observation, action: decision, fallback });
    next = simulation.next(decision);
  }

  return {
    baseline,
    simulation: next.value,
    trace: { engine: "browser-v1", model, mode, experiment: input, generated_policy: generated, decisions },
    model_calls: calls,
    failed_model_calls: failures,
    fallback_rate: fallbacks / Math.max(decisions.length, 1),
    elapsed_seconds: (performance.now() - start) / 1000,
  };
}

export async function runBrowserLlm(input: unknown, mode: LlmMode, progress: (message: string) => void) {
  const experiment = parseLlmExperiment(input);
  if (!navigator.gpu) {
    throw new Error("Browser LLM mode needs WebGPU. Try a WebGPU-capable browser or select Rule-based.");
  }
  const { CreateMLCEngine } = await import("@mlc-ai/web-llm");
  let engine;
  try {
    engine = await CreateMLCEngine(browserModel, {
      initProgressCallback: ({ progress: fraction }) =>
        progress(`Loading model… ${Math.min(100, Math.round(fraction * 100))}%`),
    });
  } catch {
    throw new Error("Could not load the browser model. Check WebGPU support, available memory, and access to the model download.");
  }
  progress("Running simulation…");
  try {
    return await compareBrowserPolicies(experiment, mode, async (prompt, schema) => {
      const response = await engine.chat.completions.create({
        messages: [
          { role: "system", content: "Model a buyer in a market simulation. Return only the requested JSON." },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_object", schema },
        temperature: 0,
        max_tokens: 96,
      });
      return response.choices[0]?.message.content ?? "";
    });
  } finally {
    await engine.unload();
  }
}
