# Booking Periods

Booking periods come from FiniexTestingIDE's ledger, and one table and one timeline draw them for a single run and across a deployment alike. Read this document before you change `BookingPeriodTable`, `BookingPeriodTimeline` or `TimelineChart`, because a change shows in both places.

**The booking-period components are shared by both views.** `BookingPeriodTable` takes rows and
the declared key tuple as props, so the run panel and the deployment view are two callers of one
table rather than two implementations of it. The timeline is split in two on purpose:
`base/TimelineChart.vue` places numbers on a scale and knows nothing about runs, periods or time,
while `runs/BookingPeriodTimeline.vue` holds every domain decision — what a lane is, which clock
the axis carries, how a period becomes a coloured span. No package was added for it: a Gantt
library would be a dependency for one view, and a proportional bar on a linear scale is a hundred
lines that stay themeable through the existing tokens.

**The booking periods are FiniexTestingIDE's ledger, and the table reads them as one** (#46, their
glossary: *journal · ledger · closing*). Every period row carries the card its bar on the timeline
has — one builder, `runs/booking_period_card.ts` — which holds what a narrow panel's columns gave up;
the rows stay read-only and can be focused, so the card is not the pointer's alone (`RecordList`,
a read-only row with a `rowCard`). A period's card says what the period DID and, since contract 35,
what it CARRIES at its seal — their two kinds of figure: the account's decline so far
(`account_max_drawdown` with its share, *Max account drawdown*), which repeats down the column until a
deeper fall moves it, and where something was still open, how many positions (*Open positions*) and
their unrealised result (*Unrealized*). Nothing open is nothing said, and a run recorded before
contract 35 serves the four null on its own route, so its cards say none of it. Since contract 40
a period says how many ticks it applied (*Ticks*, 0 on a trading day the run heard nothing from,
which still books its row), and a period that could value the account at no point reads a dash for
its band, its final equity and its drawdown — absence, never a zero. Each unit of several periods closes with the TOTAL the run's route
serves (`unit_totals`), a sum line in the same columns. Its *Max DD* is the deepest SINGLE period —
which is what the column shows, by their document — and its card puts the account's own decline
beside it, cumulative across the boundaries (`account_max_drawdown` and its share): a fall that runs
across a boundary is deeper than any one period's, and the two side by side are where that shows. A
unit of one period draws no total, since its total is that period again. The deployment view draws
none: its route serves no unit totals. The figures over many periods — a Sharpe, a Calmar, a month's
drawdown, their *closing* — are not served yet and not computed here; a *Closing* panel waits for
them: testingide#617 (announced 2026-10-20, contract 37 or later) serves them per unit, or per
deployment across its sessions.

**Nothing run-wide stands under the table, and as a panel of its own the table fills it**
(2026-10-19). A footnote printed the deepest period drawdown over every scenario and the final
equity of all accounts; nobody read it, the second stood in the executive summary already — with
the account's own deepest drawdown and the scenario it fell in — and a unit's deepest period
drawdown stays on its total's card. What is left below the rows is a caveat, and only where it
applies: *Other account currencies*, because the rows are one currency's. The table's list was
capped at half the panel whatever stood around it, so the rest stood empty below while it already
scrolled; as a panel of its own (`useFillsPanel`) the table now takes what the timeline leaves,
the whole of it scrolling with its headings sticky. In the bundle's column the sections stack,
and the list keeps its cap of half the view, as on the deployment view.

**The two outermost axis labels hang INWARDS, and that is layout rather than taste.** A label
placed at its mark and pulled back by `translate` moves on screen but not in layout, so a centred
label at the far edge keeps half its box past the chart. The panel around it then offers a
scrollbar for something nobody can see — measured 2026-09-29 at 67 px — and scrolling that phantom
slides the lane-label column out of view, which is how `GBPUSD_blocks_01` came to read as
`locks_01`. The first label therefore hangs right of its mark and the last hangs left, whichever
branch placed them, evenly spaced or one per kept piece. `e2e/panel_layout.spec.ts` holds it,
because only a browser can measure it.

