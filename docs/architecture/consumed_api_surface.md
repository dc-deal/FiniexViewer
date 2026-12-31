# Consumed API Surface

The HTTP contract is the only coupling between this viewer and FiniexTestingIDE, and this document lists what the viewer takes from it. Read it before you add a function to `src/api/api_client.ts` or a type to `src/types/api/`, and whenever a new contract version changes what a route returns.

The backend exposes two planes. The viewer consumes both, and treats them differently only in what they describe.

**Data plane** — the market data behind the two candle charts, the free one and the run chart:

```
GET /api/v1/health                                    open, no token
GET /api/v1/timeframes                                open, no token
GET /api/v1/caller                                    token, no grant — who the server takes us to be, and its picture
GET /api/v1/pictures/file?picture_id=…                open, no token — the account's picture, a plain `<img src>` (contract 74)
GET /api/v1/health                                    open — a server's own identity: host_id, host_name (contract 48)
GET /api/v1/brokers                                   a `brokers` grant since contract 35, as the routes below
GET /api/v1/brokers/{broker}/symbols                   each symbol with its `tick_size` (contract 35)
GET /api/v1/brokers/{broker}/symbols/{symbol}/coverage   404 where the archive holds nothing (`findCoverage`)
GET /api/v1/brokers/{broker}/symbols/{symbol}/bars       the bars that OPEN in the range, `limit` asked; `X-Bar-Truncated` and `X-Bar-Price-Basis` read
```

**The bars route answers the bars that OPEN in `[from, to]`**, both bounds included, each stamped
with the open of its period (`X-Bar-Time-Basis: open`), and never cuts quietly: a range past `limit`
— its maximum, 10,000, where none is asked — is answered with the OLDEST of its bars and
`X-Bar-Truncated: true` (their `market-data` document; which end is kept measured 2026-10-29).
The charts load their bars in batches by that rule ([Candle Charts](../panels/candle_charts.md)).
`getBars` returns both, so a shortened answer is never drawn as a whole one — and the file's price
basis, from which the run chart's volume layer takes which count it draws: a bar's `v` (traded
volume) or `tc` (its ticks).

**Without a grant, a service only describes itself** (FiniexTestingIDE, for every service, 2026-10-19):
what an installation holds or does sits behind a grant — since contract 35 the broker list on the
`brokers` surface and `/machine-resources` on a new `machine` surface, with `/activities`, what runs
on the machine, beside it (both below, *Machine surface*). The viewer's token carries both.

The two open routes are open by decision, not by omission: `/health` is the liveness check, and
`/timeframes` is the app's own static configuration rather than data about a venue or a run. Useful
as a diagnostic once the gate is on — if the timeframe selector fills while everything else answers
401, the transport is fine and the credential is not.

**Report plane** — read-only access to persisted run artifacts, addressed by `run_id`:

```
GET /api/v1/reports/runs                              run index — the only route that yields a run_id
GET /api/v1/reports/runs/{run_id}/run-summary         cross-section KPIs, summed over all units
GET /api/v1/reports/runs/{run_id}/scenario-details    the ROSTER — every scenario, produced or not
GET /api/v1/reports/runs/{run_id}/warnings-errors     tiered warnings, per-unit errors, run outcome
GET /api/v1/validation-checks                         what every check id a warning names means — read once
GET /api/v1/reports/runs/{run_id}/portfolio           the same KPIs broken down per unit, the positions still open, and each unit's deepest drawdown periods
GET /api/v1/reports/runs/{run_id}/booking-periods     the bookkeeping stretches, plus a completeness check
GET /api/v1/reports/runs/{run_id}/config              what the run was commissioned with
GET /api/v1/reports/runs/{run_id}/trade-history       every closed position, with its excursions
GET /api/v1/reports/runs/{run_id}/broker              the venues, their symbols and their rules
GET /api/v1/reports/runs/{run_id}/signal              per signal source the series and what the strategy read (viewer#66)
GET /api/v1/reports/runs/{run_id}/aggregated-portfolio  the fold, per account currency
GET /api/v1/reports/runs/{run_id}/pending-orders      what became of a scenario's orders
GET /api/v1/reports/runs/{run_id}/order-history       the orders themselves, as records — and where each position opened
GET /api/v1/reports/runs/{run_id}/order-events        the STEPS between those records, per position; per unit for the run chart's resting orders; whole for a live session's venue reads
GET /api/v1/reports/runs/{run_id}/venue-account       what the venue held at a live session's start and end
GET /api/v1/reports/runs/{run_id}/units/{unit}/recorded-streams         a unit's timeline (contract 43)
GET /api/v1/reports/runs/{run_id}/units/{unit}/recorded-streams/window  its frames of [from, to), a page at a time; a drawing worker's indicator series beside them, drawn on the run chart, and each frame's account_drawdown_pct, the underwater curve
GET /api/v1/reports/runs/{run_id}/...                 the further per-section reports, not yet consumed
```

