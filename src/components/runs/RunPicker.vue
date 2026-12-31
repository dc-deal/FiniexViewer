<script setup lang="ts">
import { computed, onUnmounted, ref, watch, watchPostEffect } from 'vue'
import { storeToRefs } from 'pinia'
import { useRunsStore } from '@/stores/runs_store'
import { recordingOf } from '@/components/runs/recording_mark'
import AppButton from '@/components/base/AppButton.vue'
import FacetBar from '@/components/base/FacetBar.vue'
import AppSpinner from '@/components/base/AppSpinner.vue'
import RecordList from '@/components/base/RecordList.vue'
import { applyFacets, sortRows } from '@/components/base/facet_filter'
import AppIcon from '@/components/base/AppIcon.vue'
import { useFacetState } from '@/composables/use_facet_state'
import { useOpenInContext } from '@/composables/use_open_in_context'
import type { FacetDefinition, SortDefinition } from '@/types/facet_types'
import type { ListColumn, ListGroup } from '@/types/list_types'
import type { Figure, FigureCard } from '@/types/figure_types'
import { amount, bytes, marketSpan, shortHash, sortInstant, startedAt, utcInstant } from '@/components/runs/report_format'
import type { RunInfo, RunResult } from '@/types/api/report_types'
import type { IconName } from '@/types/icon_types'
import { plural, t } from '@/translate'

/**
 * Which run to look at — a facet bar over a flat list, not a cascade of dropdowns.
 *
 * The cascade it replaces asked for a group, then a set, then a run. Measured over the real index
 * on 2026-09-27: 40 runs sit in 29 different (group, set) pairs, the largest set holds six runs and
 * exactly one set holds more than five. So the third dropdown was choosing between one and six
 * things, while the SECOND held 29 — and the question a reader actually arrives with, "the run I
 * did on Thursday", is navigation by time, which a name cascade cannot answer at all.
 *
 * The same `FacetBar` the scenario roster uses, pointed at a different row type. It is generic and
 * holds no state, so this costs the facet definitions and nothing else.
 */
const runsStore = useRunsStore()
const { runs, selectedRun, selectedRunId, loadingRuns } = storeToRefs(runsStore)

// the narrowing is stored with the arrangement (`bars['runs']`), so a reload keeps it
/**
 * A run whose purpose nobody stated. **THEIR word since 2026-10-09**, decided on their side after
 * we asked: *"`unstated` → `unknown`. It is the word our documents already use for exactly this."*
 * It was ours until then, and the asking is what replaced it.
 *
 * The value exists at all because the field is simply null on such a run, and a facet that offered
 * those rows no value would DROP them the moment it is used.
 */
const UNKNOWN = 'unknown'

/**
 * A run with no parent, in their words: `parent_id` *"is null when the run stands alone"* (their
 * run-kinds document). A parent id without a kind is a run indexed before the field existed, and it
 * reads `unknown` rather than standing alone.
 */
const STANDS_ALONE = 'stands alone'

/**
 * What the list opens with: everything except the fixtures.
 *
 * Measured 2026-10-09 over 85 runs — 58 are `fixture`, runs whose numbers are built rather than
 * earned, and they are not the operator's work. The remaining 27 are 19 `regular`, 2
 * `certificate` and 6 that state nothing.
 *
 * **Not "only `regular`", and testingide warned about exactly that:** *"a list of only `regular`
 * would also hide the real-money `certificate` runs and every run whose purpose is unknown."* The
 * two certificates are the most expensive runs in the archive.
 *
 * The three values are named rather than derived, so a FOURTH purpose would be hidden here
 * silently. `api_contract.test.ts` asserts the served vocabulary against this list for that
 * reason: a new word turns the suite red instead of quietly shortening the list.
 *
 * **And only the runs that stand alone** (operator, 2026-10-20): a sweep's combinations are held by
 * the Sweeps panel and a deployment's sessions by the Deployments panel, each a click from there to
 * its run. Left out, never removed — measured that day, 7 of 82 such runs are in no list of their
 * own (sessions that never closed, a combination with no report), and `Parent` brings them back.
 */
const SHOWN_BY_DEFAULT = { purpose: ['regular', 'certificate', UNKNOWN], parent: [STANDS_ALONE, UNKNOWN] }

const { selection, search, sort } = useFacetState('runs', 'newest', { defaultSelection: SHOWN_BY_DEFAULT })

/** A value the row does not state is not offered — an empty option reads as a category. */
function stated(value: string | null): string[] {
  return value ? [value] : []
}

