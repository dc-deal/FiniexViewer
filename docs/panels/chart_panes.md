# Chart Panes

The run chart stacks PANES, one above the other on one time axis, the way TradingView and Kraken
Pro do (viewer#57): the pane of the candles on top, and below it the volume in a pane of its own,
with its own scale, and the underwater curve below that (viewer#65). A seam between two panes is dragged to make one taller, and the chart keeps the
heights the reader gave them. *Pane* is testingide#379's word for such a band of a chart — never the
docked *panel*, which holds the whole chart.

```
┌──────────────────────────────────────────────────────────────┐
│   ╷ ┃╷  ┃      ↑                                       0.8760 │
│   ┃ ┃┃ ╷┃╷   ┃┃     candles, the drawings, the marks   0.8740 │  ← the pane of the candles,
│     ╵  ┃ ╵   ╵                                        0.8720 │    on the price scale
│ ▐████ + ████▌   ✕                                           │  ← the time lane, at its bottom
├──────────────────────── seam: drag it ───────────────────────┤
│ ▂▅▃▇▂▁▃▅▂▁▃▆▂                                            1.2K │  ← the volume's own pane, a fifth
├──────────────────────────────────────────────────────────────┤
│ ───╮  ╭──╮ ╭─────────────────────╮  ╭────                0.00% │  ← the underwater curve, down
│    ╰──╯  ╰─╯ ○1                  ╰──╯                   0.10% │    from 0, a trough's ring
└──────────────────────────────────────────────────────────────┘
  10:00          11:00          12:00                               ← one time axis for every pane
```

## The volume — a layer the library draws (2026-10-27)

To the reader the volume is a layer like the others — shown, hidden, fainter — but the chart library
draws it, as a `HistogramSeries` of its own built BEFORE the candles, so it stands behind them where
it shares their pane. Its place in the Layers panel is fixed (`fixed` in the register): never moved,
and no other layer passes it.

- **In a pane of its own by default** — its option *own pane*, on (viewer#57). There it stands on
  that pane's right scale, which says what a bar counts; the candles' scale never sees it. A fifth
  of the pane stays free above the tallest bar — the line its legend and its controls stand on; at a
  tenth they stood over the tallest bars (operator, 2026-11-12).
- **Hidden, it gives its pane up** and the candles take the whole height (operator, on screen
  2026-11-12: an empty pane was room taken for nothing). Shown again, its pane comes back at the
  height kept. It comes back from the Layers panel — the eye on its pane goes with the pane.
- **Its option off, in the pane of the candles**: in the lowest fifth, behind them, on a price scale
  nothing shows. Where the time lane is drawn, that fifth stands above the lane, lifted by the share
  of the pane the lane takes ([The time lane](chart_drawings_and_layers.md#the-time-lane--booking-periods-and-orders-refused-2026-11-08)).
- **Which count**, from the bars' own answer (their `market-data` document): `v` is the traded
  volume, `0.0` on every bar of a feed that carries none, and then `tc` is the measure of how busy the
  market was. `X-Bar-Price-Basis: order_driven` names a venue that prints trades. So the traded
  volume there, the ticks otherwise (`volumeBasis` in `run_chart_store`), and the row says which —
  *traded volume* or *ticks per bar*. That reading of two sentences is put to FiniexTestingIDE.
- **Each bar faint in its candle's direction** — the polarity roles at 45 % of the layer's opacity.
- **The run chart only.** `CandleChart` builds the series only where it is handed a `volume`; the
  free chart, which draws no layers, builds none and stacks one pane.

## The underwater curve — the account below its peak (viewer#65, 2026-12-25)

How far the account stood below its running peak, over time — their `state-frames` document's own
words: *"a chart's underwater curve drawn from the frames agrees with them"*. A layer of the Layers
panel, fixed like the volume, always in a pane of its own below the volume's and above a worker's.

- **Each state frame's `account_drawdown_pct`**, read with the frames the chart's recorded window
  already serves beside a worker's series (`indicator_series_store`, keyed by `record_no`). The rest of
  a frame is dropped. A null value, and a frame recorded before contract 67, is a gap in the curve.
  Where no frame carries a value — all recorded before it, or served by an older server — the pane
  gives its room up and the Layers panel says *no frames*.
  The read reaches one period past the last bar's open, so the frames inside that bar are read too.
- **At its own instant within its candle**, never a point of the time scale: a frame a minute apart
  would part the candles of a coarser timeframe (why a worker's series draws only on its own and finer
  ones). So a primitive paints it (`underwater_curve.ts`), as far into the bar as the frame lies into
  its period, on every timeframe.
- **A sample, not the slot's deepest** (testingide, 2026-12-25): a dip between two frames is not drawn.
  The troughs of the five deepest periods were measured at every tick, so they stand as rings of
  their own at their `depth_pct`, their rank beside them — never spliced into the curve, and a ring
  may stand below it. A ring's id and card are its band's, so the pointer on it draws the band's
  bounds through the candles.
- **The pane's scale runs down from 0** (`invertScale`), fitted to the deepest sample or trough in
  view, printed as the report prints a depth (`percentFigure`). It hangs on a series that draws
  nothing and carries, at each bar's open, the reading of the last frame inside it: the library draws
  a pane only for a series, and its crosshair snaps to one — at 0 it pulled the crosshair to the top,
  at the reading it says the bar's drawdown on the scale, as the legend does.
- **No frame, no pane** — hidden, or none read. A backtest's are served since contract 76, but it
  records them only where its scenario asks for them; else its row is grey, and its help card says why.
- **Its legend** says the drawdown of the last frame inside the bar under the pointer — the last
  bar's otherwise — and nothing beside the word where no frame fell in that bar.

## The heights — a weight, kept

- **A pane's height is a WEIGHT against the others', never pixels** — the library's stretch factor
  (`IPaneApi.setStretchFactor`). A window of another height, a dock seam dragged or a size of another
  layout keeps the proportion. The candles stand at 2, the library's own weight for its first pane,
  and the volume at 0.5 — a fifth of the height, where Kraken Pro stands it
  (`DEFAULT_PANE_WEIGHTS`).
- **A drag of the seam is read when the pointer is let go.** The library drags a seam by changing
  the weights of the two panes beside it and says nothing while it does, so `use_chart_panes` reads
  every pane's weight on the window's `pointerup` and tells the chart's store only where one moved: a
  click that dragged nothing, or a drag elsewhere on the page, writes nothing.
- **Kept with the chart's own view**, `panelViews['run-chart'].panes` — only a pane the reader
  dragged, read field by field: a pane this build does not know, or a weight that is no positive
  number, is never copied ([State and storage](../architecture/state_and_storage.md)). Bound to no
  run, so another unit, timeframe or run keeps them.
- **Part of a named layout, as the layers are**, and of each size of it: loading *Backtests* lays
  the panes out as that layout holds them, and a layout that holds none stands them at their
  defaults ([Named layouts](../interface/named_layouts.md)).
- **Applied when the panes change**: the chart built, the option switched, a layout loaded. The
  library makes a new pane at its own weight, so every pane is set to the kept weight or its default
  each time (`applyWeights`) — and only then: laid out again on every change of the volume, bars
  loaded at an edge or a layer switched, the weights undid a drag the reader still held.

## What moves nothing

- **The volume hidden in the pane of the candles moves no candle**: its scale is one nothing shows.
- **A change of the candles' form builds the new price series before the old one goes.** The library
  removes a pane left empty, and for that moment the pane of the candles was: the volume's pane moved
  up and took the candles (found while building, 2026-11-12).
- **The lane, the marks and their cards stay in the pane of the candles.** The drawing host is
  attached to the price series, so it draws and hit-tests in that pane alone; over the volume's pane
  the pointer finds nothing of them.
- **The seam reads as a seam**: in the rule colour at rest, and under the pointer the accent, faint,
  over its 9 px handle — the colour of what can be acted on (`chartColours`).

## The legend — each pane's figures at its top left (2026-11-12)

```
│ O 0.87972  H 0.87975  L 0.87970  C 0.87973                    ▦ … M1 │  ← the legend · a notice
│   candles …                                                           │
├───────────────────────────────────────────────────────────────────────┤
│ Ticks 36                                                              │  ← the volume's legend
```

- **The bar under the pointer, the last bar off the bars** — its open, high, low and close on the
  instrument's price step once the broker report is there (`priceAt`), and the volume's value in the
  form its own scale prints — `669.42`, `1.23K` — through the library's own format
  (`priceFormatter`), so legend and scale read alike: `669.41895978` as served stood beside `20K`
  (operator, 2026-11-12). Nothing is computed: no change from the bar before, no time, which the
  time axis already says. The labels stand quiet, the values in plain ink, in the one text size.
- **The volume says what it counts**: *Volume* where the bars carry the traded volume, *Ticks* where
  the venue prints no trade. In its own pane it has a legend of its own; in the pane of the candles
  its value stands behind the close. Hidden, it says nothing — it has given its pane up.
- **At the top of its own pane, whatever the seam does.** The library says nothing when a pane changes
  size, so each pane's element is watched (`track`, `boxes` in `use_chart_panes`) and the legend
  stands by what was measured.
- **It takes no pointer** — the chart under it keeps every move — and it takes the plot's width before
  it wraps: at 60 % of the chart beside the report, the close went to a line of its own. A line too
  long for the width wraps rather than being cut, so no value is lost (operator, 2026-11-14).
- **The series on the candles fold away behind the bar's figures** (operator, 2026-11-14: *"ich sehe
  mir die formen an, die koordinaten interessieren mich nur sekundär"*), as TradingView folds the
  legends of its studies. The first line always stands; beneath the series, or alone where they are
  folded, a fold in the link's ink — the one part of the legend that takes the pointer — says `▾`
  open and `▸ 3` closed, the count of the lines it holds. It stands at the start of a line, where the
  width of the figures cannot move it. A pane of series alone has no line of its own to keep, and no
  fold. Closed legends are kept with the chart's view by the panes' names (`closedLegends`), and in
  a named layout.
- **The notices moved to the top right**, beside the price scale (`ChartNotices.vue`): the top left is
  the legend's, as in TradingView and Kraken Pro. The chart states the plot's width as
  `--chart-plot-width`, from the library's own report of it (`subscribeSizeChange`), so a notice keeps
  clear of a price scale that widens.
- **The free chart has it too** — the same `CandleChart`, its candles only.

## The controls — on the pane under the pointer (2026-11-12)

```
│ O 0.87972  H 0.87975  L 0.87970  C 0.87973                        ◉ ⤢ │0.8797
├────────────────────────────────────────────────────────────────────────┤  ← double click: first heights
│ Ticks 36                                                          ◉ ⤢ │60
```

- **At the top right of the pane's plot, beside the price scale** (`ChartPaneControls.vue`), never
  behind the legend: its figures change width with every bar, and the controls jumped with them
  (operator, on screen 2026-11-12). They show while the pointer is over the pane and take the
  pointer only then; a keyboard reaches them all the while, and one focused shows. The notices stand
  a row below them.
- **Two steps, so a long legend stays readable** (operator, on screen 2026-11-14: the controls stood
  over the end of a line of figures). The pointer over the pane shows them faint — forty per cent
  see-through — and BEHIND the legend; the pointer over the controls themselves, or a keyboard on
  one, brings them in front of the legend, whole, on the chart's own surface.
- **The eye and the ✕ are the pane's group's** (`layer_groups.ts`), the same as the eye at the pane's
  heading in the Layers panel: one state, above every layer's own switch. The pane of the candles
  cannot go, so its eye hides what it draws; a pane of its own goes at its ✕ and gives its room up —
  the Layers panel shows it again, as the Panels menu does a panel (operator, 2026-11-14: an eye that
  made a pane vanish read wrong; Kraken Pro removes a pane at a bin, and nothing of ours is deleted,
  so the app's own ✕ for *hidden, there to come back*). Shown again, each layer in it stands as it
  was set.
- **The arrows give a pane the whole height**, the others folded to nothing — the library keeps
  2 px of a pane, too little to draw in. At 22 px the candles, the lane and the legend stood on each
  other (operator, on screen 2026-11-12). A folded pane's legend stands as a line in the pane at the
  whole height — at its top for a pane folded above it, which pushes its own legend down a line, just
  over the seam at its bottom for one folded below (`legendTops`) — and keeps no controls: the arrows
  of the pane at the whole height give the heights back. Only where there are two panes.
- **Kept like the heights** (operator, 2026-11-12: TradingView keeps them, however odd): the pane
  given the whole height stands with the chart's view (`maximized`) and in a named layout, each
  size of it on its own — Mobile may give the volume the whole height while Full does not. A drag of
  the seam ends it: the heights drawn are the reader's from then on.
- **A double click on the seam brings the first heights back**, as VS Code's sashes do — what the
  reader arranges is resettable. A release is compared with the weights last laid out, so neither the
  double click nor a click beside a folded pane reads as a drag.
- **One hint says it all** (`chart-panes`), above the chart beside the one for the marks, until put away.

A drag reads the panes on screen, and a pane not on it keeps the height it had — the volume hidden,
a worker's pane of another run or timeframe — up to the newest twenty-four panes kept. Before, a
drag kept only the panes it read, and a hidden volume came back at its default.

## Frame and background — a pane set apart (2026-11-13)

```
▾ VOLUME PANE
     ● Volume                       ◐        ├──────────────────────────────┤
       ◉ Own pane                            │░ Ticks 238 ░░░░░░░░░░░░░░░░░░│  background: the raised
       ◉ Frame                               │░▂▅▃▇▂▁▃▅░░░░░░░░░░░░░░░░░░░░░│  surface, frame: a rule
       ○ Background                          └──────────────────────────────┘  along its edges
```

- **Two switches, in the options of the pane's first row** (operator, 2026-11-13): the candles' row
  for the pane of the candles, the volume's while it stands in a pane of its own, a worker's first
  series for its own pane. A later row of the same pane sets nothing — the trades' row stands first
  in the list of the candles' pane and is not the pane's.
- **Off for every pane by default.** Only what is on is kept, by the pane's name, with the chart's
  view and in a named layout, like the heights.
- **One pane primitive each**, in the library's `bottom` stage: the background is the surface a panel
  stands on (`--color-bg-surface`), the frame a device pixel of the overlay's rule
  (`--color-border-overlay`). The library takes a pane's primitives down with the pane, so they are
  painted anew after every layout of the panes, taken off before it while each pane still stands.

## Where it lives

- `src/types/chart_pane_types.ts` — the panes we stack of our own (`CHART_PANE_IDS`); a pane in
  general is a name, a worker's the backend's, and `PaneWeights` is kept by it.
- `src/composables/use_chart_panes.ts` — the weights applied, and read back once a drag is let go;
  where each pane stands in the frame, measured whenever one changes size.
- `src/components/chart_legend.ts` — what each legend says, from one bar and the volume (`paneLegends`),
  and where each stands (`legendTops`).
- `src/components/ChartPaneLegend.vue` — the legend itself, shown where it is placed.
- `src/components/ChartPaneControls.vue` — the eye and the arrows at the pane's top right.
- `PANE_LAYERS` in `chart_pane_types.ts` — the layer each pane's eye switches.
- `CandleChart.placeVolume` — which pane the volume stands in, on which scale, and the count of panes
  on the element (`data-panes`), since a canvas cannot be read back. A worker's panes stand below it:
  taken down before the volume moves and built again after, see [Indicator Series](indicator_series.md).
- `run_chart_store` — `volume.ownPane` from the layer's option, `paneWeights` and `setPaneWeights`,
  `maximizedPane` and `setMaximizedPane`, `paneLooks` and `setPaneLook`, `resetPanes`.
- `src/components/pane_look.ts` — the primitive that paints a pane's background and frame.
- `src/components/underwater_curve.ts` — the underwater curve's primitive and its placing; built
  and taken down by `CandleChart.placeUnderwater`, handed by `run_chart_store.underwater`.

## Not built yet

- **A group for each source below a pane** in the Layers panel — framework, the algo, a worker
  instance — once #379 serves layers of its own. The tree and the names (`algo:<name>`,
  `worker:<instance>:<name>`) are agreed with FiniexTestingIDE as a direction (2026-11-12):
  [Chart Drawings and Layers](chart_drawings_and_layers.md).
- **A worker's own pane on the free chart**, computed on request over a window of bars. A session's
  is drawn since contract 55: [Indicator Series](indicator_series.md).

## How it is tested

- `use_chart_panes.test.ts` — the weights laid out, kept or default, or one pane at the whole height
  and the other folded to a line; a drag told once, never for a click that moved nothing or a chart of
  one pane; no longer heard once unmounted; each pane's place measured, and again when it changes size.
- `underwater_curve.test.ts` — a frame within its candle, none before the first bar or past the
  last; the curve broken at a gap; a trough at its own depth; the scale from 0 to the deepest in view;
  the legend's reading of a bar.
- `chart_legend.test.ts` — the figures of a bar as served, at the tick size; the volume's word and its
  value in the format handed in, its own legend or behind the close, and nothing while hidden; the
  underwater pane's drawdown below the volume's; each
  legend at the top of its pane, a folded pane's as a line in the pane at the whole height.
- `candle_chart.test.ts` — the volume in its own pane at a fifth, or in the pane of the candles; moved
  between them as its option switches, never built anew, and its pane given up while hidden; the kept
  weights laid out and the dragged ones told; the new price series built before the old one goes;
  the legends at the top of their panes, following the bar under the pointer, and the plot's width;
  the controls of the pane under the pointer, the eye, the whole height and back, and a double click
  on the seam asking for the first heights; the underwater pane below the volume's and above a
  worker's, given up without a frame, its legend and a trough's card.
- `arrangement_store.test.ts`, `named_layouts_store.test.ts`, `run_chart_store.test.ts` — the weights
  and the pane at the whole height read field by field, kept beside the layers, saved with a layout
  and laid out by it; a drag ending the whole height, a reset taking both.
- `run_chart_view.test.ts` — the eye handed to the layer's lever, the arrows and the reset to the store.
- `e2e/chart_panes.spec.ts` — in a real browser, the panes read off the library's table
  (`e2e/pane_rows.ts`): the volume at a fifth with the lane in the pane of the candles; a seam dragged
  and kept through another window height, another unit, a chart built anew and a reload; the volume
  hidden giving its pane up and coming back at the height dragged, and in the pane of the candles
  moving no candle; each legend at the top of its pane on one line, following a seam, and the bar
  under a real pointer; the controls at the pane's top right, the whole height kept across a reload
  and given back, the eye hiding the volume; a double click on the seam for the first heights.
