# Scenario Roster and Focus

A run can hold many scenarios, and the roster is the one list that names all of them, including those that produced nothing. Read this document before you change `ScenarioRosterPanel`, the context's `run.units` or `use_scenario_selection`: it says what each panel does with the scenario in focus.

## The scenario roster — the only complete list of a run

Rendered through `base/RecordList.vue`, one column per field: scenario · symbol · market · currency ·
data broker · market time · ticks · execution time · trades · win rate · net P&L · PF · max DD · fees · state. It was a name line over a
prose figures line, which reads as a sentence per scenario and compares across forty of them not at
all. Why a scenario produced nothing is not repeated on its row: the backend serves the same sentence
in Warnings & errors — on the row it took a screenful of the list for one failed scenario (operator,
2026-11-12). The row is marked ✖ failed, and above the filter one quiet line counts them and links
there: `⚠ 1 of 12 produced nothing · why: Warnings & errors`, the link putting that section in front
(`showSection` on the position link, `useSectionShow`). It was a bordered warning box until the reason
left the row; pointing elsewhere, the box outweighed what it said.

As a panel of its own the list reaches the bottom of it (`useFillsPanel`, as the booking periods'
table does); in the bundle's column it keeps its cap of 60 % of the view. At that cap, the rest of
the panel stood empty below a list that already scrolled (on screen 2026-11-12).

Two of them declare a FLOOR rather than a share: the scenario name and the state. Everything
here compresses rather than scrolls at a narrow width, which is the right trade for a panel whose
width the reader sets — but measured at 900 px the state read `f…` and `s…`, and whether a scenario
failed is what the list is opened for. Hiding columns outright below some width is the obvious next
step and is not taken: which columns go is a judgement about what the list is FOR.

`GET …/scenario-details` is the authority for *which scenarios does this run have* (settled with the
backend 2026-09-25): it is built from the batch ITSELF rather than from results, so a scenario that
produced nothing is still a row, marked failed. Every other per-unit response is shorter
because each answers a different question — **declared · attempted · produced · counted**.

It is **backtests only by construction** (opened as a panel on a session it says so, `neverHas` in the registry) — an AutoTrader session has no scenario grid, a session IS one unit —
so the route answers `404 artifact_not_produced` there and `PanelColumn` drops the panel, which is
the same absent-source rule every other section uses.

**Five counters on that row are not carried.** Measured over 370 rows on 2026-09-27: `worker_count`,
`trades_requested` and the three signal counters read 0 on every row, including the 18 that
processed ticks and closed positions, while `ticks_processed`, `execution_time_ms` and
`tick_timespan_seconds` are carried on exactly those 18. Nothing is rendered or sorted from the
five — a zero nobody reported is not a figure. Reported to the backend and open.

**Two of that row's figures both look like "time" and are not one axis.** **Market time**
(`tick_timespan_seconds`, their *tick timespan*) runs from the unit's first processed tick to its last, so a
tick-limited scenario ends before the *data window* it was declared to cover. **Execution time**
(`execution_time_ms`) is the MACHINE's: how long it took to run. The roster shows both and keeps
them apart by ink, the market time leading in the primary colour and the execution time secondary,
because ranking scenarios by the wrong one of the two answers a question nobody asked. Execution
time was withheld until contract 13: the field carried seconds under a millisecond name, so 1.98
for 13,584 ticks read as 6.9 million ticks a second. The backend migrated the stored runs, and the
same row now reads 1980.67.

## A window of time — a run of many scenarios