const facets: FacetDefinition<RunInfo>[] = [
  /**
   * **THEIR word, not ours.** `run-header` prescribes the label `Pipeline` for this value and
   * `run-kinds` carries a section called *"`group` is the pipeline, never the nesting"*. Ours was
   * `Run type`, which sat beside a `Purpose` facet meaning what the run is FOR — nobody can tell
   * "type" from "purpose" by the words alone. Renamed 2026-10-10; the facet's id stays `group`,
   * so a stored narrowing is unaffected.
   */
  { id: 'group', label: 'Pipeline', valuesOf: row => stated(row.group) },
  // no `Set` facet: the list GROUPS by set, so the facet would offer the same partition twice —
  // and on a sweep it offered 13 values matching one run each, which is a second search line.
  // The search still reads the set name, so hunting one by hand is a word rather than a menu.
  // the one facet built rather than read: it is the presence of a field, which has two names
  { id: 'artifacts', label: 'Report files', valuesOf: row => [row.has_reports ? 'reports' : 'logs only'] },
  { id: 'reporting', label: 'Reporting', valuesOf: row => stated(row.reporting) },
  /**
   * The family a run belongs to. **`Parent`, by their decision of 2026-10-09**, not `Origin`:
   * they asked where we used that word, we counted, and the count settled it on their side —
   * *"the word `origin` keeps exactly one meaning, who started a run"*. This renders `parent_kind`
   * and they call the relation the run's parent, so this takes their word.
   *
   * We had been about to put the run header's `origin` block on the same screen, which would have
   * meant two unrelated `Origin` in one window. Nobody noticed until the counting.
   */
  // every row has a value here, so the default can keep the runs that stand alone
  { id: 'parent', label: 'Parent', valuesOf: row => [row.parent_kind ?? (row.parent_id ? UNKNOWN : STANDS_ALONE)] },
  { id: 'version', label: 'App version', valuesOf: row => stated(row.app_version) },
  /**
   * What a run is FOR (contract 24), and the one facet that starts with a value picked. It never
   * says whether money moved — `orders_to` does — so `certificate` is kept in view by default:
   * those are the real-money field studies.
   */
  { id: 'purpose', label: 'Purpose', valuesOf: row => [row.run_purpose ?? UNKNOWN] },
  /**
   * Did money move? **`orders_to` answers it and nothing else does** — their sentence: *"`venue`
   * on `orders_to` is the only value that means money moved, and it is worth branching on
   * explicitly rather than deriving it from anything else."* So this reads one served field and
   * infers nothing: not from `group`, not from `ticks_from`, not from `run_purpose`.
   *
   * `real money` is THEIR phrase, used throughout their prose for exactly this. A bare *live* is
   * forbidden vocabulary on both sides, and *live trading* means this and only this.
   *
   * A run that states no `orders_to` gets NO value rather than `simulated`: reading an absence as
   * "no money moved" is the one mistake here that could matter. Measured 2026-10-09 over 85 runs,
   * none is absent — 83 `simulated`, and the two field studies.
   */
  {
    id: 'money',
    label: 'Money',
    valuesOf: row => {
      if (!row.orders_to) return []
      return [row.orders_to === 'venue' ? 'real money' : 'simulated']
    },
  },
  /**
   * ONE axis where there were two, and it answers the question a reader actually arrives with:
   * *what ran clean, what ran but was flagged, what failed.*
   *
   * It replaces an `Outcome` facet over `run_outcome` and a `Trouble` facet over the two counts.
   * The second could not do its job: `Trouble` offered `error` and `warning`, and **`error_count`
   * is 0 on all 46 stored runs** — including the nine graded `failed`, one of which reports FOUR
   * errors. The counts measure different things: `warnings-errors.errors[]` holds scenarios that
   * failed VALIDATION and therefore never ran, while `error_count` counts runtime errors, so a
   * validation failure logs none. A facet offering a value it can never produce is worse than
   * no facet, because it is believed.
   *
   * And the `error` value was redundant besides: **a run with errors is a run the backend graded
   * `failed`**, so `run_outcome` already is the error filter.
   *
   * Three values, and each is a mechanical reading rather than a judgement:
   *   - not `success` → the backend's OWN grade, by its own word, so `finished_with_errors` appears
   *     as itself rather than folded into `failed` — the label is the backend's word
   *   - `success` with a warning counted → `with warnings`
   *   - `success` with none → `no warnings`
   *
   * **`no warnings` and `with warnings` are THEIR words, decided 2026-10-09 after we asked.** Ours
   * were `clean` and `flagged`, and each collided with a word they already use for something else:
   * `clean` is a `reconcile_state` (`order-events`, `venue-account`), `flagged` is a staleness
   * threshold elapsing (`feed-stability`). Neither meets our sense on a screen today, and both
   * would the moment either panel exists. Their replacement takes the word from the served field
   * itself: *"the word is the served field's own: `warning_count`, the findings a validator
   * decided — not the log's warnings, which are `log_warning_count`."*
   *
   * Calling the first `success` was never an option: it would put a count of 21 under a chip whose
   * column says `success` on 37 rows. Contract 15 — a run the ledger holds nothing for states no
   * outcome, and an absence is not a category, so it is offered as nothing to pick.
   *
   * Contract 38 gave a session without its grade a verdict of its own: `recording`, so a reader can
   * pick the sessions still running, and those whose recording stopped without an end.
   */
  {
    id: 'outcome',
    label: 'Outcome',
    valuesOf: row => {
      if (!row.run_outcome) return row.recording ? [recordingOf(row.recording).word] : []
      if (row.run_outcome !== 'success') return [row.run_outcome]
      return [row.warning_count ? 'with warnings' : 'no warnings']
    },
  },
]

/**
 * What a run earned, ONE ENTRY PER ACCOUNT CURRENCY — never folded into a single figure.
 *
 * `results` has three states and they are three different statements: `null` is the ledger holding
 * nothing for this run (still going, died before its close, or `reporting: none` — read it beside
 * `reporting`), `[]` is a run that closed without figures, a list is what it earned. Measured over
 * the 41 runs here: 38 lists, 2 null, 1 empty, so all three reach the screen.
 *
 * A run with two currencies shows two figures. Adding them would be the derivation this repo does
 * not do — and it would be wrong as arithmetic besides, since the two are different money.
 */
function earned(run: RunInfo): RunResult[] {
  return run.results ?? []
}