**A price is printed at its instrument's tick size.** For a run that is the size its broker report
states (`broker.units[].symbols[].tick_size`), the specification the run ran on, and it reaches the
sections through a channel (`use_tick_sizes`), so a section reads no store. A session's report is one
row that lists no scenario (measured 2026-10-31), so a report of one row answers for every unit. The
free chart has no run behind it and reads the symbols list.

**A `major` warning names the check that decided it** (`check`, `domain`), and
`/validation-checks` says what every check id means — its title and a sentence. The catalogue is
read once at the app root (`validation_checks_store`) and reaches the warnings section through a
channel (`use_check_titles`), so the section reads no store: a warning shows its check's title
first, the sentence the run wrote beneath it, and the description, the id and the domain on hover. A
`minor` row names no check, nor does an artifact written before a warning carried its origin; its
sentence then stands alone. The same channel names the checks that refused a unit: the Executive
Summary's *Units without figures* gives each absent unit's check titles on hover (`units_absent[].checks`),
and its cause where no check refused it.

**Ledger plane** — a bot's life across its restarts, on its own grant surface `deployments`:

```
GET /api/v1/deployments                               one row per (deployment x account currency), from a first session's start: currency null until its first seal
GET /api/v1/deployments/{deployment_id}               the sessions, oldest first
GET /api/v1/deployments/{deployment_id}/booking-periods   every period of every session, in one call
```

**Sweep plane** — parameter searches, on their own grant surface `sweeps` (viewer#32):

```
GET /api/v1/sweeps                                    one row per sweep, newest first
GET /api/v1/sweeps/{sweep_id}                         its combinations, RANKED by the route within each currency
```

A **sweep is not a run** either: its combinations are runs whose index row names it (`parent_kind:
"sweep"`). The route folds each run's ledger rows into one per account currency (`key: ["run_id",
"currency"]`), ranks them by the objective the sweep declared — or names the one it used instead —
and leaves error combinations out, which the list's `error_count` still counts. Nothing here
re-sorts: the order is the answer. `404 sweep_not_found` is a stale link, like a deployment's
(`sweeps_store.unknownSweepId`).

**Machine surface** — the machine the server, the backtests and the sessions share, on the `machine`
grant since contract 35. Both are READINGS, made to be asked every few seconds; `machine_store`
holds the last answer of each and says its age once the readings stop arriving.

```
GET /api/v1/machine-resources                         how full it is — the menu bar's CPU and memory, every 5 s
GET /api/v1/activities                                what runs on it — only while the Activities panel is on
                                                      show or the menu bar's card is open (viewer#49)
