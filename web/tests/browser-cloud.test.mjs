import assert from "node:assert/strict";
import { test } from "node:test";
import example from "../app/example.json" with { type: "json" };
import { runBrowserCloud } from "../app/browser-cloud.ts";

const settings = { baseUrl: "https://provider.example/v1/", apiKey: "test-only-key", model: "test-model" };
const scenario = { ...example, rounds: 1 };

test("browser cloud mode sends the key only as a bearer header and keeps it out of traces", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://provider.example/v1/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer test-only-key");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(JSON.parse(options.body).model, "test-model");
    assert.ok(!options.body.includes(settings.apiKey));
    return Response.json({ choices: [{ message: {
      content: '{"max_budget_percent":0,"exit_after_step":1}',
    } }] });
  });
  const result = await runBrowserCloud(scenario, "generated", settings);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(result.fallback_rate, 0);
  assert.equal(result.trace.model, "test-model");
  assert.ok(!JSON.stringify(result).includes(settings.apiKey));
});

test("browser cloud mode rejects unsafe URLs before sending the key", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  for (const baseUrl of ["http://provider.example/v1", "https://user@provider.example/v1", "https://provider.example/v1?key=x"]) {
    await assert.rejects(runBrowserCloud(scenario, "generated", { ...settings, baseUrl }), /HTTPS API base URL/);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("provider failures preserve the rule-based result and omit provider response bodies", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(settings.apiKey, { status: 401 }));
  const result = await runBrowserCloud(scenario, "generated", settings);
  assert.deepEqual(result.simulation, result.baseline);
  assert.match(result.provider_error, /HTTP 401/);
  assert.ok(!JSON.stringify(result).includes(settings.apiKey));
});