/**
 * The column headings, in the order of the list's tracks. Held here rather than written out in the
 * template because `P&L` in markup is an invalid character reference — `&L` is not an entity, and
 * the template stops compiling on it. The last track carries the origin and logs-only marks and
 * has no heading: they are marks, not a measured column.
 *
 * **What a narrow list keeps**, and it is the question this list exists to answer: WHICH run
 * (`Started`, `Set`), whether it worked (`Outcome`), and what it earned (`Net P&L`). Everything
 * else is given up in order, and every one of them is in the row's card whatever the width.
 *
 * `Run` goes FIRST although it is the row's declared key, and that is the one choice here worth
 * stating: it renders as the timestamp part of the id, which is the same instant `Started` already
 * shows in words. Two spellings of one fact are not two facts.
 *
 * Every rung of the ladder gives something up — 10 columns, then 8, 7, 5 and 4. A rank the list
 * does not use makes a breakpoint that changes nothing, which reads as a broken one: the first
 * version of this declared no rank 4 at all and so held all ten columns down to 48rem, then dropped
 * six at once.
 *
 * The FIFTH rung earns its place by measurement rather than by symmetry. At 71 rem — the ordinary
 * width of a maximised window here, not a narrow one — the ten columns left `Set` with 112 px for
 * 157 px of text, so the one cell a reader recognises read `aggressive_t…` while the run id beside
 * it showed the same instant `Started` already spells out. Those two go at 80 rem and `Set` gets
 * their width.
 */
const columns: ListColumn[] = [
  // Sized from the cells rather than from a rem number, now that the stamp is 13 characters
  // instead of 22. `auto` needs the cell to stay on one line, which `.run-when` declares — the
  // 13rem it replaces was chosen because the old stamp wrapped at 11.
  // the button that folds a family's earlier runs, in a column of its own reserved on every row, so
  // the glyphs stand one under another and the name keeps its cell (operator, 2026-11-13). `▸ 15` is
  // four characters, a fifth for three digits, and the button adds its padding and its border; a
  // wider button widens the track rather than running into the date
  { label: '', width: 'minmax(calc(5ch + 2 * var(--space-sm) + 2px), auto)', rank: 1, name: 'fold' },
  { label: t('Started'), word: 'start_time', width: 'auto', rank: 1 },
  // what the run belongs to, under the backend's label for `parent_kind`, the facet's too: a
  // deployment or a sweep, nothing for a run of a set or one standing alone — one place on every
  // row, where a mark at the row's end stood on some rows only (operator, 2026-11-13)
  { label: t('Parent'), word: 'parent', width: 'auto', rank: 2 },
  { label: t('Pipeline'), word: 'run_type', width: '7rem', rank: 5 },
  // a floor as well as the slack: the set NAMES the run, and with a bare `1fr` the columns added
  // since squeezed it to `EU…` — the one cell on the row a reader actually recognises
  { label: t('Name'), word: 'run_name', width: 'minmax(7rem, 1fr)', rank: 1 },
  // the id and `Started` encode the SAME instant, so the id is the one that goes: the stamp is
  // what a reader scans by, and the whole id stays in the cell's title and in the card
  { label: t('Run'), word: 'run_id', width: 'auto', rank: 5 },
  // How much MARKET the run read — what the scenario roster puts first for the same reason: it is
  // the figure that says how big a run was, and nothing else on the row carries it.
  { label: t('Market time'), word: 'tick_timespan_seconds', width: 'auto', figure: true, rank: 4 },
  // the narrowest list keeps the name, then what the run earned, then whether it worked (operator,
  // 2026-11-13: "name -> p&l -> success"): the outcome gives way first, and stays in the row's card
  { label: t('Outcome'), word: 'run_outcome', width: 'auto', rank: 2 },
  { label: t('Net P&L'), word: 'net_pnl', width: 'auto', figure: true, rank: 1 },
  { label: t('Trades'), word: 'total_trades', width: 'auto', figure: true, rank: 3 },
  // Gives way at 48 rem rather than 34: measured 2026-10-13, once the docked panels gave the list
  // the full width, it sat between the two rungs at 580 px and overflowed by 19 px. The count is in
  // the row's card as well, silent at zero, and `Outcome` already says whether the run had trouble.
  { label: t('Err · warn'), width: 'auto', figure: true, rank: 3 },
  { label: '', width: 'auto', rank: 2 },
]

/**
 * The run id, shortened to the part a reader recognises: the timestamp. The eight hex characters
 * after it separate two runs of the same second and nothing else, and they were costing the set
 * name nine characters in every row since the columns began sharing one grid.
 */
function shortId(runId: string): string {
  const at = runId.lastIndexOf('_')
  return at > 0 ? `${runId.slice(0, at)}…` : runId
}

/** The polarity of a figure, the same role it carries in every other panel. */
function signOf(value: number): string {
  if (value === 0) return ''
  return value > 0 ? 'positive' : 'negative'
}

/** A run that never recorded its span sorts last under "longest" rather than first. */
function span(run: RunInfo): number {
  return run.tick_timespan_seconds ?? -1
}

const sorts: SortDefinition<RunInfo>[] = [
  { id: 'newest', label: 'newest', compare: (a, b) => sortInstant(b.start_time) - sortInstant(a.start_time) },
  { id: 'oldest', label: 'oldest', compare: (a, b) => sortInstant(a.start_time) - sortInstant(b.start_time) },
  {
    id: 'span',
    label: 'market time',
    compare: (a, b) => span(b) - span(a) || sortInstant(b.start_time) - sortInstant(a.start_time),
  },
  {
    id: 'name',
    label: 'name',
    // within one set the newest first, or a set of six runs is six rows in arbitrary order
    compare: (a, b) =>
      a.name.localeCompare(b.name) || sortInstant(b.start_time) - sortInstant(a.start_time),
  },
]

