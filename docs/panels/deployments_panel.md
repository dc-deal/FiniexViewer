# Deployments Panel

A deployment is the identity a series of runs share, and the deployment side follows one bot across its restarts through the ledger rather than through a run's artifacts. Read this document before you change the deployment list, the deployment bundle, `src/components/deployments/` or `deployments_store`; the booking periods it draws are described in [Booking periods](../runs/booking_periods.md).

## A list that picks, and a bundle that shows (viewer#43)

A backtest is read one run at a time; a bot that runs for thirty days is not. There the object of
interest is the **deployment** — the identity a series of runs share — and the question is what
happened across the restarts. Since 2026-10-27 the deployment side is built the way the run side
is: a list that picks, and a bundle whose members each open as a panel of its own.

```
[☰ Deployments]        [▤ Run bundle] [▤ Deployment bundle · deploy_…205734]   ← a tab behind the run bundle
 the ledger, one row                   Deployment deploy_…205734 demo_btcusd_bot   (its row on the card)
 per deployment and                    ▾ Sessions          ⇱    the counts, the advisory, each currency
 account currency                      ▾ Booking periods   ⇱    the timeline and the table
Panels ▸ Deployments ▸  Deployment list · Deployment bundle · ─ · Sessions · Booking periods
```

- **The list** — `src/views/DeploymentsView.vue` with `DeploymentPicker`. A pick chooses the
  deployment and shows its bundle as a selection (`reveal('deployment', 'selection', 'deployments')`)
  — never reopening one the reader closed. The list stays whole and marks the pick, as the run list
  does; it no longer folds.
- **The bundle** — `src/views/DeploymentBundleView.vue`, kind `deployment`: the chosen deployment's
  line (its id and bot, its ledger row on the card, `deployment_card.ts`) above a `PanelColumn` of
  its members. Its tab says *not one series* where the advisory fires, and its ⋯ carries *Collapse
  all* and *Reset bundle* like the run bundle's.
