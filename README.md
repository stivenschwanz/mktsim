# Market Simulator (MktSim)

A multi-agent simulator for evaluating business models with Monte Carlo methods.

## Getting started

Requires Python 3.12 with uv and Node.js 24 with pnpm 11.

```sh
uv sync --locked
uv run --locked python scripts/simulate_example.py
```

To use the web interface, start the API from the repository root.

```sh
uv run --locked fastapi dev
```

In a separate terminal, start Next.js and open `http://localhost:3000`.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev
```

Select **Load example**, edit the JSON as needed, and select **Simulate**.
The page keeps the two most recent runs while it is open.
The Next.js server uses the API at `http://127.0.0.1:8000` by default.
Set `MKTSIM_API_URL` in the Next.js process to use a different address.
The API serves the example at `GET /example` and accepts experiments at
`POST /simulate`. Each simulation response includes the scenario, seed, and samples.

## Buying and selling scenario

In each round, the engine samples each buyer's maximum price and each
seller's asking price uniformly within the configured ranges, in cents.
The buyers are shuffled at each step. Each buyer who still wants a unit
checks a seller with stock. The scenario can select that seller at random
or by lowest asking price. If the asking price is within the buyer's
budget, the buyer purchases one unit at that price. Each buyer can make
one purchase per round. Stock and agent populations reset for the next round.

Metric formulas accept `COUNT(attempts)`, `COUNT(sales)`, and
`SUM(sales.price)`, with optional division between two expressions.
Division by zero returns zero. The example's conversion metric measures
sales per attempt and counts repeat attempts by the same buyer.
Revenue is the gross value of simulated transactions in Brazilian reais.
P05, P50, and P95 are empirical percentiles across rounds.

## Validation

```sh
uv run --locked ruff check .
uv run --locked mypy src
uv run --locked pytest
uv build
cd web
pnpm lint
pnpm tsc --noEmit
pnpm test
pnpm build
```

FastAPI provides the API, Pydantic validates scenarios, and Next.js with React
renders the interface. Ruff, mypy, pytest, ESLint, and TypeScript check the code.
The lockfiles record the dependency versions for both projects.

## GitHub Pages

The Pages workflow exports the interface as static files. To enable deployment,
select **GitHub Actions** as the source in **Settings → Pages**.
The static site runs simulations in the browser. It uses the same scenario rules
and a separate random number generator. A fixed seed reproduces results within
each version, although individual results can differ between the browser and
the Python API.

To generate the static site locally, install the dependencies in `web/` and
run the following command from that directory.

```sh
NEXT_PUBLIC_STATIC_SIMULATION=1 PAGES_BASE_PATH=/mktsim pnpm build
```

The output is written to `web/out/`. Omit `PAGES_BASE_PATH` to serve the site
from the root of a domain.

## Local Ollama buyer policies

Start Ollama and pull a model, for example `ollama pull qwen2.5:1.5b`. With the
local API and Next.js running, load the example, reduce `rounds` (try `2`),
and choose a buyer behavior in the web interface.

- **Ollama-generated rules** calls the model once for the buyer profile. It
  selects a spending limit as a percentage of each buyer's sampled budget
  and can set the step at which buyers stop looking for an affordable offer.
- **Live Ollama decisions** asks the model whether a buyer should buy, wait,
  or exit. The UI allows up to 10 calls per run. Remaining decisions use the
  rule-based policy. Invalid replies, unavailable inference, and attempts to
  buy above budget also fall back to that policy.

Sellers retain their sampled asking prices. The comparison pairs the model
policy with a rule-based baseline using the same starting populations and
prices in each round. Live responses may vary between runs. Download the
decision trace and submit it as JSON to `POST /simulate/replay` to reproduce
the simulation without Ollama.

The API accepts LLM runs at `POST /simulate/llm` with a JSON object containing
`experiment` (the usual simulation payload), `mode` (`generated` or `live`),
`model`, and optional `max_calls` (1–50, default 10). LLM runs accept at
most 5,000 possible buyer decisions. The server stops scheduling model
calls after approximately 25 seconds. Each call has a five-second network
timeout. Set `MKTSIM_OLLAMA_URL` on the API process to override
`http://127.0.0.1:11434`. GitHub Pages also supports local browser inference through WebLLM.

## Browser LLM on GitHub Pages

Select **LLM-generated rules** or **Live LLM decisions**
under **Buyer behavior**, then choose **On-device WebLLM**. The rule-based mode remains available. Browser LLM
mode requires WebGPU and downloads the Qwen2.5 0.5B model and runtime assets
on the first run. Inference runs in the browser. FastAPI, Ollama, and API keys
are unnecessary for the static site. Browser traces are specific to the
browser engine. The FastAPI replay endpoint accepts traces from the Python
engine.

## Cloud LLM through FastAPI

Configure the FastAPI process with `MKTSIM_CLOUD_LLM_URL`, the provider's
OpenAI-compatible HTTPS API base URL including its version prefix, and
`MKTSIM_CLOUD_LLM_API_KEY`, a server-side bearer token. For example, the
OpenAI API base URL is `https://api.openai.com/v1`. Choose a model that
supports Chat Completions JSON mode and the `max_tokens` parameter.
Keep the token in your server's secret configuration.

In the FastAPI-backed web app, choose **LLM-generated rules** or **Live LLM
decisions**, choose **Cloud LLM via FastAPI**, and enter your provider's model
ID. API callers can set `"provider": "cloud"` in the existing
`POST /simulate/llm` JSON payload. Requests that omit it still use Ollama.
Cloud calls send buyer profile text and, for live decisions, buyer observations
to the configured provider. Provider charges may apply. Decision validation,
call limits, rule-based fallbacks, and trace replay also apply to cloud runs.

On GitHub Pages the frontend uses on-device WebLLM. To offer cloud inference
to other users, serve the FastAPI-backed app and restrict access to its API
before exposing an endpoint that uses your provider credentials.

### Bring your own API key on GitHub Pages

Choose **LLM-generated rules** or **Live LLM decisions**, then select **Cloud
LLM with your API key**. Enter the provider's HTTPS API base URL (including
any version prefix), your key, and the model ID. The provider must support
OpenAI-compatible Chat Completions JSON mode, the `max_tokens` parameter,
and CORS for requests from the Pages site with `Authorization` and
`Content-Type` headers. Provider charges may apply.

The browser keeps the key in the password field while the cloud option is
open. Requests go directly to the provider. MktSim keeps the key out of
persistent browser storage, simulation results, and downloaded traces.
