"use client";

import { useRef, useState } from "react";
import { type Comparison, type Distribution, type Result, formatMetric, histogram } from "./results";

const staticSimulation = process.env.NEXT_PUBLIC_STATIC_SIMULATION === "1";

async function request(operation: string, body?: string) {
  if (staticSimulation) {
    if (operation === "example") return (await import("./example.json")).default;
    const { simulateInBrowser } = await import("./browser-simulation");
    return simulateInBrowser(JSON.parse(body ?? ""));
  }
  const response = await fetch("/api/mktsim/" + operation, body === undefined ? undefined : {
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
  const [progress, setProgress] = useState("");
  const [mode, setMode] = useState("rules");
  const [provider, setProvider] = useState<"local" | "cloud">("local");
  const [ollamaModel, setOllamaModel] = useState("qwen2.5:1.5b");
  const [cloudModel, setCloudModel] = useState("");
  const [cloudUrl, setCloudUrl] = useState("");
  const cloudKey = useRef<HTMLInputElement>(null);
  const [comparisonLabel, setComparisonLabel] = useState("");
  const model = provider === "cloud" ? cloudModel : ollamaModel;
  const [comparison, setComparison] = useState<Comparison>();

  function downloadTrace() {
    if (!comparison) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(comparison.trace, null, 2)], {
      type: "application/json",
    }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "mktsim-decision-trace.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function act(operation: "example" | "simulate") {
    setBusy(operation);
    setError("");
    setProgress("");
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
        if (mode === "generated" || mode === "live") {
          let result: Comparison;
          if (staticSimulation && provider === "cloud") {
            setProgress("Calling the cloud model…");
            const { runBrowserCloud } = await import("./browser-cloud");
            result = await runBrowserCloud(experiment, mode, {
              baseUrl: cloudUrl,
              apiKey: cloudKey.current?.value ?? "",
              model,
            });
          } else if (staticSimulation) {
            setProgress("Preparing browser model…");
            const { runBrowserLlm } = await import("./browser-llm");
            result = await runBrowserLlm(experiment, mode, setProgress);
          } else {
            result = await request("simulate/llm", JSON.stringify({
              experiment, mode, provider: provider === "local" ? "ollama" : "cloud", model: model.trim(),
            }));
          }
          setComparisonLabel(provider === "cloud" ? "Cloud LLM buyer policy" : staticSimulation ? "Browser LLM buyer policy" : "Ollama buyer policy");
          setComparison(result);
          setResults([result.simulation, result.baseline]);
        } else {
          const result: Result = await request(operation, JSON.stringify(experiment));
          setResults((previous) => [result, ...(comparison ? [] : previous)].slice(0, 2));
          setComparison(undefined);
        }
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "An unexpected error occurred.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main>
      <header><p className="brand">MKTSIM</p><h1>Market Simulation</h1></header>
      <div className="workspace">
        <section className="editor" aria-labelledby="editor-title">
          <h2 id="editor-title">Scenario</h2>
          <label htmlFor="scenario">JSON configuration</label>
          <textarea id="scenario" value={draft} onChange={(event) => setDraft(event.target.value)}
            placeholder="Load the buying and selling example or paste your own scenario." spellCheck={false} />
          <div className="behavior">
              <label htmlFor="buyer-behavior">Buyer behavior</label>
              <select id="buyer-behavior" value={mode} disabled={!!busy}
                onChange={(event) => setMode(event.target.value)}>
                <option value="rules">Rule-based</option>
                <option value="generated">LLM-generated rules</option>
                <option value="live">Live LLM decisions</option>
              </select>
              {mode !== "rules" && <>
                <label htmlFor="llm-provider">LLM provider</label>
                <select id="llm-provider" value={provider} disabled={!!busy}
                  onChange={(event) => setProvider(event.target.value === "cloud" ? "cloud" : "local")}>
                  <option value="local">{staticSimulation ? "On-device WebLLM" : "Local Ollama"}</option>
                  <option value="cloud">{staticSimulation ? "Cloud LLM with your API key" : "Cloud LLM via FastAPI"}</option>
                </select>
                {staticSimulation && provider === "cloud" && <>
                  <label htmlFor="cloud-url">Provider API base URL (MKTSIM_CLOUD_LLM_URL)</label>
                  <input id="cloud-url" type="url" value={cloudUrl} disabled={!!busy}
                    placeholder="https://provider.example/v1" onChange={(event) => setCloudUrl(event.target.value)} />
                  <label htmlFor="cloud-key">Provider API key (MKTSIM_CLOUD_LLM_API_KEY)</label>
                  <input id="cloud-key" ref={cloudKey} type="password" autoComplete="off" disabled={!!busy} />
                  <p className="muted">Use a provider you trust that allows browser requests from this site. Your browser sends the key and buyer data directly to that provider.</p>
                </>}
                {(!staticSimulation || provider === "cloud") && <>
                  <label htmlFor="llm-model">{provider === "cloud" ? "Cloud model ID" : "Ollama model"}</label>
                  <input id="llm-model" value={model} disabled={!!busy}
                    onChange={(event) => (provider === "cloud" ? setCloudModel : setOllamaModel)(event.target.value)} />
                </>}
                {staticSimulation && provider === "local" && <p className="muted">Runs on this device with WebGPU. The first run downloads the Qwen model.</p>}
                {!staticSimulation && provider === "cloud" && <p className="muted">Buyer profiles and model observations are sent to the server’s configured provider.</p>}
                <p className="muted">Use up to 5,000 possible buyer decisions. Try setting rounds to 2. Live mode requests up to 10 model decisions per run.</p>
              </>}
          </div>
          <div className="actions">
            <button type="button" disabled={!!busy} onClick={() => void act("example")}>Load example</button>
            <button type="button" className="primary" disabled={!!busy || !draft.trim() || ((!staticSimulation || provider === "cloud") && mode !== "rules" && !model.trim())}
              onClick={() => void act("simulate")}>Simulate</button>
          </div>
          {busy && <p role="status">{progress || (busy === "simulate" ? "Running simulation…" : "Loading scenario…")}</p>}
          {error && <p role="alert" className="error">{error}</p>}
        </section>
        <section className="output" aria-labelledby="results-title" aria-live="polite">
          <h2 id="results-title">Results</h2>
          {results.length === 0 && <p className="empty">Run a scenario to see distributions and percentiles.</p>}
          {comparison && (
            <div className="run">
              <p className="muted">
                Model calls: {comparison.model_calls} · Failed calls: {comparison.failed_model_calls} ·
                {" "}Fallback rate: {formatMetric(comparison.fallback_rate, "ratio")} ·
                {" "}{formatMetric(comparison.elapsed_seconds, "count")} seconds
              </p>
              {comparison.provider_error && <p role="alert" className="error">{comparison.provider_error}</p>}
              <button type="button" onClick={downloadTrace}>Download decision trace</button>
            </div>
          )}
          {results.map((result, index) =>
            <div className="run" key={index}>
              <h3>{result.experiment.scenario.name}</h3>
              <p className="muted">{(comparison ? [comparisonLabel, "Rule-based baseline"] : ["Latest run", "Previous run"])[index]} · {result.experiment.rounds} {result.experiment.rounds === 1 ? "round" : "rounds"} · seed {result.experiment.seed}</p>
              <div className="metrics">{result.distributions.map((series) =>
                <MetricCard key={series.metric.name} series={series} />)}</div>
            </div>)}
        </section>
      </div>
    </main>
  );
}
