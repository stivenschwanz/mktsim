import assert from "node:assert/strict";
import { test } from "node:test";
import example from "../app/example.json" with { type: "json" };
import { simulateInBrowser } from "../app/browser-simulation.ts";

test("the bundled scenario runs without a server and is reproducible", () => {
  const result = simulateInBrowser(example);
  assert.deepEqual(result, simulateInBrowser(example));
  assert.equal(result.experiment.seed, 42);
  assert.deepEqual(result.distributions.map(({ samples }) => samples.length), [200, 200, 200]);
});

test("fixed prices respect stock and calculate all three metrics", () => {
  const input = structuredClone(example);
  input.rounds = 1;
  input.scenario.buyers.count = 3;
  input.scenario.buyers.willingness_to_pay = { minimum: 80, maximum: 80 };
  input.scenario.sellers.count = 1;
  input.scenario.sellers.units_per_seller = 2;
  input.scenario.sellers.asking_price = { minimum: 80, maximum: 80 };
  input.scenario.rules.matching = "cheapest_available_seller";
  assert.deepEqual(simulateInBrowser(input).distributions.map(({ mean }) => mean), [160, 1, 2]);
});

test("unsupported metric formulas are rejected", () => {
  const input = structuredClone(example);
  for (const formula of ["COUNT(other)", "COUNT(sales)\n"]) {
    input.scenario.metrics[0].formula = formula;
    assert.throws(() => simulateInBrowser(input), /Invalid formula/);
  }
});

test("browser LLM modes compare against seeded controls and validate decisions", async () => {
  const { compareBrowserPolicies, parseLlmExperiment } = await import("../app/browser-llm.ts");
  const input = structuredClone(example);
  input.rounds = 1;
  const experiment = parseLlmExperiment(input);

  const generated = await compareBrowserPolicies(experiment, "generated", async (_prompt, schema) => {
    assert.ok(JSON.parse(schema).properties.max_budget_percent);
    return '{"max_budget_percent":0,"exit_after_step":1}';
  });
  assert.equal(generated.model_calls, 1);
  assert.equal(generated.fallback_rate, 0);
  assert.equal(generated.simulation.distributions[0].mean, 0);
  assert.ok(generated.baseline.distributions[0].mean > 0);

  const live = await compareBrowserPolicies(experiment, "live", async (_prompt, schema) => {
    assert.ok(JSON.parse(schema).properties.action);
    return '{"action":"unsupported"}';
  });
  assert.equal(live.model_calls, 10);
  assert.equal(live.failed_model_calls, 10);
  assert.equal(live.fallback_rate, 1);
  assert.deepEqual(live.simulation, live.baseline);
  assert.throws(() => parseLlmExperiment(example), /5,000/);
});
