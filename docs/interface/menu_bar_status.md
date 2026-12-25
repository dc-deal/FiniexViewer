# Menu Bar Status

The frame carries the readings that apply to every panel at once: who the server takes this viewer to be, how full the shared machine is, which scenario is in focus, and — only where it is not ours — which contract the server serves. Read this document before you change `AppMenuBar`, `StatusBar`, `AccountStatus`, `MachineStatus`, `NarrowingStatement`, `ContractStatus` or the stores behind them, or to know how current each reading is.

## Two bars — the menu bar chooses, the status bar states (2026-11-10)

```
FiniexViewer  Panels ▾  Layouts ▾  ⇄ Deploys  ⌖ Only EURUSD_blocks_09 · Show all              ☰   the menu bar
…the dock…
⛁ finiex-bot ▾  👤 Viewer-Operator  ⚠ API contract 49 · viewer 53          CPU 3% · Memory 39%   the status bar
```

- **Above the dock, what the reader chooses**: the panels, the layouts and the one the run offers,
  the scenario in focus, the application menu (`AppMenuBar`). **Below it, what the window works
  against**: the server, whose access, under which contract, and how full the machine is
  (`StatusBar`) — the split of VS Code's and JetBrains' bars, chosen by the operator over one bar
  that held both and ran past a window 640 px wide.
- **Room by RANK, measured on the bar itself** (`use_ranked_bar`), never at fixed widths: a long
  server name, a long scenario name or a warning that appears count as they are. Short of room an
  entry with the lowest rank takes its short form first, its word giving way to its icon and kept
  in the page for a screen reader (`.bar-word`, `.bar-icon` in `bar.css`).

  | Bar | short first … | … last | only shortens, never goes |
  |---|---|---|---|
  | menu bar | the name (goes) · the offered layout → ⇄ · Layouts → its icon | Panels → its icon | the scenario's name; *Show all* stays whole |
  | status bar | the account → its mark · the contract → ⚠ | the machine → its glyphs | the server's name: which server this window shows is the one word that must stay |

  Short of room means the bar's content is wider than the bar, or a name marked `data-shortens`
  is cut — so a word with an icon gives way before such a name loses a letter.

## Identity — `GET /api/v1/caller`, and the two rules that bound it

**Two principals.** A token identifies a **client**; an **account** identifies a person, and a token
is bound to exactly one account. Until a login exists, presenting this viewer's token is acting as
its account. The permission verb (`read` / `write` / `execute`) is a separate axis from the surface
with **a separate token per verb**, so a write path means the dev proxy holds one credential per
verb rather than one credential with more rights. None of that changes the header the proxy sends.

`caller_store` reads the route and keeps a STATE rather than a message, so the wording stays in the
component where the display-string marker reaches it. `AccountStatus` draws each state as a mark and
a word, never a colour alone. Its hover card carries, for an identity, the account, the client, the
grants, the token's note and when the server was last checked (*Last checked*); a sentence heads the
card only where something is not fine — where everything is, the rows say it all (operator,
2026-10-14). The machine's card follows the same rule, and names its grade *Memory pressure*, since
the backend grades memory alone:

| State | What it means | Menu bar: icon · word |
|---|---|---|
| `idle` / `loading` | the first read is under way | `status-connecting` · *connecting* |
| `ready` | gating is on and the identity is real | `status-account` · the display name, quiet |
| `unenforced` | a 200 arrived and **proves nothing** — the server verifies no token, so every identity field is null even for a caller that sent a valid one | `status-warning` · *no sign-in*, warning role |
| `unauthenticated` | 401: the credential was refused | `status-warning` · *token refused*, warning role |
| `failed` | no answer reached the viewer — a different problem with a different fix, and no statement about what runs behind the server | `status-error` · *no connection*, error role |

Only the FIRST read shows as `loading`. Every return to the tab reads again, and a re-read keeps
the last answer on show until the new one arrives — otherwise the menu bar would flicker through
`connecting` each time.

**`grants` is INFORMATION, never a capability list.** Settled with the backend on 2026-09-25: the
list is displayed, every surface stays reachable, and a refusal is the 403 — which names the surface
and what the token holds. A client that hid a view because the list lacked an entry would be a
second, weaker copy of a model it does not own, and it would fail in the silent direction: an absent
view looks like one that never existed. If the rights model ever needs a client to reason from it,
that arrives as its own announced contract change.

**The answer is never cached, because a restart is invisible from here.** An account or a grant
takes effect on the backend only across a restart of its process, and no response carries a boot id
or a start time — confirmed by the backend rather than assumed, and the build version does not move
either. So `App.vue` re-reads on `visibilitychange`, and the hover card states the identity *as of*
the instant it was read. That approximation is only safe because of the rule above: the answer decides
nothing, so a stale one costs a line of text.

**The account's picture stands in the menu bar's corner** (contract 74; the operator, 2026-12-20).
`/caller` names it as `profile_picture`, a `picture_id`, and the open `/pictures/file` route serves
it as a PNG with an ETag, so a plain `<img src>` draws it and the browser keeps it. `AccountPicture`
cuts it to a circle of 24 px — the files are not pre-cut — and carries the same card as the name in
the status bar (`account_card.ts`, one builder for both). It has no rank and nothing to choose: it is
drawn only where a picture is named and arrives, and an account without one, a server answering
without an account, or one not yet restarted on contract 74 shows nothing there. The status bar keeps
the name either way. A picture is the menu bar's one entry that states rather than chooses.

