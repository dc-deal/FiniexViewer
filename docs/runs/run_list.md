# Run List

The run list is the Runs panel: every stored run in one flat list, narrowed by a facet bar rather than a cascade of dropdowns. Read this document before you change `RunPicker`, `runs_store` or what a run's row shows: it says which response field each figure comes from and how runs fold into families.

## Choosing a run — a facet bar over a flat index, not a cascade

The picker asked for a group, then a scenario set, then a run. Measured against the real index on
2026-09-27: **40 runs sit in 29 different (group, set) pairs, the largest set holds six runs, and
exactly one set holds more than five.** So the last dropdown was choosing between one and six
things while the one above it held 29 — and the question a reader actually arrives with, *the run
I did on Thursday*, is navigation by TIME, which a name cascade cannot answer at all.

It is now the same `FacetBar` the scenario roster uses over a `RecordList` — the shared list surface
— pointed at `RunInfo`: facets for pipeline, artifacts, reporting, parent, version, purpose, money
and outcome, sorted newest-first by default, with a search over the run id and the set name. Both
components are generic and hold no state, so this cost the facet definitions and ten column
declarations.

The row says what the run DID, from the index response itself and without a request per run:

```
⌕  Pipeline ▾  Report files ▾  Reporting ▾  …  +2 ▾       ✕ clear   12 of 46   Sort: newest ▾

Started        Pipeline    Name                      Run                 Market time  Outcome    Net P&L      Trades
Sep 25, 11:52  simulation  ETHUSD_blocks_robustness  20260925_095227…       464.0 h  ✓ success  −317.36 USD  85 trades
```

The run id is shortened to its timestamp with the whole value one hover away: the eight hex
characters after it separate two runs of the same second and nothing else. One consequence for the
browser suite — a spec that looks for a run by the row's TEXT cannot find it, and must filter on the
id cell's `title` instead.

**The run index says what each run DID — contract 15, and a request this repo made rather than a
figure it computed.** `results` carries one entry per account currency (`results_key` is
`["currency"]`), beside `run_outcome` and three counts. The backend folds it from each run's
booking periods by its own declared reductions and reads the ledger once per CHANGE of the ledger,
not once per request: about 95 ms for the whole list of 41 runs. The alternative was one
`run-summary` per row — forty requests to fill a list of forty, the N+1 their own documentation
warns about — which is why this was asked for instead of worked around.

**A session the backend has not graded yet says how it records — contract 38, asked for by this
repo.** Elsewhere on the row a running session and one that died before its report look alike. A
row whose `stream_files` names `state_frames.jsonl` carries `recording`, the verdict of the
state-frames route, and the `Outcome` cell shows it until a grade arrives: `● recording` while the
session writes, `⚠ recording stopped` when its frames stopped without an end (it hangs or its
process died — the Activities panel tells which), `■ ended` between its last frame and its report.
The `Outcome` facet offers the same words. What runs on the machine is the Activities panel's
answer; this one is per run.

**How many units of how many succeeded — contract 56, asked for by this repo.** The row counts its
units (`total_units`, `failed_count`, `succeeded_count`, as the run's warnings-errors outcome counts
them), and the `Outcome` cell shows that count beside the grade's icon (`status-success`,
`status-warning`, `status-error`), drawn here as `✓ 6/6`, `⚠ 5/6`, `✖ 0/2`
(operator, 2026-11-13: *"eigentlich will man nur wissen wieviel von wieviel green sind"*). Each grade
has a FORM of its own — ✓ success, ⚠ finished_with_errors, ✖ failed or crashed — so a warning and an
error are told apart without their colour, and the grade's word stands in the row's card with the
counts beside it. A row without counts — recorded before 56, a session still running, a run that died
before its close — keeps the grade's word in the cell, as before.

Three rules govern how it is rendered, and each has cost something to learn elsewhere:

- **`null`, `[]` and a list are three statements, not two.** `null` is the ledger holding nothing
  for that run (still going, died before its close, or `reporting: none` — read it beside
  `reporting`); `[]` is a run that closed without figures. Measured 2026-09-29 over 41 runs: 38
  lists, 2 null, 1 empty, so all three reach the screen.
- **Two currencies are two figures.** Summing them would be a value the backend never stated, and
  wrong arithmetic besides. No sort is offered over P&L or the trade count for the same reason: a
  single number to sort by does not exist per run.
- **A count of `null` is not a zero.** `error_count` and `warning_count` are marked only where a
  count was taken and is not zero. `log_warning_count` is Tier 2 — ignorable by design, the
  backend's own word — so it is mirrored and not put on the row.

**Where a configuration came from is NOT a property of a run.** `GET /api/v1/directory` carries
`origin` (`configs` | `user_configs` | `user_algos`) per FILE, and a run's `config_snapshot` is that
file's name — a deliberate linkage, confirmed by the backend. But it answers *where a file of that
name lives today*: one moved, deleted or shadowed after the run gives a different answer than the
run had, and no per-run origin is served. The label therefore describes the file, never the run.

**The stamp says only what its neighbours do not**, the same rule the time axis follows: the year
stands only on a stamp older than half a year, and the seconds are gone — two runs of the same
minute are told apart by the id. The age decides and not the calendar year, so a run of December
reads the same in January. `Sep 29, 2026, 12:27 PM` was 22 characters and needed 13 rem of a
28 rem panel, which is what made the narrowest rank tier overflow by 24 px. The month stays a WORD
on purpose: this column is the reader's own zone while the card beside it carries UTC, and a numeric
`2026-09-29 12:27` reads like the canonical clock that it is not.