- **The members** — `src/deployment_sections.ts`: *Sessions* (`DeploymentSessionsPanel`: the counts
  line, the advisory above the table it qualifies, and each currency's header and sessions) and
  *Booking periods* (`DeploymentPeriodsPanel`). Their models come from `deployment_sections_store`,
  read off `deployments_store`; open as a panel of its own, a member is drawn by
  `components/dock/DeploymentSection.vue` and ⇲ puts it back. As a panel its tab reads *Deployment
  sessions* or *Deployment booking periods* (`panelTitle`): beside the run report's *Booking periods*
  two tabs read the same (operator, on screen 2026-10-27), and a test holds every kind's title apart.
- **Where it stands.** The first arrangement holds it as a tab behind the run bundle, not beside the
  list: there it would make the arrangement four columns wide, and as a tab beside the list a pick
  would leave it behind, since a pick never covers its list. A stored arrangement without it gains it
  there, whether a deployment is chosen or not — never one the reader hid (decided 2026-10-27).
- **Loading.** `use_deployment_binding` runs at the app root, so the bundle and its members have the
  ledger while the list is closed; the list asks for the ledger again when it is shown again.
- **The jumps.** *Open deployment* (a session row's link, an activity) shows the bundle; *Show in
  list* from a deployment's run shows the list.

**Choosing a deployment is a facet bar over a flat list**, the same `FacetBar` + `RecordList` the
run picker and the scenario roster use — the select box it replaces showed `bot · deployment_id`,
**two of the twelve fields a ledger row carries**. The other ten — how many sessions, when the
first and last started, what it earned, how deep it fell, the longest idle stretch, whether the
configuration moved — were invisible until something had been chosen, which is the run cascade's
defect one level shallower: a reader choosing a deployment is choosing between its HISTORIES.

The columns give way by rank as the panel narrows, a card for the rest; what stays is the last
start, the id, the bot and the net P&L. The last start stands FIRST, as `Started` does on the run
list (operator, 2026-11-13: a list of what ran is scanned by when). The list takes the height of its
panel, the history standing in the bundle beside it. `Bot` is rank 1 beside the id deliberately: the id is minted per deployment
and says nothing a reader recognises, while `bot` is what the profile is CALLED — and neither alone
answers *is this the one I mean*, because the id is a stamp and an operator improves the name.

**One row per (deployment x account currency), and the store keeps all of them — plus the key that
says so.** A P&L added over two currencies is not a number, so the ledger splits the rows and the
view shows one header block and one sessions table per currency. `deployment_id` alone is therefore
NOT a key — picking the first match would drop a whole currency's figures, silently.

The list honours that: **one row per LEDGER ROW**, not per deployment. A select had to fold them,
because two options reading `demo_bot · deploy_2026…` twice are two things to a reader, and folding
meant either hiding a currency or summing across them. A list shows both and says why — the id
repeats, the amounts carry their own currency, and clicking either opens the one deployment they are
both part of. The store therefore keeps `deploymentsKey` from the response rather than dropping it,
the same way the booking-period reports pass theirs down. No stored deployment books in two
currencies today (all three on this machine are USD), so this is the declared key being honoured
rather than a case being served.

**Nothing is re-aggregated client-side.** `net_pnl` is a sum over the sessions, `max_drawdown` is
their **maximum** — each session carries the running decline against the peak reached so far, so
adding the column counts one decline once per session that was still inside it. The sessions table
therefore has no totals row at all; the figures above it are the ledger's own, already reduced.

**A deployment's deepest drawdown periods fold under its max DD** (viewer#65, contract 67). The list
row serves the five of its currency, chosen on the server from its newest session that recorded
them, with `drawdown_started_at`, where their curve began. A session may begin a curve of its own, so
rank 1 can be shallower than the max DD beside it, and the control says where the curve began:
`5 drawdown periods since 2026-02-01 18:00:00Z`. A table over days needs its width: the two
stretches take most of it, and the peak and then the amount give way first. It opens the run report's table beneath the line, one fold for every
currency's header, kept as the panel's view (`drawdown-periods`). Null (nothing recorded) and an
empty list (a curve that never fell) draw no control. A session's own five stand in its run's
report: measured 2026-12-25 on five finished sessions, each session row's list equals its run's
portfolio unit. A session still running has no portfolio yet, so until it ends its five show here
only, and only as the deployment's.

**Three renderings that are decisions rather than styling**, each taken because the alternative
misreports something:

- `advisory` sits ABOVE the table. By the time a reader reaches a change mark in the third row they
  have already added up the column above it. It arrives as COUNTS (`strategy_stands`,
  `operation_stands`) and the distinct `orders_to`, and the words are built in `AdvisoryNotice` —
  wording belongs to the component, so it stays reachable for the display-string marker and can
  change without the contract changing. A null advisory is the backend's answer that there is
  nothing to report, so a non-null one is ALWAYS a warning — and where the stands held, it is the
  orders: real money and simulated orders in one history is the one case it fires on by itself.
- **`changed` on a list row says only that something moved** (contract 47), so the marks read the
  reason: *config* from `configuration_changed`, *code* from `code_summary`, which is null under two code
  stands. `changed: true` with a null advisory is a code change alone: the advisory speaks of the profile
  and nothing else, so the head of the sessions says *3 code stands · last moved 5 days ago* beside it.
  Every commit counts and a change stays in the history, so a deployment stays `changed` for good, and
  the age tells a maintained one from one moved last week. Measured 2026-10-31: none of the
  14 rows on record carries a summary yet, since a session recorded before the contract has no code stand.
- **What is running now is marked, on the list and on the session.** No deployment route states it, so both read the run list's `recording` and `parent_id`: `●` on the row of the deployment with `recording` beside it where the width allows, the verdict in the session's `Ran` until it has a close. The `●` opens that session's *Latest state frame*.
- **`code_changes` stands on the line between two sessions**, one entry per repository whose code
  differs from the session before: its word, how it moved (`change_direction`) and the message of the
  commit that made the difference, which shows at once when a commit did not matter. The two commits are
  in the card. It is apart from the marks below: a session can have one without the other.
- **A start that found the account shared stands on the same line, as a warning.**
  `exclusivity_violated_at` (contract 62) is set where a session's start found orders of another owner
  on an account declared exclusive: the session held its entries, or an operator had accepted those
  orders at an earlier start. Its figures stand, but the capital behind them is not provably the bot's
  own, so the line says *Orders of another owner at its start* in the warning role with its glyph, and
  the card gives the time it was found. Null on a start that found nothing and on an older session.
- `strategy_changed` / `operation_changed` / `orders_to_changed` render as a line BETWEEN two rows,
  the words on a dashed rule half a row high. A badge at the end of a row reads as a property of
  that session, which is the wrong reading — the flag marks a boundary.
  **A mark says WHERE and never WHAT** (their `deployments` and `config` documents). The words of a
  configuration mark carry a card with its meaning in the backend's words — what the bot decided,
  or what a session did without changing that — and say that WHICH parameters moved is not served
  yet: testingide#615 serves them as `config_changes` on the session row (setting, before, after),
  read from the rendered profile. Beside the words, *Configuration before · after* opens the
  configuration of the session above the mark and of the one carrying it, as a panel of its own,
  each COMPARED with the other (operator, 2026-10-27): the values that differ between the
  two files are listed, oldest side first, and a moved decision-logic value is marked where it
  stands. That comparison is what their `config` document instructs a consumer to do for a
  strategy mark; `config_changes` replaces it once served. An operation mark also moves with the
  defaults merged in under the file and with a start option, which neither file holds, and both
  its card and the comparison say so.
- `unfinished` is shown even when zero: the runs that never reached their close, a session running
  now among them. Each of them also stands in `sessions`, its *Ran* a dash until its close is booked
  — the two counts overlap and are never added. A bare session count is a number the reader has no
  reason to doubt.
- **A session without booked figures** (contracts 49 to 51). A deployment is listed from its first
  session's start, and until its first sealed day such a session has no account currency; a session
  that **failed before it measured anything** — refused at its start, say — has none either, and
  never will. **The list counts them on the deployment's booked rows** (contract 51):
  `sessions_without_figures`, and of those `sessions_failed`. The viewer prints them after the row as
  the backend's console does, *+2 without figures (1 failed)*, and the row's card says them in full.
  The counts describe the deployment: a second currency row repeats them, as served, and they are
  never added up. Only a deployment that has booked nothing at all is served a row with
  `currency: null`, its figures dashes and its counts after it. Until contract 51 the viewer folded
  that row into the booked one itself (operator, 2026-11-03); the rule is now the backend's, so the
  console and the viewer show the list alike.
  In the sessions, each `booking_state` tells the two apart: one `not_booked_yet` shows dashes, one
  `failed` shows *✖ failed* in the error role where its result would stand. They stand in a block of
  their own under *without booked figures* — the series the detail serves after the booked ones —
  built from the detail's sessions, since a deployment that has booked serves no list row to head
  them. Null is never a zero, and at the first seal a session not booked yet moves into its
  currency's block. Until then its booking periods are an empty list and `sessions_without_periods`
  counts it.
- What the run ids, *before · after* and the unfinished count mean is said by the
  `deployment-sessions` hint above the sessions, never on a browser tooltip (operator, 2026-10-28).

**The head says each figure once** (operator, 2026-10-20), in three lines: the chosen line names
the deployment and its bot, with the rest of its row — the bot id among it — on the same card the
list shows; the deployment's own line counts the sessions and the unfinished runs and carries the
advisory, the full sentence on hover; and one line per account currency carries the ledger's
figures and the span of the starts, the date said once where both fall on the same UTC day. The
unfinished runs and the advisory stand above the currencies because they belong to none: an
unfinished run can stand in any of them, or before it has one.

**`index` on a session row is not rendered.** It rides on the row and is NOT in the declared key
(`["run_id", "currency"]`), so presenting it as the session's number invents a counter the ledger
does not keep — and it repeats as soon as a deployment books in two currencies. The general rule:
`key` says what identifies a row, and a field outside it may be shown as data but never as the
row's identity or its number.

**A 403 is a third kind of refusal.** `deployments` is its own grant surface, so a token can be
valid and carry nothing on it. `SurfaceForbiddenError` separates that from an absence and from an
outage, and the view says which surface is missing — not the backend's own text, which lists every
grant the token holds.
