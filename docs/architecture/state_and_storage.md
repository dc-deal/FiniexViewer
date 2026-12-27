# State and Storage

This document answers where the reader's selection and preferences are kept, and how they come back after a reload. Read it before you change `context_store`, `arrangement_store`, `settings_store` or `tab_storage.ts`, and before you add anything a reader can choose or set.

## Selection State — `context_store` and `arrangement_store`

**The selection lives in a LINK, and the link lives in the context store.** `links.A` holds what the
reader is looking at — `run {id, units, position, window}`, `deployment {id}`, `market {broker, symbol}` —
and nothing outside a link carries a selection. Link A is the main one; more arrive with the docked
panels of viewer#31, where a panel reads its own link's context. There is no URL state (operator,
2026-10-12): the address carries a selection only for a moment, as a link that is applied once — see
*Links* below.

**Every write is an action, and an action applies its cascade.** A restore applies stored values
as they are, without cascading:

| Action | sets | clears |
|---|---|---|
| `selectRun(id)` | `run.id` | `run.units`, `run.position`, `run.window` |
| `setUnits` · `toggleUnit` · `clearUnits` | `run.units` | — the mark stays, as it always did; a click puts one scenario in focus (`toggledFocus`) |
| `mark(position)` | `run.position` | — |
| `setWindow(window)` | `run.window` — a stretch, `'whole'` or `null` (viewer#64) | — the run window store lets go of a focus outside the new window |
| `selectDeployment(id)` | `deployment.id` | — |
| `setBroker(broker)` | `market.broker` | `market.symbol` |
| `setSymbol(symbol)` | `market.symbol` | — |
| `restore(stored)` | everything | nothing |

**The arrangement store keeps it** under ONE versioned key — kept per browser tab, see below —
created in `App.vue` so every view mounts onto the restored selection:

```
arrangement.v1 = { version: 1,
                   links: { A: { run: { id, units, position, window }, deployment: { id }, market: { broker, symbol } } },
                   bars:  { 'run-picker': { selection, search, sort }, 'scenario-roster': { …, scope: <run id> },
                            'trade-history' / 'orders': { …, scope: <run id> } },
                   chart: { timeframe },
                   runChart: { run, unit, timeframe },
                   dock:  <dockview's toJSON()>,  places: { <panel id>: { besides, direction, index?, size? } },
                   panelViews: { <panel id>: { expanded: { 'periods-table': true },
                                               rows: { scope: <run id>, keys: { 'groups-closed': [<scenario>] } } },
                                 <chart id>: { layers: { order, hidden, opacity: { levels: 40 }, options } } } }
```

It is reconciled field by field on load, never trusted: a field of the wrong shape is left empty,
an entry of another schema version is REMOVED rather than converted, and a corrupt one counts as
none. The timeframe belongs to the CHART, not to the link — it says how one chart is drawn, not what
is selected. `dock` and `places` are the dock store's (see [Docked Panels](../panels/panel_dock.md)).

**Each panel keeps its own view in `panelViews`** (viewer#46) — HOW it shows its content, never
WHAT, which is the link's. A record by the panel's dock id, the id `places` uses, so a section keeps
ONE entry in the bundle's column and as a panel of its own. `expanded` holds the folds a panel can
open — the names stand in `VIEW_FOLDS` (`arrangement_types.ts`): the booking-period list, a
deployment's drawdown periods, the Layers panel's groups — and is bound to no run: the list stays open
across a run change, a reload and ⇱ / ⇲. Only what differs from a default is stored, a name this
build does not know is never read, and the dock store drops the entry of a kind this build no longer
has when it attaches; the bundle's reset and the dock's leave it alone. A panel reads and writes it
through `use_panel_view`: `PanelHost` names the panel it draws, `PanelViewScope` names a section in
the column, and `useViewExpanded(fold)` is a writable boolean — without a host it lives for one
mount, as it did before anything was kept. Added under version 1: an entry written before it reads as
nothing kept, so no version had to change. A long booking-period timeline's frame is kept the same way
since 2026-11-19 (viewer#48): `periodWindow` — `{ scope, from, to }`, bound like the rows to the run
or deployment it was set for, read back only as a forward stretch of finite stamps, and left out of a
named layout.
The documentation panel keeps the document on show as `document` (viewer#26), the one entry that says
WHAT is shown: no link carries a document. A named layout leaves it out, as it does the rows and the frame.

**A chart's drawing layers are part of its view** (viewer#41): `layers` under the chart's dock id,
written by the Layers panel through `use_chart_layers` and read by the chart's store — the order
moved, the layers hidden, an opacity below the whole, an option switched; only what differs from the
chart's own arrangement, and nothing at all for a chart nobody arranged. Read field by field like the
rest — a layer or an option this build does not know is never copied, an opacity outside 10–99 % is
none — and reconciled against the layers the chart draws whenever it is used. Bound to no run.

**So are the heights of its panes** (viewer#57): `panes` under the chart's dock id, the weight of
each pane the reader dragged — the library's stretch factor, never pixels, so another window height
keeps the proportion — and `maximized`, the pane given the whole height. Read field by field: a pane
this build does not know, or a weight that is no positive number, is never copied. Bound to no run,
and carried by a named layout as the layers are ([Chart Panes](../panels/chart_panes.md)).

**`rows` keeps row keys of ONE run** — in Trade History the trades whose fills are open and the units
opened or closed by hand, in Orders the scenarios closed by hand — under `scope`, the run the panel's
own model names, read at use and never watched. Under any other run they count for nothing, and the
first change there replaces them whole, so a panel keeps one run's rows; going back before that
finds them again. `useViewRows(list, scope)` reads and writes them, each list keeps its newest
hundred (`VIEW_ROW_CAPS`), and a named layout may carry `expanded` but never `rows`, which belong to
what is shown. The positions opened in Orders are not kept: each one brought back would ask for its
step stream again.

**Each browser tab keeps its own** (`src/tab_storage.ts`, viewer#31, 2026-10-14) — the arrangement
and the column's `layout.v1` alike, which is what makes a second window the way to compare two runs.
A tab reads its own `sessionStorage` entry. A NEW tab has none: it adopts the last one any tab saved
and keeps it as its own, so another tab's later write never reaches it, not even on a reload. Every
write goes to both — the tab's own, and `localStorage` as the start of the next new tab. The
settings and the named layouts are the reader's, not the tab's, and stay in `localStorage` alone.

**What is the reader's follows another window** (since 2026-11-03). Each window read it once and
wrote it whole, so the last window to write took back what another had just changed. The browser
tells every window but the writer, and `onSharedWrite` in `src/tab_storage.ts` makes the settings
and the named layouts read it again. The named layouts also read the stored list
before every write, so a layout saved in another window is never lost — see
[Named Layouts](../interface/named_layouts.md), which holds the dock, the places, the views no run is
bound to and the bundles' columns under a name, in three sizes, and which layout a tab loaded as
`layout` and in which size as `layoutSize` in its `arrangement.v1`.

**Adopted at the READ, not at the first write.** With one shared key, measured in the browser on
2026-10-14, a reload brought back the column the OTHER window had changed every time — the column's
layout is written only when it changes, and this tab had changed nothing — and the other window's
run whenever its delayed save landed between this tab's leaving and its reading.

**The data stores are facades over it.** `runs_store.selectedRunId` / `selectedUnits`,
`deployments_store.selectedDeploymentId` and `selection_store.broker` / `symbol` / `timeframe` are
read from the context and the arrangement; `selectRun(id)` sets the context and loads. `loadRun`
checks the id against the index, and an answer that arrives for a run no longer selected is
discarded — the case a restore and a quick click produce together. An id the index does not know is
asked for once more before it is called gone, because not known YET is not gone: a deployment can
name a session newer than the index the Runs panel loaded. `loadDeployment` does the same against
the ledger.

**Binders do the loading a view needs on mount:** `use_run_binding` and `use_deployment_binding`
load the index, then the stored selection; `use_chart_binding` resets a timeframe the symbol has no
coverage for. The run side is called at the APP ROOT since 2026-10-14, together with
`use_run_reports_loading` (the run's sections) and `use_run_report_channels` (the channels the
sections read): a section opened as a panel of its own needs all three while the run bundle is
closed or behind a tab, and a docked panel is drawn only once it is first shown. Fetching the index
again when the run list is shown again stays in that panel — it is the one place that knows. The bars store REPORTS that case (`timeframeUncovered`) and never writes a selection
itself — a data store that changes what the reader chose is the defect this replaced.

**A picker opens collapsed on a selection it finds at mount.** Its `watch` sees only a CHANGE, and a
restored selection is none — measured 2026-10-13 in the browser, where every restored run opened
with the whole list above it.

### Links — a selection in an address, applied once (viewer#60)

A link says *look at this*: the server, the run, the scenarios in focus, the position marked, and the
run chart's timeframe and moment. The run's window of time (viewer#64) is not carried yet: the run opens on
its first window, as it does without a link — or, where the link names scenarios in focus outside it, on the
stretch that holds them. Its keys are the link keys of the context store; never the layout,
which is where things stand and stays the reader's own (`link_address.ts`).

```
http://localhost:5173/?server=default&run=<run id>&units=<unit>&position=<scenario>~<position id>&chart=M1@2026-10-07T15:30:00Z
```

- **Copied on demand** from the run chart's quick bar (the link button): this window's server, the run, the
  scenarios in focus — or the unit on show where none is — the marked position, the timeframe and the
  bar in the middle of the stretch on show. What came of it stands at the button: ✓, or ✕ where the
  clipboard refused. What it does stands behind the quick bar's ⓘ, with the Layers button. In a narrow chart the button gives way, after the word *Layers* and with the ⓘ: the unit's name is what the bar is read for.
- **Applied once, as a pick** (`use_link_from_address.ts`, at the app root after the layout by run).
  The parameters leave the address at once, so a reload shows the stored state. Once the run index is
  there, the run, the scenarios and the position are chosen through the stores' actions, and
  `pickRun` of `use_layout_by_run.ts` takes the run as picked — also the one a reload brought back, which
  no watcher sees change — so the layout its kind maps to is offered or loaded as Settings › Layouts
  says. Then the run chart comes to the front on the timeframe, centred on the moment
  (`centreOn`, held until the unit it is for is on show: its unit resolves once the run's reports are in).
- **Another server:** a link to a server set up here switches to it — which identifies it and reloads
  the page — and waits in this tab's `sessionStorage` until it is applied there. A link to a server not
  set up here is applied nowhere, and the menu bar says so beside the servers.
- **What does not read is left out**, never guessed; a run the server does not have is said by the run
  panels as for any run that is gone. Nothing in an address can stop the app from starting.

## Settings — three kinds of state, and which one needs an account

There are three kinds of state in this application and they do not share a home. Getting the line
wrong is what makes a restored view show the wrong thing or a preference travel to someone who did
not ask for it:

| | What it is | Where it lives | Needs an account? |
|---|---|---|---|
| **Selection** | which run, scenario, deployment, symbol, filter | the links and bars of `arrangement.v1`, per browser tab | never |
| **Presentation** | panel order and placement, collapsed state, a panel's own folds, a list's sort, a chart's timeframe, theme, thresholds, caps | per browser tab the column's `layout.v1` and the rest of `arrangement.v1` — `dock`, `places`, `panelViews`, the timeframes; the settings in `localStorage` | no |
| **Operation** | writing, triggering a run, changing a configuration | nowhere yet | **yes — and only this** |

Two consequences follow. **A settings menu needs no user system**: everything it holds today is
presentation, it is per-machine by nature, and putting it behind a login would make the viewer
worse rather than safer. And **a user system is driven by write, not by settings** — identity earns
its keep the moment the browser can change something on the other side, which the read-only API
does not allow (see [API Token](container_topology.md#api-token--the-dev-proxy-holds-it-the-browser-never-does), and issue #22).

- **`src/stores/settings_store.ts`** — presentation state under the single versioned key
  `settings.v1`. Reconciled on load field by field and never trusted: the result is built from the
  defaults and a stored field is adopted only when it passes its own check, so a key this build
  does not know is never copied and a key the stored value lacks takes its default. The schema
  version guards what a field check cannot — a field that kept its name and changed its meaning.
  An out-of-range value is **ignored, not clamped**: a number silently changed to a different one
  is a wrong answer.
- **`src/types/settings_types.ts`** — the shape and `DEFAULT_SETTINGS` beside it, because a default
  that drifts from its type is the defect that placement prevents.
- **`src/components/TopMenu.vue`** — the application menu in the shell header, behind one burger
  trigger: settings, a theme entry that names the theme it switches TO, and About.
- **`src/components/SettingsDialog.vue`** — two tabs: **Display** (the preferences) and **Layout**
  (the way back to the suggested order of the docked panels, and the export and import of the
  order of the sections in the run bundle). Every open starts on Display.
- **`src/components/AccountStatus.vue`** — the identity below, in the status bar beside the
  server. Who the viewer works as is a fact to see at a glance rather than a setting to
  open, so it left the settings' Account tab on 2026-10-13.
- **`src/components/MachineStatus.vue`** — how full the machine is, at the right end of the
  status bar (see [How full the machine is](../interface/menu_bar_status.md#how-full-the-machine-is--get-apiv1machine-resources)).
- **`src/components/base/AppDialog.vue`** — every dialog's frame: what is set or read and then
  closed — the settings, About — rather than kept open beside the work, which is a panel. One
  frame, so no dialog re-invents the overlay or the close: 80 % of the window caps both sides, the
  content scrolls inside it, and a dialog whose content must not move the frame — the settings,
  switching tabs — gets a fixed height. `AboutDialog.vue` is the second user.
- **`src/stores/caller_store.ts`** — who the server takes this client to be.
- **`src/stores/machine_store.ts`** — the machine's last reading, asked again every few seconds.
- **`src/composables/use_display_settings.ts`** — how a preference reaches a panel.

**A panel does not read the store.** The app root provides the display subset (`use_run_report_channels`) and a panel injects
it, with the defaults as the fallback — so a panel mounted on its own, or by a future live host,
behaves exactly as it did before settings existed. Ambient rather than a prop for the same reason
the theme is: it applies to every panel, only some care, and passing it to all of them would hang a
stray attribute on the ones that do not declare it.

**Why one store even though the destination is a server.** These values will eventually be stored
by FiniexTestingIDE rather than the browser (issue #22). That is not an argument for waiting — it
is the argument for the store: the expensive part of the later move is not relocating the values,
it is *finding* them once they have spread across a dozen components. The same bet this project
makes at the display-string marker, for the same reason.

**The shape of that destination is agreed (2026-09-24), and it decides what this store is.**
Preferences will be a **generic document per account whose schema this project owns** — the backend
stores it opaquely. Scenario *configurations* are the opposite: typed and validated by the backend
against the components' parameter schema, never by the viewer's authority. So the settings store
stays a **thin cache** whose reconciliation is ours to keep, and it never reconciles a
configuration — which is the same line the Configuration panel already draws from the other side
(*show, never resolve*).

**One hazard recorded rather than solved.** Stored settings are discarded whole on a schema-version
mismatch, which is right for a per-machine file. Once the same document lives on a server and is
read by two machines, that rule lets an older client discard a newer document and write its own
back. It needs an answer in the change that moves the backing, not before — there is no shared
document yet.

**The first real setting is the scenario threshold.** Above that many units a panel makes the
summary primary and the individual unit secondary — Trade history collapses each unit to its group
row, which still carries the name, the net, the fees and the trade count. A thirteen-scenario run
is already hard to read and a forty-scenario run is unreadable; the threshold is what lets the
presentation know how many units it is dealing with. Nothing is ever hidden silently.