const shown = computed(() => sortRows(
  applyFacets({
    rows: runs.value,
    definitions: facets,
    selection: selection.value,
    search: search.value,
    searchOf: row => `${row.run_id} ${row.name}`,
  }),
  sorts,
  sort.value
))

/**
 * What binds several runs into ONE line — and it is not what my own sketch assumed.
 *
 * `parent_id` where the backend states one, the set name otherwise. Measured 2026-10-09 over the
 * 85 stored runs, and the measurement is what decided it:
 *
 * ```
 * by set name alone             48 lines   10 groups   biggest 18
 * parent where there is one     42 lines   14 groups   biggest  9
 * ```
 *
 * **The set name alone does not fold a sweep, which was the whole complaint.** A sweep child
 * carries its own set name — `..._c000` through `..._c008` — so the 13 sweep runs stayed 13
 * separate lines, exactly the eight-identical-rows the operator saw on screen. What binds them is
 * the sweep, and the backend states it: `parent_id`, with `parent_kind` saying what kind of parent
 * it is. By set name, meanwhile, the 18 `demo_btcusd_bot` runs fold under ONE heading although
 * they are six separate deployment sessions — measured, 6 distinct `parent_id`.
 *
 * Nothing is computed from the id: it is the key AND the heading. A sweep's own name is served on
 * another route, and merging two responses into a third thing is not ours — viewer#32 is where a
 * sweep gets a name of its own.
 */
function familyOf(run: RunInfo): string {
  return run.parent_id ?? run.name
}

/** How many runs each family holds, which is all a heading needs in order to decide to exist. */
const familySizes = computed(() => {
  const sizes = new Map<string, number>()
  for (const run of shown.value) {
    const key = familyOf(run)
    sizes.set(key, (sizes.get(key) ?? 0) + 1)
  }
  return sizes
})

/**
 * A family of ONE states nothing. Its run is already a row, and a heading over it would cost a
 * line, a glyph and a click to disclose what is on screen — 28 of the 42 lines are of that kind.
 */
function showsFamilyHead(key: string): boolean {
  return (familySizes.value.get(key) ?? 0) > 1
}

/**
 * Which families are open. They start CLOSED, because the fold is the point: a list that opens
 * with every family expanded has folded nothing and is the 85 rows it was.
 *
 * Session state rather than stored: it is not what the reader is looking at (that is the run, kept
 * in the link) and not an arrangement they made of the workspace.
 */
const opened = ref(new Set<string>())

function openFamily(key: string): void {
  if (!opened.value.has(key)) opened.value = new Set([...opened.value, key])
}

function isFamilyOpen(key: string): boolean {
  return opened.value.has(key)
}

/** A run's start as a number, a run with none last. */
function startOf(run: RunInfo): number {
  const at = run.start_time ? Date.parse(run.start_time) : Number.NaN
  return Number.isNaN(at) ? -Infinity : at
}

/**
 * Each family's newest run, by its start — whatever the list is sorted by: what a reader of a set or
 * a deployment looks at first (operator, 2026-11-13: "meist interessiert mich nur der neueste run").
 * A sweep has none: its runs are combinations started together, and no one of them stands for it.
 */
const familyHeads = computed(() => {
  const heads = new Map<string, RunInfo>()
  for (const run of shown.value) {
    if (run.parent_kind === 'sweep') continue
    const key = familyOf(run)
    const held = heads.get(key)
    if (!held || startOf(run) > startOf(held)) heads.set(key, run)
  }
  return heads
})

/** The row a family's heading is: its newest run, where the family draws a heading and is no sweep. */
function familyHead(group: ListGroup<RunInfo>): RunInfo | null {
  return showsFamilyHead(group.key) ? familyHeads.value.get(group.key) ?? null : null
}

/**
 * The rows as the list draws them: a family with a head stands where its newest run stands in the
 * sort, that run first and the earlier ones after it — the list keeps families in the order their
 * first row appears, so the head has to come first. Every other row keeps its place.
 */
const listed = computed(() => {
  const heads = familyHeads.value
  const headOf = (key: string) => (showsFamilyHead(key) ? heads.get(key) : undefined)
  const earlier = new Map<string, RunInfo[]>()
  for (const run of shown.value) {
    const key = familyOf(run)
    const head = headOf(key)
    if (!head || head === run) continue
    const held = earlier.get(key)
    if (held) held.push(run)
    else earlier.set(key, [run])
  }
  const rows: RunInfo[] = []
  for (const run of shown.value) {
    const head = headOf(familyOf(run))
    if (!head) rows.push(run)
    else if (run === head) rows.push(run, ...(earlier.get(familyOf(run)) ?? []))
  }
  return rows
})

/** The newest start of a family without a head — a sweep's, said on its heading. */
function newestOf(group: ListGroup<RunInfo>): RunInfo | null {
  return group.rows.reduce<RunInfo | null>((newest, run) => !newest || startOf(run) > startOf(newest) ? run : newest, null)
}

/**
 * The chosen run stays reachable: its family opens WITH the choice, wherever the choice was made,
 * and again when *Show in list* asks for its row. Opened once rather than held open — a family
 * heading that could not close was a button that did nothing.
 */
watch(() => selectedRun.value?.run_id, () => {
  // by the run, not its family: a choice moving to an earlier run of the same family opens it. The
  // newest run is the family's line and on show already: its earlier runs stay folded
  const run = selectedRun.value
  if (run && familyHeads.value.get(familyOf(run)) !== run) openFamily(familyOf(run))
}, { immediate: true })
watch(() => runsStore.chosenRowAsked, () => {
  const run = selectedRun.value
  if (run && familyHeads.value.get(familyOf(run)) !== run) openFamily(familyOf(run))
})