```

**Documentation surface** — what FiniexTestingIDE writes about its own figures, as the server carries
it (contract 22); read by the [Documentation Panel](../panels/documentation_panel.md), the last two by the
[help card of a word](../interface/figures_and_words_on_screen.md#what-a-word-means--the-help-card-of-a-word).

```
GET /api/v1/docs                                      the index, once, when the panel first opens
GET /api/v1/docs/{name}                               one document as markdown, once each
GET /api/v1/docs/search?q=…                           passages for a question, once the typing rests
GET /api/v1/docs/terms                                the glossary, once at the start
GET /api/v1/fields                                    what each served field is called and means, once at the start
```

A **deployment is not a run**: no header, no directory, no artifacts of its own. It is an identity
that a series of runs name, and its rows live in the run-results ledger — so it cannot be opened
through a report route. The hinge runs the other way: each session carries its `run_id`, which is
what every report route takes. It also runs backwards, because a session's index row carries
`parent_id` with `parent_kind: "deployment"`, so a run knows its deployment without a lookup.

**Contract version and row keys.** Two mechanisms the backend added after the models changed four
times in one day, and both are used here:

```
GET /api/v1/contract      open, like /health   ->  {"contract": 17, "app_version": "...", "changes": [...]}
X-Api-Contract: 17        on EVERY response, refusals included
{ "key": ["deployment_id", "currency"], "deployments": [ ... ] }
```

`key` states what makes one row of a list unique, and in three of the five lists the obvious field
is the wrong one. The viewer READS it at the render edge — a shared component builds its row
identity from the declared tuple, which is what lets one table serve two routes — and ASSERTS it in
the suite. The contract number is asserted against captured fixtures, so re-capturing them against
a newer backend fails locally instead of a field quietly turning `null` in production.
The header is READ as well: the menu bar marks a server stamped with another contract than the one
the viewer mirrors ([Menu Bar Status](../interface/menu_bar_status.md)).

**A busy store index is asked once more** (contract 61). A route that reads a store index — the run
list, deployments, sweeps and the others — waits a few seconds for another process writing it, and
answers `503 store_index_busy` with `Retry-After` when the index did not come free. The client waits
the seconds named there, 5 s by their errors document and never more than 30, and asks once more;
the server already waited before it answered, so a second refusal is not asked again. It reaches
the page as the server's `detail`, which is written for a reader, never as a status code
(`src/api/store_index_busy.ts`).

The report plane is model-fed on the backend: one canonical model per section, derived once and rendered identically to console, CSV and API. The API is the same object serialized, not a separate projection that can drift.

Six consequences the frontend is built around:

- **The index row carries the whole run header**, so the picker, its facets and the Run header panel are all built from one request: `run_id`, `group`, `name`, `has_reports`, `start_time`, `parent_id` and the provenance triple `app_version` / `git_commit` / `config_snapshot`. No follow-up request per run — an N+1 against `run-summary` would be the obvious mistake here. Since contract 26 the header is ALSO a route of its own (`/reports/runs/{id}/header`), carrying what the index row cannot: who started the run, and the code identity of every component that ran. The row stays the source for the list and its facets; the route is the source for a panel that shows the whole header.
- **A 404 on a report section is an absence, not a failure.** A run can exist without carrying a given artifact. `getRunSummary` maps that to `null`, and the view says the artifact is missing instead of showing an error.
- **Every report body names the run it was built from**, and `api_client` asserts it against what was requested (`RunIdMismatchError`). This is the only defence a client has against an ambiguous id: a duplicate passes every membership check, the route resolves it to whichever run it finds first, and nothing else in the payload would give that away. It has happened — three runs once shared one id here.
- **A 409 is a third thing again: the artifact is there and cannot be parsed**, because it was written by an older schema and the run has to be repeated. Every report getter raises `ArtifactUnreadableError` through one helper, `raiseIfUnreadable`, carrying the backend's own detail text — the backend answers a 409 for ANY report artifact, and until 2026-10-14 only three routes mapped it while the rest showed `Request failed with status code 409` as a failure. The view shows it as a notice *beside* the panels rather than instead of them, one line per section, the run summary's included — which before took the whole run view down as if the server were out. One unreadable section must not hide the readable ones. Three distinct answers, three distinct states: 404 absent, 409 stale, anything else an outage.
- **The index is the authority on which runs exist, and it is never bypassed.** A stored selection can name a run whose artifacts were removed since. `loadRun` refuses an id the index does not contain, so a stale one produces no request at all rather than one 404 per section — the same rule the layout store applies to stored panel ids. An empty index is its own state (`{"runs": [], "count": 0}` is a normal 200), and the view says so instead of offering empty pickers with no explanation.
- **`has_reports` on the index row decides whether a run is worth asking about.** `false` means the run exists as logs only and every report route answers 404 — a normal state, because a test session writes logs and no artifacts. It is neither a failure nor a reason to hide the run. Read with `reporting`, as their runs document asks: `none` is a run never meant to write a report, marked `logs only`; `expected` is one that never got to its report — still running, or it died before its report phase — marked `no report`. Since contract 38 `GET /reports/runs/{id}/state-frames/latest` is consumed by the Latest state frame section, asked once a cadence while it is on show (see the latest state frame document), and such a row may carry `recording`, which tells the two apart for a session that records state frames (see the run list document). A stream is asked for by its own name in `stream_files` — `order_events.jsonl` for the order steps — because a session now lists `state_frames.jsonl` there as well. Neither the store nor the view asks such a run for a report section; the header and the configuration, which are not artifacts, it is asked for. It IS selectable — it was a disabled option once, but the run view now says what such a run is and the store asks the backend for nothing, so a row that cannot be clicked would only look broken. Hiding it instead would raise the question where the run went; asking anyway would be the 404 storm the rule above exists to prevent.

**`run_id` is opaque, and stays that way.** It is minted as `<date>_<time>_<8 hex>` and the backend pins the character class to `[0-9a-f_]` with a test, so interpolating it into a URL path unencoded is safe by assertion rather than by hope. Nothing here parses it: no split, no date extracted for display, no sort. Ordering comes from the index, which is newest-first by contract.

**Two axes, two fields.** `group` is the PIPELINE, `parent_id` is the NESTING. They were briefly one field (`single_runs` | `sweeps` | `autotrader`), which mixed a shape with a pipeline and could not express a nested session. A third field, `parent_kind`, now SAYS which kind of family `parent_id` names, so nothing derives it from `group` any more:

| `parent_kind` | What `parent_id` names | What its siblings want |
|---|---|---|
| `null` | nothing — the run stands alone | — |
| `sweep` | a **combination** of a parameter sweep | a **ranking** by the sweep's declared objective |
| `deployment` | a **session** of a deployment | a **timeline**, ordered by `start_time` |

The distinction is not cosmetic. A sweep's children are **alternatives** — contemporaneous answers to "what if the parameters were these", so ranking them is the whole point. A deployment's children are a **sequence** — consecutive sessions of one bot's life across its restarts, where a ranking would be meaningless. And the parents differ too: neither is a run, but a sweep is *defined* by the runs naming it, while a deployment has its own rows in the ledger and its own routes.

**A family heading prints the kind word although the id repeats it** — `deployment
deploy_20261008_110304`. A parent id is as opaque as a `run_id`: the timestamp in it is for a person
reading a directory listing, and nothing may parse it, so the kind comes from `parent_kind` and the
repeated word is the price of not deriving. Settled by FiniexTestingIDE on 2026-10-12, which keeps
the id format as it is.

A **sweep combination is structurally an ordinary run**: measured against a standalone run, all fourteen report routes answer with identical field sets, so the existing panels render one without a change. What a sweep adds is not a report shape but a level above it — the ranking of its combinations by the objective it declared, and the parameters that were varied. Those live on `GET /api/v1/sweeps` and `GET /api/v1/sweeps/{sweep_id}`, which the Sweeps panel reads ([Sweeps panel](../panels/sweeps_panel.md)).

**Not every report route answers for every run.** `group` decides:

**Do not gate a panel on `group` — gate it on `artifacts`.** The index row lists the files the run actually carries, and **the set is not fixed, not even within one pipeline.** Live writes fewer sections than simulation (no `scenario_details` / `profiling` / `run_meta` / `aggregated_portfolio`), and a simulation run writes more when it has more to say — `robustness.json` only with robustness mode enabled, `block_splitting.json` only for a profile run. Counting the files in any one archive gives a number, not the contract: measured 2026-08-30, simulation ran 18 or 19 depending on the run. A client that assumes a set earns a 404 for the difference; reading the list costs no request because it rides on the row. `has_reports` is derived from that list being non-empty, so the two cannot disagree.

## Canonical section order

The order both backend pipelines render, and the order panels should follow:

```
header → scenario details (sim) → portfolio: per-unit, then aggregated →
trade history: per-unit, then aggregated → broker → signal → feed stability →
performance: per-unit, aggregated, bottleneck → profiling (sim) →
worker/decision breakdown → warmup (sim) → warnings & errors →
closing: executive (backtest) / session summary (AutoTrader)
```

Aggregated blocks appear only for a multi-unit run, and a section whose model is absent is skipped rather than shown empty.

Response shapes are mirrored by hand in `src/types/api/report_types.ts`. No generated client, no shared code — the HTTP contract is the only coupling.