## How full the machine is — `GET /api/v1/machine-resources`

Contract 31, behind the `machine` grant since contract 35 — without it the route answers 403 and the
reading is marked as stopped. The machine is the one the server, the backtests and the live sessions share, and memory
that runs out is the moment a process is ended by the operating system — nothing refuses politely
before that. `MachineStatus` draws it at the right end of the status bar:

```
CPU  15% · Memory  17%                         ok: the two shares, nothing else
⚠ warn · CPU  63% · Memory  84%                the backend's grade, where it is not ok
CPU  15% · Memory  17% · ⚠ as of 14:37:22      the readings have stopped arriving
⌗  15% · ▤  17%                                short of room: a glyph for each word
```

**Short of room the two words give way to their glyphs** (`status-cpu`, `status-memory`), the
status bar's last rank; until 2026-11-10 this happened below 700 px, at a fixed width. The words
stay in the page, out of sight, for a screen reader; the card says both in full.

- **The two shares stand there always; the grade speaks only where it is not `ok`**, as a mark and
  the backend's own word, and a grade this version does not know shows as itself. `pressure_level`
  is graded by the backend on memory alone — a busy processor is the machine doing its work.
  Nothing is computed here: the thresholds (`warn_at_pct`, `critical_at_pct`) and the reasons travel
  in the answer and are shown as they come, on the hover card beside the limit, where it was read
  (`limit_source`, `count_source`) and the window the processors' share covers.
- **Each share sits in a slot three digits wide** — spaces, kept by `white-space: pre` — so a figure
  going from 9 to 100 moves nothing beside it, and the account keeps its place.
- **`machine_store` asks every 5 s while the page is in view and nothing while it is hidden**; back
  in view it reads at once. A slow answer is not asked for twice, and one unanswered after 4 s is
  given up. **The last reading is held through a failure**, and once three polls have brought
  nothing new it is shown with its time (`as of …`, warning role). The backend asks for exactly
  that, so a reading that stopped arriving is visibly old rather than silently current.
- **The polling starts at the app root**, like the caller, so the store holds one reading for
  whoever shows it: the status bar now, a System panel later (viewer#31, S6).
- **The card also says what runs on the machine** (viewer#49), in one line under *Running*:
  `5 · sweep my_sweep · test_suite test suite · +3 more` — the server's own row left out, it is the
  one answering; every other counted, and the two that hold the most memory and run on their own
  named in their own words, because the card hangs under the machine's memory and what fills it is
  the question. One running inside another is part of it and holds its memory there: named, a
  sweep's backtest hid a test suite that held gigabytes. `only this server` where nothing else
  runs. `/activities` is asked only while the card is open (`update:open`), on the
  same beat. The line beneath it, *Every activity — Panels ▸ Activities*, names the panel that lists
  them all ([Activities Panel](../panels/activities_panel.md)).
- **The figures are no control.** A click that opened the Activities panel was tried on 2026-10-19
  and taken back: as a button the status wore the link colour and a frame on hover, too loud for the
  frame's quiet figures. The card names the panel instead.
- The processors' `used_pct` and `window_s` are both null on the first reading after a restart of
  the server: the bar shows `—`, and the card says there is no window yet.

**The narrowing is said once, in the menu bar** (`NarrowingStatement`, viewer#42). It stood in the
quick bar of the run bundle and of each section panel, so a bundle split into three groups said it
three times, and a narrow group lost its tabs to it. It names the scenario in focus, the whole line
in its title where the bar is too narrow to show it, and says where the run lacks that name. The
line is a grid whose text track is `minmax(0, max-content)`, so its least width is its mark and its
button alone (`e2e/narrow_panels.spec.ts`, at 760 px). Its name is marked `data-shortens`: before it
loses a letter the bar's words with an icon give way. The *Panels* trigger never wraps: it shared the
shortfall once and put its ▾ on a second line.

**Where no scenario is in focus, it says the run's window of time** (viewer#64): `▣ Window Feb 2026
· 22 of 94 · Show all`, the same grid, and *Show all* returns to the whole run. A run of many
scenarios opens on a window, so this line is what says the lists hold a part of the run. The focus
is the narrower of the two and is said instead, one statement at a time.

## Which contract the server serves — `X-Api-Contract`, on every answer

The viewer mirrors ONE contract, `EXPECTED_CONTRACT` in `src/api/expected_contract.ts`, and the
server stamps the one it serves on every response, a refusal included. Two installations can
differ: a server left on a release while the viewer moves on, or a backend restarted under a newer
contract while a tab stays open. A field that moved between the two then reads wrong or not at all,
and no panel can show it. So `ContractStatus` says it, in the status bar after the account:

```
⚠ API contract 43 · viewer 42        hover: Server contract 43 · This viewer contract 42
```

- **Where the two agree, nothing is drawn**, and nothing before the first answer either — the
  account beside it already says when the server does not answer.
- **No request of its own.** The client reads the header off every answer (`onContractStamp` in
  `api_client`), so a restart under another contract shows on the next request rather than on a
  reload; `server_contract_store` holds the latest stamp, and `ContractStatus` compares it beside
  the number it shows — a store kept its verdict across a hot reload and once read *43 · viewer
  43*.
- **The card holds the two numbers and nothing else** (operator, 2026-11-10): a hover card is
  information, never a help text. It once said in a sentence which side had to move and pointed at
  the server's contract log, a document the reader of this frontend cannot open. Which side is
  older reads off the numbers.