/**
 * The chosen run is not among the rows the filter or the search leaves — said where the list is,
 * with the way to see it, instead of a row that is simply not there to scroll to.
 */
const chosenHidden = computed(() => selectedRun.value !== null && runs.value.length > 0
  && !shown.value.some(row => row.run_id === selectedRun.value!.run_id))

function showEveryRun(): void {
  selection.value = {}
  search.value = ''
}

const { openSweep, openDeployment, canOpen } = useOpenInContext()

/**
 * Where `Parent` alone leaves the chosen run out, its own list holds it — a sweep's combination the
 * Sweeps panel, a deployment's session the Deployments panel — and the notice leads there rather
 * than to every run: the list it would fill is the one the default keeps short.
 */
const heldElsewhere = computed(() => {
  const run = selectedRun.value
  const parents = selection.value['parent'] ?? []
  if (!run?.parent_id || !canOpen || !parents.length || parents.includes(run.parent_kind ?? '')) return null
  const parent = run.parent_id
  if (run.parent_kind === 'sweep') return { button: t('Show in Sweeps'), open: () => openSweep(parent) }
  if (run.parent_kind === 'deployment') return { button: t('Show in Deployments'), open: () => openDeployment(parent) }
  return null
})

const listRef = ref<{ $el: HTMLElement } | null>(null)

/**
 * Whether the chosen run's row stands inside the list's own view: the run bundle offers *Show in
 * list* only where it does not. Measured by the browser — an IntersectionObserver rooted at the
 * list — and aimed anew whenever the rows may have moved: another run, another filter, a family
 * opened, the index arriving. A panel behind another tab keeps its rows laid out, so whether the
 * list is on show at all is the dock's to say, not this.
 */
watchPostEffect(onCleanup => {
  void [selectedRunId.value, shown.value, loadingRuns.value, opened.value]
  const list = listRef.value?.$el
  // no row drawn for the chosen run: it is not in view. Where there is one, the observer's first
  // answer says so — written false first, the bundle's button showed for a frame on every re-aim
  const row = list?.querySelector && typeof IntersectionObserver !== 'undefined'
    ? list.querySelector('.record-row.picked:not(.record-unseen)')
    : null
  if (!list || !row) {
    runsStore.chosenRowInView = false
    return
  }
  // the heading stays at the top of the list, so a row under it is not in view
  const head = list.querySelector('.record-head')?.getBoundingClientRect().height ?? 0
  const observer = new IntersectionObserver(
    entries => { runsStore.chosenRowInView = entries.some(entry => entry.isIntersecting) },
    { root: list, rootMargin: `-${Math.round(head)}px 0px 0px 0px`, threshold: 0.6 },
  )
  observer.observe(row)
  onCleanup(() => observer.disconnect())
})
onUnmounted(() => { runsStore.chosenRowInView = false })