**Once the browser has measured, every label is judged in PIXELS** (2026-10-14). The chart reads
its own width and, from a hidden probe of ten characters, what one character takes — the labels are
monospace, so a label's width is its length times that. A span shows its name where the name fits
inside it, its short name where only that fits, and nothing otherwise; the whole name is on its card
either way. Axis labels are placed the two ends first, then each on the first row where its box
touches nothing, else the second, else not at all — a label that fits on neither row is dropped
rather than overprinted — and a label that would reach past the axis is slid along it until it lies
wholly on it, its pointer staying at the mark. Until then a share of the width decided, and in a
narrow panel fourteen percent was a few pixels: `period 12` crowded into a bar 40 px wide and three
stamps printed into one. Before a measurement exists — jsdom never makes one — the share rule
still applies.

**A lane too dense for its rings draws its periods edge to edge** (2026-10-19). Every bar wears a
2 px ring in the surface colour, so two neighbours never read as one bar. A year of daily periods
puts a bar every pixel or so, and each ring then covered the bar before it: a lane of some two
hundred periods showed only its last one and read as empty. Where two bars of a lane start less than
6 px apart, that lane drops the ring and draws them edge to edge — every period in view, two
neighbours of one colour reading as one band — and one line beneath the lanes says so; each sliver's
card still names its period. Keyboard focus takes the link colour on the ring, ringed or not.

**Past a fortnight the axis marks the calendar.** Its steps are fixed lengths from a minute to two
weeks, then months — one, three, six, twelve and more — because a month has no fixed length: a
91-day step counted from the epoch put its marks wherever the division fell, and a year found no
365-day mark inside it and kept its two ends alone, the second reading `23:59Z`. A mark names what
turns over there — the time inside a day, the day, the month, at New Year the year — and what every
mark shares stands once beside the scale's name: the month and year, the year, or the years from
first to last. An END of the axis is where the periods stop rather than a round moment, so on a
scale of several days it carries its day; and *All times on* one day is said only where the scale
stays inside that calendar day, not merely inside 24 hours.

**A timeline too long to set its periods apart frames a stretch and draws it again beneath** (viewer#48,
2026-11-19) — overview and detail, the way a long trace is read in a profiler or a range navigator.
The overview stays what it was; where it cannot set two periods apart (the edge-to-edge lane above),
it carries a FRAME in the link role, and a second timeline beneath draws the framed stretch with its
periods apart, each with its ring and its card:

```
Drawn apart  [Quarter] [Month] [Week]
overview  ETHUSD_blocks_01 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░
                           2021 Feb ┃══ Apr ════┃ Jun   Aug   Oct   Dec    ← the frame
Q2 2021   ETHUSD_blocks_01 ▕▓▏▕▓▏▕░▏▕▓▏▕▓▏▕▓▏▕░▏▕▓▏ …
```

- **Only where it is needed.** A run of thirty daily periods, or of a hundred at 800 px, keeps one
  timeline: the frame appears only while the overview draws a lane edge to edge, measured on the
  panel's own width, so a panel dragged narrow can bring it.
- **Moved where the pointer is** (`base/TimelineChart.vue`, its `window`): a press beside the frame
  centres it there, keeping its length; a drag moves it; its edges set its length; the arrow keys step
  it a tenth, with Shift its whole length. The chart asks for every change, always inside the scale —
  a frame pushed past an end slides back rather than shrinking.
- **Its length by the calendar** (`runs/booking_period_window.ts`): *Year · Quarter · Month · Week*,
  each the unit around the frame's middle — a quarter from January, April, July or October, a week
  from Monday — cut at the run's edges, and offered only where shorter than the run: a frame as long
  as the whole would draw it twice. The detail's scale is named by its preset (`Q2 2021`, `Jun 2021`)
  and by its two ends where it was dragged free — by their days (`02 Dec → 15 Dec 2025`), and only
  within two days by their clocks, to the minute (`17 Oct 13:00 → 18:44Z`). The exact ends stand on
  the axis beneath.
- **The first frame** is the longest preset whose busiest lane gives each period 8 px from the run's
  start — the 6 px a ring takes and two to spare: on the year-long run in the archive, at 800 px, the
  first quarter.
- **Kept for the run or deployment on show** (`periodWindow` in the panel's view, through
  `useViewWindow`), after a pause in a drag rather than at every pixel; another scope starts from its
  own. A named layout carries no frame, as it carries no rows of a run.