A backtest of 94 trading days filled every list from top to bottom (viewer#64). Where a run has more
scenarios than the trade history summarises at (Settings, default 6), it is read a WINDOW of its
market time at a time — the way a long trace is read — and the window, not a page of N rows, is
what moves, because the question a reader brings is *what happened in March*.

```
 Window  ◀ Feb 2026 ▶  Quarter Month Week   22 of 94 in the window  ×
```

- **What it is:** a stretch of the run's market clock, held in the run's link (`run.window`) and
  stored with it. `null` is *nothing chosen*, so the run opens on its first month (or its shortest
  preset); `'whole'` is the reader's *the whole run*, which the opening month does not override.
  A new run clears it. A copied link does not carry it. A focus named before any window — a link's,
  or one kept with the run — that the opening month would leave out opens the window on the stretch
  that holds it instead, written as chosen, so letting the focus go afterwards moves nothing.
- **What it holds:** the scenarios whose served first and last tick (`first_tick_time`,
  `last_tick_time` on the roster's rows) reach into it, and every scenario without ticks, which no
  window can place outside. Arrangement over served instants — never a figure
  (`run_window_store.ts`).
- **Who follows it:** the scenario list filters its ROWS (and picks none — a window is no choice),
  and the filtering sections read `shown`: trade history, orders, warnings & errors, signal
  sources, the booking periods' table. The run chart's unit menu lists the window's units and the
  unit on show wherever it lies. The executive summary and Run totals keep their run-wide mark, the
  bundle is framed, and the menu bar says it once — `▣ Window Feb 2026 · 22 of 94 · Show all` —
  where no scenario is in focus; a focus is the narrower of the two and is said instead.
- **The booking period timeline draws it as its frame.** Its overview stays the whole run (or the
  focus), so the frame can be dragged over all of it; a drag sets the window after a pause, and the
  bar's presets and the timeline's are the same. The overview packs the scenarios by time, so a run
  of trading days a scenario each is one row (viewer#67); the stretch drawn apart beneath shows a lane
  per scenario, only those with a period in the frame.
- **A new window lets go of a focus outside it** — a choice nobody could see or undo there. One
  inside it stays.
- **◀ ▶ step** a calendar window to its neighbour and a dragged one by its own length, kept inside
  the run; at the run's edge the arrow is disabled.
- **A narrow bar stays one line as long as it can.** Below 36rem the count gives up its words
  (`22 of 94`), and where even that does not fit, the count and its × wrap together — a × alone on
  a second line would belong to nothing, and a bar that wraps on a step moves the list beneath it.

## Choosing scenarios — `run.units`, and what must not be narrowed with them

A run holds up to forty scenarios, and the facet bar only narrows the ROSTER. The selection is the
other half: scenarios are chosen, and the sections that are per-unit follow them.

```
run 20260927_092959_cd1d9b1e · in focus ETHUSD_blocks_06

  roster            marks its row; a click moves the focus, a second click shows the whole run
  trade history     narrowed
  booking periods   narrowed
  warnings/errors   narrowed — but a RUN-scoped warning stays, it is still true
  executive, totals MARKED as the whole run, never narrowed
  run bundle        the whole column is FRAMED, dashed
  menu bar          "⌖ Only ETHUSD_blocks_06 · Show all", once for every panel
  Run chart         draws the scenario in focus
```

**ONE scenario in focus — the lists and the run chart show the same case** (operator, 2026-10-16).
A click puts a scenario in focus, a click on another moves the focus there, and a second click on
the same one shows the whole run again (`toggledFocus` in `context_store.ts`). Several at once was
built first, for comparison, and taken back: a reader works one case at a time, and the run chart
draws ONE unit, so a narrowing of several left the lists and the chart showing different things.
Units are compared where they stand side by side already — the scenario roster's columns, the
groups of an un-narrowed list — and runs in a second browser window. The names stay a LIST in the
run's context, so several can come back as a modifier click without a new shape; a stored list of
several is reconciled to its first. An EMPTY list means the whole run, never "nothing". What a
filtering section shows is the channel's `shown` — the focus, else the window's scenarios (below),
else `null` for the whole run — and `isShown` reads it, so no call site branches on the cases.

**The narrowed column is framed, not merely announced.** A sentence above a list cannot say how far
a manipulation reaches; an edge can. The frame wears the annotation role — a marked division — and
is dashed, the channel that survives for a reader who cannot separate the hues.

**A selection never moves the layout.** The frame's room is always there, transparent until a
narrowing colours it: drawn only on a choice, its border and padding indented every panel and the
statement above it pushed the column down a line, so what the reader was looking at slid away under
the click. The statement is said ONCE, in the menu bar (`NarrowingStatement`), because the focus
reaches every panel and a panel's own bar would repeat it in each group the bundle's members stand in.
Every run-wide label below is a mark (`ScopeMark`) drawn inside a line that already exists — the
executive's and Run totals' on the first currency's title row, the verdict's in its headline — and
says its whole sentence on its title. `run_selection.spec.ts` holds it in a browser: the executive panel's box and the row under
the pointer stay exactly where they were.

**It lives in the run's context, because it is SELECTION.** Panel order and collapsed state are
presentation and stay in the layout's own key; what the reader is looking at belongs to the link,
so a second link (viewer#31) narrows its own run. It sits one step below the run and is
dropped whenever the run above it changes — carried across, it would narrow a new run to a name
that run may not have, or to one it does, which then reads as a choice nobody made.

**It reaches the panels ambiently** (`use_scenario_selection.ts`), for the same reason the display
preferences do: it applies to every panel, only four act on it, and a prop on `<component :is>`
hangs a stray attribute on the ones that do not declare it. The channel carries the SETTER too,
because the roster changes the selection — routed back as an event, the generic panel shell would
have to forward a run-specific emit, which is the domain leaking into the part that must not know
it. The app root supplies it (`use_run_report_channels`), so it reaches a section wherever the
section is drawn.

**The figures that are run-wide and cannot be split are LABELLED rather than filtered:** the
executive KPI table (one row per CURRENCY), Run totals (a fold over every scenario), the
reconciliation verdict in Booking periods, and the outcome counts
in Warnings & errors. Run totals joined them in viewer#42: inside the bundle's dashed frame its money
read as the focused scenario's. There were two more once: the order
funnel and the per-currency analytics stood in Trade history too, and both are gone — 17 of the 19
fields in `trade_history.analytics[]` are identical in value to `run-summary.currencies[]`, which
the executive panel prints above them on the same page. The backend confirmed the duplication is
deliberate (one derivation, two routes) and that the summary's copy is the one to show. A run-wide number sitting unlabelled over one scenario's
rows reads as that scenario's — the same class of silent wrongness the narrowing exists to remove.
The executive table matters most because it sits at the TOP: a reader who has just
narrowed meets it first. Portfolio is handled by marking instead: its footer is an aggregate with
no per-unit version, and keeping every row also answers the question narrowing raises there, namely
how the chosen scenarios compare with the others.

**A control nobody recognises as a control does not exist.** The roster row was built as a plain
list entry and the first reader to see it could not tell that clicking did anything — the effect
was real but happened below the fold, and the two panels nearest the click did not react at all.
Four things fix that class of problem: the scenario name wears the interactive colour and the row
has a hover surface; the choice is marked on its rows, beside where the click happens; the column
is framed and the menu bar says what is chosen; and the ⓘ in its header says what a click does
(since 2026-11-19 — a line in the layout did until then). Nothing replaces it after a pick: until
2026-10-14 a line naming the choice did, and the swap moved the whole list under the pointer.

**Narrowing happens BEFORE the row cap.** Capped first, the first N trades of the whole run would
be filtered down, and a scenario that traded late would show nothing while the panel claimed it had
drawn everything.

**An empty result is a statement about the scenario.** Every declared unit is in the roster whether
it traded or not, so no trades means *this scenario closed no positions*, never *nothing matched* —
and the empty states say exactly that. A `?unit=` naming a scenario the run does not declare is
called out in the line above the column, but only where the roster actually arrived: it is
backtest-only, so its absence on a session says nothing about the name.