function toggleFamily(key: string): void {
  const next = new Set(opened.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  opened.value = next
}

/**
 * What the row has no width for — and on this list that is most of the index row.
 *
 * `RunInfo` carries twenty-one fields and ten of them reach a column. The rest are what a reader
 * asks about ONE run: where its ticks came from, which configuration produced it, how much it
 * weighs on disk, which sections it wrote. A card is where a question about one row belongs, and
 * the operator's standing rule is that every table offers the extended information of the API line
 * it already has.
 *
 * Nothing is derived and nothing is fetched: every line below names a field of the index row that
 * is on screen anyway. Measured over the 46 stored runs on 2026-09-30, which is why several lines
 * are conditional — `reporting` reads `expected` on all 46 and `app_version` `1.4.0` on all 46,
 * while `ticks_from` is stated on 18 and `data_windows` on 18.
 */
/**
 * The grade's glyph — a FORM for each, since its colour cannot carry it: a dark yellow and a dark red
 * are inseparable under red-green colour blindness in the light theme. The grade is the backend's
 * word; one it adds later reads as the cross.
 */
const OUTCOME_ICON: Record<string, IconName> = {
  success: 'status-success',
  finished_with_errors: 'status-warning',
  failed: 'status-error',
  crashed: 'status-error',
}

/** How many of a run's units succeeded, as its row counts them (contract 56) — none where it does not. */
function unitsOf(run: RunInfo): string | null {
  return run.succeeded_count !== null && run.total_units !== null ? `${run.succeeded_count}/${run.total_units}` : null
}

function card(run: RunInfo): FigureCard {
  const details: Figure[] = []
  // the grade's word, which the cell gives up for the count where the row counts its units
  if (run.run_outcome) details.push({ label: t('Run outcome'), value: run.run_outcome })
  if (run.total_units !== null && run.succeeded_count !== null) {
    const parts = [`${run.succeeded_count} ${t('of')} ${run.total_units} ${t('succeeded')}`]
    // the failed ones only where there are any: none failed is what the count above already says
    if (run.failed_count) parts.push(`${run.failed_count} ${t('failed')}`)
    details.push({ label: t('Units'), value: parts.join(' · ') })
  }
  // UTC beside the column's local rendering: the stamp in the column is in the reader's own zone,
  // and the canonical clock is the one the run itself was written in. Absent for a stamp that is
  // not a date — the same hole the column shows as "no date", never an empty pair.
  const started = utcInstant(run.start_time)
  if (started) details.push({ label: t('Started (UTC)'), value: started })
  // WHERE THE TICKS CAME FROM and WHERE THE ORDERS WENT — the two facts that separate the four
  // kinds of run. Null on a run recorded before contract 12, so stated or absent, never guessed.
  if (run.ticks_from) details.push({ label: t('Ticks from'), value: run.ticks_from })
  if (run.orders_to) details.push({ label: t('Orders to'), value: run.orders_to })
  if (run.parent_id) {
    details.push({ label: run.parent_kind ?? t('Parent'), value: run.parent_id })
  }
  // WHO STARTED IT (contract 26). Every label here is THEIR word, taken from `run-header`, which
  // says to use them as written: *"do not coin another — the label is how a reader finds the term
  // in these documents."* Each appears only where the run states it, which is the card's own rule.
  // The whole block — with the code identity beside it — is served on its own route and belongs in
  // a Run Header panel; these four ride on the index row and so cost nothing here.
  if (run.origin_channel) details.push({ label: t('Started via'), value: run.origin_channel })
  if (run.origin_client) details.push({ label: t('Client'), value: run.origin_client })
  if (run.origin_principal) details.push({ label: t('Started for'), value: run.origin_principal })
  if (run.origin_host) details.push({ label: t('Host'), value: run.origin_host })
  details.push(
    // a FILE NAME, which is what the backend's own entry says it is — and the configuration ITSELF
    // is a different field served on another route. `Configuration file` beside `Configuration id` below says
    // which of the two this is; `Configuration` claimed the document rather than its name.
    { label: t('Configuration file'), value: run.config_snapshot },
    { label: t('Configuration id'), value: shortHash(run.config_id), title: run.config_id },
    { label: t('App version'), value: `${run.app_version} · ${run.git_commit}` },
    { label: t('Reporting'), value: run.reporting },
    { label: t('Size on disk'), value: bytes(run.size_bytes) },
  )
  // The sections the run WROTE. It says which panels can exist at all, and it varies by pipeline
  // rather than by a count that could be assumed — 16, 19 or 20 over the stored runs, and 0 on the
  // two that are logs only, where the row's own mark already says so.
  if (run.artifacts.length) {
    details.push({
      label: t('Report files'),
      value: plural(run.artifacts.length, t('section'), t('sections')),
      title: run.artifacts.join(', '),
    })
  }
  // the windows a run DECLARED, which is not the market time it went on to read — that figure is
  // its own column. Null is a run that never recorded the field, so an absence stays an absence.
  if (run.data_windows?.length) {
    details.push({
      label: t('Data windows'),
      value: plural(run.data_windows.length, t('window'), t('windows')),
      title: run.data_windows.map(window => window.unit_name).join(', '),
    })
  }
  // Tier 2, the one trouble count the row deliberately leaves off: WARNING records from the log
  // pot, ignorable by design. It reaches 547 on one stored run, so it is worth a line where it is
  // not zero — and a zero says nothing, so it gets none.
  if (run.log_warning_count) {
    details.push({
      label: t('Log warning count'),
      value: String(run.log_warning_count),
      title: t('Tier 2 — WARNING records in the log, ignorable by design. See the scenario logs.'),
    })
  }
  return { title: run.run_id, details }
}

/**
 * A pick chooses the run and says so, so the panel holding this list can bring the run report to
 * the front. The list itself stays as it is: it is a panel of its own since 2026-10-14, the run
 * report another, so nothing has to fold away to make room for the sections.
 */
const emit = defineEmits<{ chosen: [runId: string] }>()

function choose(runId: string): void {
  void runsStore.selectRun(runId)
  emit('chosen', runId)
}
</script>

<template>
  <div class="run-picker">
    <div v-if="loadingRuns" class="picker-state">
      <AppSpinner />
    </div>

    <template v-else>
      <FacetBar
        v-model:selection="selection"
        v-model:search="search"
        v-model:sort="sort"
        :rows="runs"
        :facets="facets"
        :sorts="sorts"
        :search-of="row => `${row.run_id} ${row.name}`"
        :search-placeholder="t('Search runs by id or set')"
      />

      <p v-if="!runs.length" class="picker-hint">
        {{ t('The backend reports no runs — its run index is empty') }}
      </p>
      <p v-else-if="!shown.length" class="picker-hint">{{ t('No run matches') }}</p>

      <RecordList
        v-else
        ref="listRef"
        class="run-list"
        tabindex="-1"
        :rows="listed"
        :columns="columns"
        :row-key="run => run.run_id"
        :is-picked="run => run.run_id === selectedRunId"
        :row-card="card"
        :group-by="familyOf"
        :is-open="isFamilyOpen"
        :shows-group-head="showsFamilyHead"
        :head-of="familyHead"
        fold-column="fold"
        measure-closed
        @toggle="toggleFamily"
        @pick="run => choose(run.run_id)"
      >
        <!--
          The family, on a line of its own, and it says the three things a closed line has to: WHAT
          it is, HOW MANY runs are inside, and WHEN the one at the top of it ran.

          The stamp is the top row's own `Started`, which is why the group stands where it does:
          the list keeps families in the order their first row appears, so the sort the reader
          chose orders the families too. Not a span and not a range — two edges straddle a stretch,
          and the runs between them are one click away.
        -->
        <template #group="{ group, marker }">
          <!-- a family without a head row — a sweep — in the same cells as a row, its newest start
               first, so the columns read alike down the list (operator, 2026-11-13); the disclosure
               glyph and how many rows it opens in the first column, where a head row's button
               stands, so a sweep's `▸ 9` and a set's `▸ 4` read down one edge. Each cell's rank is
               read from its column, so the heading gives way with the rows and no number is kept
               twice; the row's cells below stay the place that pairs a column with its field -->
          <span :data-rank="columns[0]!.rank" class="family-meta">
            <span v-if="marker" class="record-marker" aria-hidden="true"><AppIcon :name="marker" /></span>
            {{ group.rows.length }}
          </span>
          <span :data-rank="columns[1]!.rank" class="run-when">{{ startedAt(newestOf(group)?.start_time ?? '') || t('no date') }}</span>
          <span :data-rank="columns[2]!.rank" class="run-parent">{{ group.rows[0]?.parent_kind ?? '' }}</span>
          <span :data-rank="columns[3]!.rank" class="run-group" />
          <span :data-rank="columns[4]!.rank" class="family-name" :title="group.key">{{ group.key }}</span>
          <span v-for="(column, at) in columns.slice(5)" :key="at" :data-rank="column.rank" />
        </template>
        <!-- the button that folds a family's earlier runs, beside its newest one: the glyph and how
             many it opens, no word — `▸ 4 earlier` left a narrow list `t…` of the set's name
             (operator, on screen 2026-11-13); the hint says what it opens -->
        <template #fold="{ marker, count }"><AppIcon v-if="marker" :name="marker" /> {{ count }}</template>
        <!-- A logs-only run is chosen like any other: the view says what it is, and the store asks
             for nothing. A row that cannot be clicked is the look of a broken control. -->
        <!-- the rank on every cell is the one its own column declares: the list owns the tracks and
             this template owns the cells, so a track given up under a cell that stayed would shift
             every later cell into the wrong column -->
        <template #default="{ row: run, head }">
          <!-- the fold column: a head row's button stands over it -->
          <span :data-rank="1" />
          <span :data-rank="1" class="run-when">
            {{ startedAt(run.start_time) || t('no date') }}
          </span>
          <span :data-rank="2" class="run-parent">{{ run.parent_kind ?? '' }}</span>
          <span :data-rank="5" class="run-group">{{ run.group }}</span>
          <!-- at a family's head the family's name — a deployment's id, a set's name — in the one
               cell, so every column keeps exactly one cell -->
          <span :data-rank="1" class="run-name" :title="head?.key ?? run.name">{{ head?.key ?? run.name }}</span>
          <!-- the stamp identifies it to a reader, the eight hex characters do not — and the whole
               id is one hover away. Same treatment the configuration id already gets. -->
          <span :data-rank="5" class="run-id" :title="run.run_id">{{ shortId(run.run_id) }}</span>
          <!-- What the run DID, from the index row itself — no request per run (contract 15). -->
          <span :data-rank="4" class="run-span">{{ marketSpan(run.tick_timespan_seconds) }}</span>
          <span
            :data-rank="2"
            class="run-outcome"
            :class="run.run_outcome ?? (run.recording ? `recording-${run.recording}` : '')"
            :title="!run.run_outcome && run.recording ? recordingOf(run.recording).title : undefined"
          >
            <!-- the grade's glyph, then how many units of how many succeeded where the row counts them
                 (contract 56; operator, 2026-11-13: "wieviel von wieviel green sind 3/3"), else the
                 grade's word. The word stands in the row's card either way -->
            <template v-if="run.run_outcome">
              <AppIcon :name="OUTCOME_ICON[run.run_outcome] ?? 'status-error'" /> {{ unitsOf(run) ?? run.run_outcome }}
            </template>
            <!-- no grade yet: a session recording its state frames says how that stands -->
            <template v-else-if="run.recording">
              <AppIcon v-if="recordingOf(run.recording).icon" :name="recordingOf(run.recording).icon!" /> {{ recordingOf(run.recording).word }}
            </template>
          </span>
          <!-- one line per account currency, and the two cells iterate the same list, so the
               amount and its trade count stay on one line together -->
          <span :data-rank="1" class="run-pnl">
            <span
              v-for="result in earned(run)"
              :key="result.currency"
              :class="signOf(result.net_pnl)"
            >{{ amount(result.net_pnl, result.currency) }}</span>
          </span>
          <span :data-rank="3" class="run-trades">
            <span v-for="result in earned(run)" :key="result.currency">
              {{ plural(result.total_trades, t('trade'), t('trades')) }}
            </span>
          </span>
          <!-- one slot, present or not: a mark on some rows and not others moved the column -->
          <span :data-rank="3" class="run-counts">
            <span v-if="run.error_count" class="run-mark error"><AppIcon name="status-error" /> {{ run.error_count }}</span>
            <span v-if="run.warning_count" class="run-mark warned"><AppIcon name="status-warning" /> {{ run.warning_count }}</span>
          </span>
          <!-- one cell, however many marks: two spans of their own would push the id column to a
               different place on every row, which is what made the list look ragged -->
          <span :data-rank="2" class="run-marks">
            <!-- `artifacts` read with `reporting`, as their runs document asks: without the pair a
                 run that never got to its report and one never meant to write any look alike -->
            <span
              v-if="!run.has_reports"
              class="run-mark logs"
              :title="run.reporting === 'expected' ? t('Still running, or it died before its report phase') : undefined"
            >{{ run.reporting === 'expected' ? t('no report') : t('logs only') }}</span>
          </span>
        </template>
      </RecordList>
      <!-- BELOW the rows: above them, its coming and going on a pick moved every row under the
           pointer by a line. Here the list's last row gives way instead, and nothing moves -->
      <p v-if="chosenHidden" class="picker-hint chosen-hidden">
        <template v-if="heldElsewhere">
          {{ t('The chosen run belongs to') }} {{ selectedRun?.parent_kind }} {{ selectedRun?.parent_id }}
          <AppButton variant="quiet" @click="heldElsewhere.open">{{ heldElsewhere.button }}</AppButton>
        </template>
        <template v-else>
          {{ t('The chosen run is not in this list — the filter or the search hides it') }}
          <AppButton variant="quiet" @click="showEveryRun">{{ t('Show every run') }}</AppButton>
        </template>
      </p>
    </template>
  </div>
</template>

<style scoped>
.run-picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  /* the whole view below its padding, so the list can take what the hint and the bar leave */
  flex: 1;
  min-height: 0;
}

