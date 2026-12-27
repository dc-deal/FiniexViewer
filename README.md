# FiniexViewer

> **Version:** v0.9.0 Pre-Alpha Showcase
> **Status:** v0.9.0 — a run of many scenarios is read a window of its time at a time, and its
> booking periods' overview packs the scenarios by time; the run report shows the signal sources a
> run read and what its strategy read of them; FiniexTestingIDE's contracts 59 to 74 mirrored.
> 2053 unit tests and a browser suite.

A web-based viewer companion for **[FiniexTestingIDE](https://github.com/dc-deal/FiniexTestingIDE)**.

It reads what a backtest or an AutoTrader session left behind and puts it on one screen: the orders
a strategy submitted and what became of each one, the trades on their candles, the periods the run
was booked into, the warnings a validator raised, and the configuration it all ran under. **Nothing
is recomputed here** — every figure is a field the API served, or it is asked for as one.

Everything is a docked panel: tabs that split side by side, arranged the way an editor's are and
kept across a reload.

## Highlights

### A run, its trades on their candles

![The run list, a run's report sections as panels of their own, its trades beside the run chart and its layers](docs/images/workspace_dark.png)

The run report is a bundle whose sections open as panels of their own — here every one stands apart,
arranged in three columns. One scenario in focus narrows every list, and the run chart draws that
scenario's trades where they opened and closed, the stop loss, the take profit and the entry–exit
line of the position looked at, the orders that rested at a price, its booking periods and refused
orders in a lane along the bottom, the volume and every series a strategy's workers computed in the
panes they name — each pane with its legend, as tall as you drag it. The Layers panel shows, fades and
orders what the chart draws, grouped by pane and source.

### A live bot across its restarts

![A deployment's sessions, and where its strategy and its operation changed between them](docs/images/deployment_dark.png)

A deployment opens as a bundle of its sessions and its booking periods. Sessions are separate runs,
so the view says when they are not one series instead of adding them up; where a session changed its
configuration, *before · after* opens both, compared.

### A session over time

![A recorded session's state frames, played back frame by frame](docs/images/session_frames_dark.png)

A session that records its state frames plays them back: step through them, play them at a chosen
speed, or follow a session that is still recording — its account, its decision and every worker's
output, frame by frame.

### A parameter search, ranked

![A sweep's combinations in the order its objective ranked them](docs/images/sweep_ranked_dark.png)

The Sweeps panel opens each parameter search in the order the backend ranked its combinations by the
objective it declared, and one click makes a combination the run on show.

### And more

- **Two bars** — the menu bar above the panels chooses, a status bar below them states the server,
  the account, the contract and the machine; in a narrow window both shorten their entries by rank.
- **Layouts** — the placement of the panels saved under a name: *Backtests* and *Deploys* ship with
  the app, each in a Full, a Medium and a Mobile size, and picking a run offers the one it fits.
- **Several servers** — a switch in the status bar, each window showing one, and a run host reached
  through an SSH tunnel the dev server keeps.
- **What the venue itself held** — a live session's balances and open orders as the venue reported
  them, at its start and its end, beside the books the session kept.
- **Prices at their tick size** — every price printed as the instrument quotes it, and the chart
  loading earlier bars as it is moved.
- **Find a run by what it did** — a facet bar on one line narrows the run list by pipeline, outcome,
  set or time; a sweep's combinations and a deployment's sessions fold under one heading.
- **What runs on the machine** — the Activities panel lists what FiniexTestingIDE is running, each
  beneath the one it runs inside, with the memory it holds.
- **The documentation at hand** — what the figures mean, in FiniexTestingIDE's own words: searched and
  read whole in a panel, its links followed inside the viewer.
- **A link to a moment** — copied from the run chart, it opens the same run, scenario, position and
  stretch of time, and the layout by run switches as set.
- **A year of booking periods** — where a long run's timeline cannot set two periods apart, a frame on
  it draws the stretch it holds period by period beneath.
- **A run of many scenarios** — above the trade history's scenario threshold a run is read a window
  of its time at a time, a month to start; the scenario list, the booking periods, the trades and the
  orders follow it, and the booking periods' overview packs scenarios that do not overlap into one row.
- **The signal sources a run read** — per source what its series could offer, and per scenario what
  the strategy read of it: fresh, stale and blind ticks.
- **A warning says where it came from** — headed by the title of the validation check that decided it.
- **Help where the pointer rests** — an ⓘ shows a name and a sentence, a click the whole text, and an
  empty area says why it is empty; in a dark and a light theme.

---

## What This Is

- A **separate repository** that talks to FiniexTestingIDE over HTTP — no shared filesystem.
- A **Vue 3 / TypeScript / Vite** single-page application, dark mode by default.
- A **read-only viewer** — candle chart, run reports, and a live bot's history across its restarts. No trade execution, no scenario control.
- **Nothing is derived here.** A figure a panel shows is a field the API served. Where one would have to be computed, that is a request to the backend rather than three lines of arithmetic with a second source of truth.

## What This Is Not

- Not a trading platform or execution UI.
- Not a strategy runner — no simulation control from the browser.
- No login, no user accounts, no multi-user setup.
- Not a replacement for the FiniexTestingIDE CLI.

---

## Getting Started

### Prerequisites

- **FiniexTestingIDE** cloned and its API server running — FiniexViewer has no data of its own.
- **Node.js 18+** and **npm**.

### Setup

```bash
git clone https://github.com/dc-deal/FiniexViewer.git
cd FiniexViewer
npm install
```

The servers stand in `configs/servers.json`. Where yours differs, say only that in `user_configs/servers.json`, which is gitignored, under the same keys:

```json
{ "endpoints": { "default": { "base_url": "http://localhost:8000/api/v1" } } }
```

If the API requires a bearer token, put it in `user_configs/credentials/peers/development_api_token.json` as `{ "api_token": "<your token>" }`. A misspelled setting refuses the start.

Further servers are added in the settings (*Servers*), and each browser window shows one of them.

**Note the missing `VITE_` prefix, and do not add one.** A `VITE_*` variable is inlined into the
browser bundle at build time, which would publish the token to anyone who opens the page. This one
is read by the dev proxy and attached to the outgoing request, so the browser never receives it.
Leave it unset and no `Authorization` header is sent.

### Run

```bash
# Start the FiniexTestingIDE API server first:
python python/cli/api_server_cli.py --reload   # inside FiniexTestingIDE

# Then start the Vite dev server:
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)**.

### Docker Compose (dual-repo setup)

If you use the FiniexTestingIDE devcontainer, the dual-container setup is documented in [FiniexTestingIDE — FiniexViewer Setup Guide](https://github.com/dc-deal/FiniexTestingIDE/blob/main/docs/user_guides/finiexviewer_setup.md).

---

## Tech Stack

| Layer | Choice |
|---|---|
| Build tool | **Vite 6** |
| Framework | **Vue 3** — Composition API, `<script setup>` |
| Language | **TypeScript** |
| State | **Pinia** |
| Docking | **dockview** — tabbed, docked panels; floating switched off |
| Charts | **Lightweight Charts** (TradingView) |
| HTTP client | **axios** |
| Layout | **vue-draggable-plus** for the order of the run report's sections and of the chart's layers |
| Headless components | **Reka UI** — collapsible, dropdown menus, dialog, popover, hover card, tooltip |
| Icons | **Tabler Icons** — drawn by meaning through one registry |
| Theme | CSS Custom Properties token system, dark/light mode |
| Linting | **ESLint 9** + `eslint-plugin-vue` + `@vue/eslint-config-typescript` + `@stylistic` |
| Dead code | **knip** — unreferenced files, exports and dependencies |
| Testing | **Vitest** + **Vue Test Utils** — unit tests, jsdom environment |
| Browser tests | **Playwright** — a real reload, real storage, real geometry; hygiene rather than a gate |
| CI | **GitHub Actions** — type-check + tests on every PR and push to master |

Every document, one line on what each answers: [docs/documentation_index.md](docs/documentation_index.md) · the words this viewer coins: [docs/glossary.md](docs/glossary.md)

---

## Architecture

```
┌─────────────────────────┐        HTTP / REST        ┌──────────────────────────┐
│     FiniexViewer        │ ◄───────────────────────► │   FiniexTestingIDE       │
│  (Vue 3, TypeScript)    │     /api/v1/brokers/...    │   (Python, FastAPI)      │
│                         │                            │                          │
│  - Docked panels        │                            │  - Parquet tick reader   │
│  - Run report bundle    │                            │  - Bar index manager     │
│  - Run chart, free chart│                            │  - Scenario engine       │
│  - Deployment bundle    │                            │  - Run-results ledger    │
│  - Restored arrangement │                            │                          │
└─────────────────────────┘                            └──────────────────────────┘
```

Two-container topology and request flow: [docs/architecture/container_topology.md](docs/architecture/container_topology.md)

---

## Development Commands

```bash
npm run dev          # start Vite dev server
npm run build        # production build
npm run type-check   # TypeScript check without emit
npm run lint         # ESLint with autofix (lint:check to only report)
npm run knip         # report unreferenced files, exports and dependencies
npm run test         # run unit tests (Vitest)
npm run test:coverage  # run tests with coverage report
npm run preview      # serve the production build
npm run test:e2e     # browser suite (needs a browser; see below)
```

The browser suite needs a browser, and the container has none — the image is Alpine on musl while
Playwright's browsers are glibc builds. One script does the whole procedure, including killing the
browser afterwards whatever happened:

```bash
bash scripts/e2e.sh                 # the whole suite
bash scripts/e2e.sh e2e/one.spec.ts --workers=1
```

---

## Contributing

How a change is made here — what it carries, the checks it passes, and the UI building blocks every
screen is drawn from: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE). The third-party notices the app carries are in [NOTICE](NOTICE).

## Disclaimer

Pre-release alpha under active development. Features, APIs, and architecture may change without notice. Provided as-is for research and educational purposes. Nothing in this project constitutes financial advice.
