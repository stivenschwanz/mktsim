# Project Overview & Goals
- **Purpose:** Create a multi-agent tool to evaluate a business model through Monte Carlo simulations. At each Monte Carlo simulation, the players (agents) interact over time to simulate transactions. The business model must be specified in terms of contextual rules. The agents population must be described textually in terms of behavior shapping parameter ranges. The evaluation metrics must be specified in pseudo-code.
- **Tech Stack:** Python 3.12 / TypeScript, FastAPI / Next.js

# Target Directory Structure
Create and maintain the following layout when scaffolding the project:
- `src/` — Core application logic and modules
- `tests/` — Automated unit and integration tests
- `scripts/` — Setup, build, or utility scripts
- `pyproject.toml` / `package.json` — Dependency and tool configuration

# Setup & Build Commands
Use these exact commands to initialize and verify the environment:
- **Install dependencies:** `[uv sync / pnpm install]`
- **Run dev server / app:** `[uv run fastapi dev / pnpm dev]`
- **Build:** `[uv build / pnpm build]`

# Testing & Quality Gates
Always run these checks after scaffolding or modifying files, and fix all errors before finishing:
- **Lint & Format:** `[uv run ruff check . --fix / pnpm lint]`
- **Type Check:** `[uv run mypy src / pnpm tsc --noEmit]`
- **Run Tests:** `[uv run pytest / pnpm test]`

# Coding Conventions & Constraints
- **Style:** Follow strict typing, modular design, and keep functions focused on a single responsibility.
- **Dependencies:** Do not add third-party libraries without updating the lockfile and justifying the choice.
- **Testing Rule:** Every new feature or module must include corresponding unit tests in `tests/`.
- **Do Not:** Do not hardcode secrets, commit `.env` files, or leave unused boilerplate files.