.picker-state {
  display: flex;
  justify-content: center;
  padding: var(--space-sm);
}

.picker-hint {
  margin: 0;
  color: var(--color-text-secondary);
  font-family: monospace;
  font-size: var(--font-size-sm);
}

/* The list is the whole panel: the run report is a panel of its own since 2026-10-14, so nothing
   below the list needs a share of the view. It takes the REST of the view, whatever the hint line
   and the facet bar above it take, and scrolls inside itself rather than growing past the view —
   the view hides its own overflow, so a list taller than the view would put its last rows out of
   reach. Its cap was the view minus a fixed 11.5rem until 2026-10-16, and with the hint dismissed
   that reserve stood empty below the last row: 144 px, measured. The floor keeps a third of a short
   view, where the rest alone would leave less than one row; measured against the VIEW (`cqh`, the
   runs view is a size container), not the browser window. Everything else about its shape — the
   tracks, the sticky headings, the row's four states — belongs to `base/RecordList.vue`. */
/* where *Show in list* leaves the keyboard: the list, with the row it led to centred in it */
.run-list:focus-visible {
  outline: 1px solid var(--color-accent);
  outline-offset: -1px;
}

.run-list {
  flex: 1 1 0;
  min-height: 33cqh;
  overflow-y: auto;
  /* The gutter is reserved whether or not a bar is in it. Opening a family can push the list past
     its cap, and the bar then appears and takes 15 px of width from the `1fr` column — measured
     2026-10-10, the `Set` column jumped sideways on a click that had nothing to do with it. */
  scrollbar-gutter: stable;
}