- **Beneath it, only the lanes with a period in the frame** (viewer#64): a run of ninety-four
  day-long scenarios drew ninety-odd empty lanes under a month.
- **In a run of many scenarios the frame IS the run's window of time** (viewer#64, the `runWindow`
  prop): shown however wide the plot is, labelled *Window*, its presets the run's, its name the one
  the bar above the scenario list says, and a drag sets the window after a pause. The overview then
  keeps the whole run — or the scenario in focus — while the table below holds the window's periods,
  and says so where the window holds none. A run of few scenarios, and a deployment, keep the frame
  of their own. See [Scenario Roster and Focus](scenario_roster_and_focus.md#a-window-of-time--a-run-of-many-scenarios).
- **There the overview packs its scenarios by time** (viewer#67): each goes into the first row whose
  last period closed before its first opens, and a row says how many scenarios it holds
  (`94 scenarios`); a period's card names its own. Ninety-four trading days, a scenario each, are ONE
  row where they drew ninety-four lanes of a sliver each, and the frame stood thousands of pixels
  above the stretch it draws apart. Scenarios that overlap open a second row. The detail beneath
  keeps a lane per scenario in the order chosen; *Order lanes by* orders only that, as the overview
  is by time whatever the order.

The run's Booking Periods and a deployment's draw the same component, so both have it; nothing over
several periods is figured for the frame — the *closing* stays FiniexTestingIDE's to serve (#46).

**The table under the chart carries EVERY field a period has, and stays a table.** It once showed
eleven of the fifteen the hover card shows, so the list meant to make periods comparable carried
less than the thing that describes one. The two answer different questions — *what about this one*
versus *how do they compare* — and comparison is why it is not a card per period: one column is one
field, so the eye runs down it, while in cards the same field sits at a different height in every
one. The width that made the fuller table awkward is bought back honestly: the columns are grouped
under **Period · Result · Account**, and the currency is stated ONCE above the table instead of four
times per row. A response is one currency by construction, but that is the backend's guarantee, so
rows that disagree fall back to the code in the cell.

**A booking close is not a boundary the other lanes share, so nothing is ruled across them.** The
timeline briefly drew a vertical rule at every distinct closing instant. On the lane that closed it
only repeated the span's own edge; on every other lane it asserted a relationship that does not
exist, because the units of a run book independently — where one scenario closes its booking period is not
an event for another. Removed 2026-09-27, with the marker machinery it was the only caller of. The
spans carry their own boundaries; a cross-lane rule belongs to something the spans do NOT encode,
and when such a thing appears it gets designed against real data rather than kept in reserve.

**One lane is a UNIT inside a run and a SESSION across a deployment.** `unit_name` is the profile
name and identical in every session of a deployment, so laning by it stacks every session's
periods into one row — measured: eight periods rendered as two visible bars, six hidden behind
the others.

**The stamps are never rescaled, and this is the sharp edge.** A deployment carries TWO time bases
that differ by a factor of thousands: the ledger's session stamps are wall clock (four sessions of
26 s each, 7 s apart) while a booking period is stamped on the canonical clock the session replayed
(the same ~27 h window in all four). No single axis can carry both. An earlier attempt squeezed
each session's periods into its wall-clock window to produce a staircase, and that drew a session
that does not exist. The axis therefore follows the period stamps, unscaled: sessions that
replayed one window look ALIKE, which is the finding — those runs are comparable because they
covered the same stretch. In a real forward-running deployment the two clocks coincide and the
staircase appears on its own. The wall-clock sequence lives in the sessions table, in `started`,
`ran_hours` and `gap_hours`.

**A drawdown is rendered as a magnitude, whatever sign arrived.** The backend aligned the booking
period column to a magnitude, but stored artifacts written before that keep the negative form and
nothing in the payload distinguishes them. A decline has one direction, so `drawdown()` drops the
sign and loses nothing.

**The reconciliation is a COMPLETENESS check and the panel says so.** `total_*` are summed over the
periods and `run_*` are the run's own counters, but both descend from a single value handed to two
carriers three lines apart. A disagreement therefore means a record was lost on the way — evicted
by a history cap, falling in no period's window — and can never mean the P&L is wrong: an
arithmetic defect moves both figures together and the check stays green. `reconciles` is
three-state, and `null` (the run reports no figure in this currency, so nothing was compared) is
rendered as loudly as `false`. A tick there would claim evidence that does not exist.