**Ranked columns, and a card on every row.** What a narrow list keeps is the
question the list exists to answer — WHICH run (`Started`, `Set`), whether it worked (`Outcome`) and
what it earned (`Net P&L`). `Run` goes first although it is the row's declared key: it renders as
the timestamp part of the id, which is the same instant `Started` already shows in words, and two
spellings of one fact are not two facts. Every rung of the ladder gives something up — a rank the
list does not use makes a breakpoint that changes nothing, which reads as a broken one.

The card is what makes the ranks defensible: `RunInfo` carries twenty-one fields and ten reach a
column, so the rest are on the row whatever its width — `ticks_from` / `orders_to`, the parent, the
configuration and its id, the version and commit, `reporting`, the size on disk, how many sections
the run wrote, how many data windows it declared, and the **Tier-2 log warning count**, which the row
deliberately omits because that tier is ignorable by design and which reaches 547 on one stored run.
Nothing is fetched and nothing is derived: every line names a field of the index row already on
screen.

**Three consequences worth stating.** `runs_store` lost the whole cascade — `groups`, `names`,
`runsInSelection`, `selectedGroup`, `selectedName`, `setGroup`, `setName` — because nothing else
ever read them. A **logs-only run became selectable**: it used to be a disabled option, but the run
view now says what such a run is and the store asks the backend for nothing, so a row that cannot
be clicked would only look broken. And the list **is a panel of its own** since 2026-10-14: a pick
brings the run report — another panel — to the front, so the list never folds away to make room.
It folded to one line once a run was chosen until then, because forty rows above the sections
pushed every one of them off the screen.

**The narrowing is kept too**, as the bar's entry in `arrangement.v1` (`use_facet_state`).
`Purpose` and `Parent` open with a value picked, and the default is applied as an ordinary
selection rather than behind it: a chip shows it, `clear` removes it, and a cleared bar stays
cleared after a reload. That shape is GitHub's `is:issue state:open`. `Purpose` leaves the fixtures
out; `Parent` keeps the runs that **stand alone** — their phrase for a run with no `parent_id` — and
those whose parent's kind was never recorded (operator, 2026-10-20). A sweep's combinations are held
by the Sweeps panel and a deployment's sessions by the Deployments panel, each a click from its run,
so the list leaves them to those. Left out, never removed: measured that day, 7 of 82 such runs are
in no list of their own — sessions that never closed, a combination with no report — and `Parent`
brings them back. Where the default leaves the chosen run out, the notice below the list names the
sweep or the deployment it belongs to and leads to its panel; the bar's entry is `bars['runs']`.

**The list GROUPS by family, and a family of one stays a plain row.** Measured 2026-10-09 over 85
runs: 42 lines instead of 85, 14 of them a family and 28 a run standing alone.

```
      Started         Parent      Set                       Outcome    Net P&L
      Nov 12, 23:29               indicator_series_session  ✓ success  0.00 USD
▸ 2   Nov 12, 23:18               state_frames_test         ✓ success  0.00 USD
▸ 4   Nov 10, 16:00   deployment  deploy_20261110_145808
▸ 9   Nov 10, 15:48   sweep       sweep_20261110_143917
```

**A set or a deployment stands as its NEWEST run** (operator, 2026-11-13: *"meist interessiert mich
nur der neueste run"*). That run is the family's line — chosen by a click like any row, under the
family's name: a set's, or a deployment's id. `▸ N` in the first column opens the N runs before
it — a column of its own reserved on every row, so the glyphs stand one under another and the name
keeps its cell (operator, 2026-11-13): `▸ 4 earlier` at the end of the name had left a narrow list
`t…` of it, and the name is what the reader scans by. Choosing an earlier run opens its family; choosing the newest leaves it
folded, the run being on show already. A **sweep** keeps a heading of its own, since its runs are
combinations started together and no one of them stands for it — in the same cells as a row, so
the columns read alike down the list: `▸ 9` where a set's `▸ 2` stands, its newest start, its
kind, its id.

**The date comes first on every line, and a family's is its newest run's** — the old heading gave
it last, and the operator found that confusing on sight. **`Parent` is a column of its own**,
`parent_kind` under the backend's label for it, the facet's as well: `deployment` or `sweep`, empty
for a run of a set or one standing alone.
It replaced a badge at the end of some rows. Where the list narrows it keeps the stamp, the name and
the net P&L, then the outcome (operator: *"name -> p&l -> success"*).

The key is the PARENT where the backend states one and the set name otherwise, and the measurement
is what decided that: **the set name alone folds no sweep**, because a sweep's children each carry
their own (`..._c000` through `..._c008`), so the thirteen sweep runs stayed thirteen lines —
exactly the complaint. By set name, meanwhile, eighteen `demo_btcusd_bot` runs fold under one
heading although they are six separate deployment sessions.

Three consequences. Families start CLOSED, because the fold is the point. A family stands where
its NEWEST run stands in the sort, so "sort by time" keeps meaning time whatever the sort is — the
list keeps groups in the order their first row appears, so the newest run is put first and the
reader's sort orders the families too. And the `Set` FACET fell away: the grouping is that
partition, and on a sweep the facet offered thirteen values matching one run each, which is a
second search line. The search still reads the set name.