/* ONE cell over every track. The other lists split their heading in two so a count can sit at the
   right edge; here the count belongs beside the name — it says how many runs the line stands for,
   which is part of what the line IS rather than a measured column. */
.family-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text-primary);
}

/* starts where the text of a head row's fold button starts: past its border and its padding */
.family-meta {
  padding-left: calc(var(--space-sm) + 1px);
  white-space: nowrap;
  color: var(--color-text-secondary);
}

/* the chosen row is marked by a rule AND by colour, never by colour alone */
:deep(.record-row.picked) .run-name {
  color: var(--color-annotation);
}

/* one line, which is what lets the track be `auto`: an auto track is the widest cell in it, and a
   cell that may wrap has no single width to be measured by */
.run-when {
  white-space: nowrap;
  color: var(--color-text-primary);
}

.run-group {
  color: var(--color-text-secondary);
}

.run-name {
  color: var(--color-accent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.run-parent {
  white-space: nowrap;
  color: var(--color-text-secondary);
}

.run-id,
.run-mark {
  color: var(--color-text-secondary);
}

/* the marks sit together in one track, so an absent mark never moves the id */
.run-marks {
  display: flex;
  gap: var(--space-xs);
  justify-content: flex-end;
}

/* The badge fits INSIDE the text line rather than standing on it. Measured 2026-09-30: at the
   default line height its box was 20 px in a row of 16 px cells, so a row carrying one stood 29 px
   against 27 — and changing the sort or the filter visibly changed the rhythm of the list. A
   reader then sees the list move rather than the data change. */
.run-mark {
  padding: 0 var(--space-xs);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  line-height: 1;
}

/* What the run DID. The same roles the scenario roster uses for the same facts, so a reader who
   learns them in one list does not relearn them in the other — and every status glyph travels with
   its word, because a dark yellow and a dark red are inseparable under red-green colour blindness
   in the light theme. */
.run-outcome {
  white-space: nowrap;
}

.run-pnl,
/* read down the column against its neighbours, like every other figure here */
.run-span {
  text-align: right;
  white-space: nowrap;
  color: var(--color-text-secondary);
}

/* a column of figures is read downwards, so it is right-aligned and its digits line up; several
   account currencies stack within the cell rather than widening it. The stacking was declared for
   the trade counts only, so two currencies read `3.74 EUR-22.95 USD` — one figure minus another */
.run-pnl {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  /* a zero has no polarity and therefore no sign colour — but it is still a figure the backend
     stated, so it reads in plain ink rather than inheriting nothing. After the shared rule above,
     which set the secondary ink for both and won over this one while it stood before it */
  color: var(--color-text-primary);
}

.run-trades {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  white-space: nowrap;
}

.run-outcome.success { color: var(--color-positive); }
.run-outcome.failed,
.run-outcome.crashed { color: var(--color-error); }
.run-outcome.finished_with_errors { color: var(--color-warning); }
.run-outcome.recording-current { color: var(--color-positive); }
.run-outcome.recording-stopped { color: var(--color-warning); }
.run-outcome.recording-ended { color: var(--color-text-secondary); }

/* two currencies are two figures, never one */
.run-trades {
  color: var(--color-text-secondary);
}

.run-pnl .positive { color: var(--color-positive); }
.run-pnl .negative { color: var(--color-negative); }

/* reserved whether or not a mark is in it, so the trade count lines up down the list */
.run-counts {
  display: flex;
  gap: var(--space-xs);
  justify-content: flex-end;
  min-width: 4.5rem;
}

.run-mark.error {
  border-color: var(--color-error);
  color: var(--color-error);
}

.run-mark.warned {
  border-color: var(--color-warning);
  color: var(--color-warning);
}

.run-mark.logs {
  border-style: dashed;
  border-color: var(--color-annotation);
  color: var(--color-annotation);
}
</style>
