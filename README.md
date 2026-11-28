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
Set `KARGUEIRO_API_URL` in the Next.js process to use a different address.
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
