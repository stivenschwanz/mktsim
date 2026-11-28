"use client";

import { useState } from "react";
import { type Distribution, type Result, formatMetric, histogram } from "./results";

async function request(operation: string, body?: string) {
  if (process.env.NEXT_PUBLIC_STATIC_SIMULATION === "1") {
    if (operation === "example") return (await import("./example.json")).default;
    const { simulateInBrowser } = await import("./browser-simulation");
    return simulateInBrowser(JSON.parse(body ?? ""));
  }
  const response = await fetch("/api/kargueiro/" + operation, body === undefined ? undefined : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const data = await response.json();
  if (!response.ok) {
    const message = Array.isArray(data.detail)
      ? data.detail.map((issue: { loc: Array<string | number>; msg: string }) =>
          issue.loc.slice(1).join(".") + " — " + issue.msg).join("\n")
      : data.detail;
    throw new Error(message || "The request failed.");
  }
  return data;
}

function MetricCard({ series }: { series: Distribution }) {
  const { min, max, counts } = histogram(series.samples);
  const peak = Math.max(...counts);
  const format = (value: number) => formatMetric(value, series.metric.unit);
  return (
    <article className="metric">
      <h4>{series.metric.name}</h4>
      <div className="mean">{format(series.mean)}</div>
      <span className="muted">Average per round</span>
      <div className="histogram" role="img" aria-label={"Distribution of " + series.metric.name}>
        {counts.map((count, index) =>
          <span key={index} style={{ height: (count / peak) * 100 + "%" }} title={count === 1 ? "1 round" : count + " rounds"} />)}
      </div>
      <div className="axis"><span>{format(min)}</span><span>{format(max)}</span></div>
      <dl className="percentiles">
        {([["P05", series.p05], ["Median", series.p50], ["P95", series.p95]] as const).map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{format(value)}</dd></div>)}
      </dl>
    </article>
  );
}

export default function Home() {
  const [draft, setDraft] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function act(operation: "example" | "simulate") {
    setBusy(operation);
    setError("");
    try {
      if (operation === "example") {
        setDraft(JSON.stringify(await request(operation), null, 2));
      } else {
        let experiment;
        try {
          experiment = JSON.parse(draft);
        } catch {
          throw new Error("The scenario contains invalid JSON.");
        }
        const result: Result = await request(operation, JSON.stringify(experiment));
        setResults((previous) => [result, ...previous].slice(0, 2));
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "An unexpected error occurred.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main>
      <header><p className="brand">KARGUEIRO</p><h1>Market Simulation</h1></header>
      <div className="workspace">
        <section className="editor" aria-labelledby="editor-title">
          <h2 id="editor-title">Scenario</h2>
          <label htmlFor="scenario">JSON configuration</label>
          <textarea id="scenario" value={draft} onChange={(event) => setDraft(event.target.value)}
            placeholder="Load the buying and selling example or paste your own scenario." spellCheck={false} />
          <div className="actions">
            <button type="button" disabled={!!busy} onClick={() => void act("example")}>Load example</button>
            <button type="button" className="primary" disabled={!!busy || !draft.trim()}
              onClick={() => void act("simulate")}>Simulate</button>
          </div>
          {busy && <p role="status">{busy === "simulate" ? "Running simulation…" : "Loading scenario…"}</p>}
          {error && <p role="alert" className="error">{error}</p>}
        </section>
        <section className="output" aria-labelledby="results-title" aria-live="polite">
          <h2 id="results-title">Results</h2>
          {results.length === 0 && <p className="empty">Run a scenario to see distributions and percentiles.</p>}
          {results.map((result, index) =>
            <div className="run" key={index}>
              <h3>{result.experiment.scenario.name}</h3>
              <p className="muted">{index === 0 ? "Latest run" : "Previous run"} · {result.experiment.rounds} {result.experiment.rounds === 1 ? "round" : "rounds"} · seed {result.experiment.seed}</p>
              <div className="metrics">{result.distributions.map((series) =>
                <MetricCard key={series.metric.name} series={series} />)}</div>
            </div>)}
        </section>
      </div>
    </main>
  );
}
