import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMetric, histogram } from "../app/results.ts";

test("histogram includes the maximum and preserves sample count", () => {
  assert.deepEqual(histogram([0, 1, 2, 3, 4], 2), { min: 0, max: 4, counts: [2, 3] });
});

test("constant distributions use a single bucket", () => {
  assert.deepEqual(histogram([5, 5]), { min: 5, max: 5, counts: [2] });
});

test("conversion displays as a localized percentage", () => {
  assert.equal(formatMetric(0.251, "ratio"), "25.1%");
});
