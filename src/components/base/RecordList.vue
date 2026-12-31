<script setup lang="ts" generic="T">
import { computed } from 'vue'
import AppButton from '@/components/base/AppButton.vue'
import HoverCard from '@/components/base/HoverCard.vue'
import WordTip from '@/components/base/WordTip.vue'
import { useWordCards } from '@/composables/use_word_cards'
import type { FigureCard } from '@/types/figure_types'
import type { ListBand, ListColumn, ListGroup } from '@/types/list_types'
import type { IconName } from '@/types/icon_types'

/**
 * A list read as a TABLE and clicked as a list: aligned columns, sticky headings, one button per
 * row, optional groups above the rows and optional child records beneath them.
 *
 * Extracted from the run picker after it was measured rather than invented. Two things had to be
 * true at once and neither is obvious:
 *
 * **The columns must line up across rows, and a grid on the row cannot do it.** Each row is its own
 * `<button>` — deliberately, because a row that cannot be focused or pressed is the look of a
 * broken control — and a grid declared on the button sizes ITS OWN tracks. Forty-one rows were
 * forty-one independent grids: measured 2026-09-29, the figures drifted 99 px across fourteen rows
 * and the eye had to re-find every column on every line. `subgrid` reconciles them: this list owns
 * the tracks, the `<li>` disappears with `display: contents` so the button becomes a direct item of
 * it, and the button adopts the tracks instead of inventing them.
 *
 * **The headings stick.** A scrolled list whose headings have gone is a list of unlabelled numbers.
 *
 * A GROUP and a CHILD are different things and are kept apart on purpose. A group is a partition of
 * the same row kind — no columns of its own, only a heading over rows that already fit. A child is
 * a record of ANOTHER kind that a row owns, with its own columns: a trade's fills. Serving both
 * from one mechanism is what makes a list component collapse under itself.
 *
 * The CELLS are the caller's, in the column order, through the slots. The component holds no state,
 * sorts nothing, filters nothing and folds nothing — `FacetBar` above it filters and sorts, and the
 * caller owns which groups are open.
 */
const props = defineProps<{
  rows: T[]
  columns: ListColumn[]
  /** What makes a row unique — the list's declared key, never guessed. */
  rowKey: (row: T) => string
  /**
   * One class the CALLER puts on a row, for a distinction only it can see. The list owns the row's
   * own states — picked, grouped, inert — and never writes this one.
   *
   * It exists for a BOUNDARY inside a group: the Orders panel marks the row that starts a new
   * position, so a scenario's records read as the positions they belong to rather than as one flat
   * run of lines. A lead line (`hasLead`) would say it in words and take a row to do it; a rule
   * belongs on the row it precedes.
   */
  rowClass?: (row: T) => string | undefined
  /** The row currently chosen, if the caller has such a notion. */
  isPicked?: (row: T) => boolean
  /**
   * A row may carry a SECOND line spanning every track — a failure sentence, a detail. Prose does
   * not fit a column, and squeezing it into one would make every column as wide as the longest
   * sentence in the list.
   */
  hasDetail?: (row: T) => boolean
  /**
   * A line spanning every track BEFORE a row, where `hasDetail` draws one after it.
   *
   * It exists because some statements are about the GAP between two rows rather than about either
   * of them: a deployment's configuration changed, so everything above ran with one thing and
   * everything below with another. A badge on the row beneath would claim that row was the change.
   * It is not a control — nothing to click, nothing to mark — for the same reason.
   */
  hasLead?: (row: T) => boolean
  /**
   * Partitions the rows. Absent, the list is flat and behaves exactly as before. Groups appear in
   * the order their first row does, so the caller's sort decides their order too — a group order of
   * its own would silently override the sort the reader chose.
   */
  groupBy?: (row: T) => string
  /** Whether a group is open. The caller holds that state; the component only reports the click. */
  isOpen?: (key: string) => boolean
  /**
   * Whether to draw this row's child records NOW. The caller holds the open/closed state, the same
   * way it holds a group's — so a row whose children are collapsed simply answers false.
   */
  showsChildren?: (row: T) => boolean
  /**
   * The figures that do not fit a column, shown beside the row on hover and on focus. `null` for a
   * row with nothing more to say.
   *
   * It is the LIST that wraps the row, not the caller, and that is forced rather than chosen: the
   * card's trigger must be a single element, and the single element is the row button — which this
   * component owns, deliberately, because that is where the four states and the focus ring live.
   * The caller supplies the cells, so it has eight siblings and no one element to offer.
   *
   * A READ-ONLY row carries one too: then the row is no control but can be focused, so its card is
   * not the pointer's alone — the booking periods' rows, whose card holds what their narrow
   * columns gave up.
   */
  rowCard?: (row: T) => FigureCard | null
  /**
   * The card beside a group HEADING, wrapped by the list for the same reason as `rowCard`. Only a
   * heading that is a button carries one: a plain heading cannot be focused, so its card would exist
   * for a pointer alone.
   */
  groupCard?: (group: ListGroup<T>) => FigureCard | null
  /**
   * No headings. For a list NESTED under a row — a trade's fills — where a heading row would
   * repeat itself over every two lines and label what the cells already label inline.
   */
  hideHead?: boolean
  /**
   * Bands over the headings, so a wide list reads as a few things rather than as one row of
   * fourteen equal words. Absent, there is no band row at all.
   */
  bands?: ListBand[]
  /**
   * The rows are read-only: no button, no hover, no pointer. A row that looks like a control and
   * does nothing is the same defect as a control that looks disabled and works.
   */
  inert?: boolean
  /**
   * Which rows are controls, where only SOME of them are. Without it every row is one (or none,
   * under `inert`), which is what every list needed until the orders list: there a row that starts
   * a position opens that position's steps, and the rows carrying it on have nothing to open.
   *
   * The whole row rather than a glyph inside it, because that is what a reader tries first —
   * reported 2026-10-08 after a disclosure triangle went unnoticed. `inert` still wins: it says no
   * row is a control, and this says which of them are.
   */
  canPick?: (row: T) => boolean
  /**
   * A GROUP's child records, spanning every track beneath its rows — where `showsChildren` does
   * the same for one row.
   *
   * It exists because some children belong to the group and not to any one of its rows. The orders
   * list groups by POSITION and the stream's steps are the position's, not one record's: hanging
   * them off a record would pick one arbitrarily, and where a position's records are not adjacent
   * (6 of 41 measured on the field study) it drew the same steps twice.
   *
   * Given, it also makes the heading a control: its `aria-expanded` then says whether the children
   * are open rather than whether the rows are.
   */
  showsGroupChildren?: (key: string) => boolean
  /**
   * An OUTER grouping above `groupBy`, where a list has two levels.
   *
   * The orders list is the case and it is not a luxury: its rows belong to a scenario AND to a
   * position, and each level needs its own heading. The scenario's is the served pending funnel,
   * which is a statement about the SCENARIO and reads as a lie on anything smaller; the position's
   * names the position and carries the stream's steps, which belong to no single record of it.
   * Expressed with one level, one of the two has to give up its heading — measured as three bad
   * options on 2026-10-09, the best of them at 45 %.
   *
   * Absent, the list behaves exactly as it did: one outer section with no heading at all.
   */
  outerBy?: (row: T) => string
  isOuterOpen?: (key: string) => boolean
  /**
   * Which groups state themselves. A group this answers false for draws NO heading: its rows
   * stand in the list where the group would have, and nothing can collapse them.
   *
   * The run list is the case. Grouping it folds 85 lines into 42, but 28 of those groups hold a
   * single run, and a heading over one row is a disclosure that discloses what is already on
   * screen — plus a second line, a second glyph and a second click for nothing. Where there is
   * nothing to choose there is nothing to open.
   *
   * Absent, every group states itself, which is what the orders list wants: a position's heading
   * carries its identity and its stream, so it earns a line even with one record under it.
   */
  showsGroupHead?: (key: string) => boolean
  /**
   * Measure the rows of CLOSED groups too, so opening one moves no column. An `auto` track is sized
   * from the cells in the grid, and a closed group's rows are not in it: where one held the widest
   * value of a column, the column grew the moment the group opened and every heading beside it
   * moved — measured 2026-10-15 on the run list, 4.75 px once the index held thirteen runs more.
   * Settled the way established grids settle it: the widths are taken over EVERY row, shown or not.
   * Opt-in, because a long list then draws, unseen, rows it does not show.
   */
  measureClosed?: boolean
  /**
   * The row a group's heading IS, where it has one: the newest run of a family, say. It is chosen
   * by a click like any row, and the group's other rows fold beneath it behind a button of their
   * own (operator, 2026-11-13: "meist interessiert mich nur der neueste run"). Where it answers null
   * the group keeps a heading of its own.
   */
  headOf?: (group: ListGroup<T>) => T | null
  /** The named column (`ListColumn.name`) the button that folds a head's earlier rows stands in. */
  foldColumn?: string
}>()

const emit = defineEmits<{
  pick: [T]
  toggle: [string]
  toggleOuter: [string]
}>()

defineSlots<{
  /**
   * The row's cells, in column order — exactly `columns.length` of them. `marker` is the
   * disclosure glyph where the row opens children, and '' where it does not. `head` is the group a
   * row stands at the head of (`headOf`), where it does: its fold button stands over its cells.
   */
  default: (props: { row: T, marker: IconName | '', head?: ListGroup<T> }) => unknown
  /** The words on the button that folds a head's earlier rows: `▸ 4 earlier`. */
  fold?: (props: { group: ListGroup<T>, marker: IconName | '', count: number }) => unknown
  /** The spanning second line, drawn only where `hasDetail` says so. */
  detail?: (props: { row: T }) => unknown
  /** The spanning line BEFORE a row, drawn only where `hasLead` says so. */
  lead?: (props: { row: T }) => unknown
  /** The group heading's cells, in column order. Drawn only where `groupBy` is given. */
  group?: (props: { group: ListGroup<T>, marker: IconName | '' }) => unknown
  /** A row's child records, spanning every track. Drawn only where `showsChildren` says so. */
  children?: (props: { row: T }) => unknown
  /** A GROUP's child records. Drawn only where `showsGroupChildren` says so. */
  groupChildren?: (props: { group: ListGroup<T> }) => unknown
  /** The OUTER heading's cells. Drawn only where `outerBy` is given. */
  outer?: (props: { group: ListGroup<T>, marker: IconName | '' }) => unknown
}>()

/**
 * How many rungs the ladder has. Five, and the fifth is the reason: the ladder ran 34 / 48 / 62 rem,
 * which left the TOP tier unbounded — so a fourteen-column list drew all fourteen at 69 rem in
 * tracks of 22 px and overflowed by 18 px. The CSS below carries the same five and they must agree.
 */
const TIERS = 5

/** A column's track, its name on both edges where it has one. */
function track(column: ListColumn): string {
  return column.name ? `[${column.name}-start] ${column.width} [${column.name}-end]` : column.width
}

const tracks = computed(() => props.columns.map(track).join(' '))

/**
 * The highest rank any column declares. 1 means nothing was ranked, and then the container queries
 * below have nothing to switch — the list keeps every column at every width, exactly as before.
 */
const deepestRank = computed(
  () => Math.max(1, ...props.columns.map(column => column.rank ?? 1))
)

/**
 * One track string per tier, so the GRID changes and not only the cells.
 *
 * Hiding a cell with `display: none` leaves its track standing and its share of the width with it,
 * which would spread the survivors and fix nothing. The component therefore publishes four track
 * strings as custom properties and a container query picks one — the browser measures, and no
 * caller writes a query of its own.
 */
const tierTracks = computed<Record<string, string>>(() => {
  const styles: Record<string, string> = {}
  for (let tier = 1; tier <= TIERS; tier += 1) {
    styles[`--list-tracks-${tier}`] = props.columns
      .filter(column => (column.rank ?? 1) <= tier)
      .map(track)
      .join(' ')
  }
  return styles
})

/**
 * A band's arithmetic is checked rather than trusted: the spans must cover the columns exactly.
 * Off by one, a band sits over the wrong column and nothing on screen says so — which is how the
 * table this replaced ended up nine columns wide in an eight-column layout.
 */
/**
 * How far down the headings stick when a band row sits above them: one monospace line plus the
 * padding that row carries. Declared here rather than guessed in CSS, because both come from the
 * same two tokens.
 */
const bandHeight = 'calc(var(--font-size-sm) * 1.4 + var(--space-xs))'

/** A band with the span it keeps at each tier, since a rank changes how many columns it covers. */
interface DrawnBand {
  label: string
  /**
   * `--s1` … `--s5`, the surviving column count per tier, and `--d1` … `--d5`, whether the band is
   * drawn there at all. The container query picks which.
   */
  tiers: Record<string, string>
}

const bandSpans = computed<DrawnBand[] | null>(() => {
  const bands = props.bands
  if (!bands?.length) return null
  const covered = bands.reduce((sum, band) => sum + band.span, 0)
  if (covered !== props.columns.length) {
    console.error(
      `RecordList: bands span ${covered} of ${props.columns.length} columns — drawing none`
    )
    return null
  }

  /*
   * A band's span has to SHRINK with the ranks, and this is the half that was missing.
   *
   * The declared span counts the columns at the widest tier. Under ranks the grid has fewer tracks
   * than that, so a fixed span reaches past the end of it: measured 2026-09-30 on the booking
   * periods at a 28rem panel, four bands demanded fourteen tracks of a four-track grid, the
   * browser grew implicit columns to fit them, and every band then stood over the wrong columns.
   * The check above could not see it — it compares against `columns.length`, which is the count at
   * the WIDEST tier and says nothing about the others.
   *
   * Each band therefore carries all four of its spans, and the container queries choose one for
   * every band at once. That is what makes it expressible in static CSS: the stem does not know
   * how many bands a caller declares, but it does know which tier is in force.
   */
  let first = 0
  const drawn: DrawnBand[] = bands.map(band => {
    const own = props.columns.slice(first, first + band.span)
    first += band.span
    const tiers: Record<string, string> = {}
    for (let tier = 1; tier <= TIERS; tier += 1) {
      const kept = own.filter(column => (column.rank ?? 1) <= tier).length
      tiers[`--s${tier}`] = String(kept)
      // a band whose columns are all given up at a tier is given up with them: `span 0` is not a
      // span, and a band left standing would sit over somebody else's column. Until 2026-11-26 one
      // such band withdrew every band of the list, which held a period's net P&L out of the
      // narrowest tier of the booking periods
      tiers[`--d${tier}`] = kept ? 'block' : 'none'
    }
    return { label: band.label, tiers }
  })
  return drawn
})

const cards = useWordCards()

/**
 * A heading wider than its column is clipped, and the browser's own title is how it is still read in
 * full — except where a help card names it: two cards over one word would cover each other.
 */
function headTitle(column: ListColumn): string | undefined {
  return column.hint || (column.word && cards.explain(column.word)) ? undefined : column.label
}

/** Does this list partition at all? The indent is reserved only where it can be earned. */
const grouping = computed(() => props.groupBy !== undefined)

/**
 * The fold buttons stand in the FIRST column, a column of their own: the step that sets a row under
 * its heading then moves to the second cell, since an indent of that column moves nothing visible.
 */
const foldFirst = computed(() => props.foldColumn !== undefined && props.columns[0]?.name === props.foldColumn)

/**
 * Does this row sit UNDER A HEADING? That is what the indent step means, and it is not the same
 * as "the list is grouped": `showsGroupHead` lets a group state nothing, and its rows then stand
 * at the heading level rather than one step in.
 *
 * Got wrong on 2026-10-09 and reported on screen the next morning — *"die unterebenen sind nicht
 * eingerückt"*. Every row carried the class, so the whole run list was indented by one step and
 * the ladder had no rung at all.
 */
function isUnderHead(row: T): boolean {
  const by = props.groupBy
  return by !== undefined && hasHead(by(row))
}


/**
 * Is THIS row a control? `inert` answers for the whole list, `canPick` per row, and a list that
 * gives neither has rows that are all controls — which is what every list did before the orders
 * list needed some of its rows read-only and the rest not.
 */
function isControl(row: T): boolean {
  if (props.inert) return false
  return props.canPick?.(row) ?? true
}

/** Declared once so the three branches of the row — inert, carded and bare — cannot drift apart. */
function rowAttrs(row: T): Record<string, unknown> {
  const picked = props.isPicked?.(row)
  // the read-only LOOK follows the row's own answer, not the list's: a row that cannot be picked
  // must not offer a pointer or a hover, whether the whole list is inert or only that row is
  const quiet = !isControl(row)
  return {
    class: ['record-row', props.rowClass?.(row), { picked, grouped: isUnderHead(row), inert: quiet }],
    ...(picked === undefined || quiet ? {} : { 'aria-pressed': picked }),
    // a row that OPENS something says so, the way the group heading already does. Automatic
    // rather than per caller: the Trade History opened its fills with no announcement at all.
    ...(props.showsChildren && !quiet ? { 'aria-expanded': props.showsChildren(row) } : {}),
  }
}

/**
 * The disclosure glyph for a row, or '' where the row opens nothing.
 *
 * The LIST owns it, for rows and for both kinds of heading, and that is the point. Two panels
 * wrote the glyph by hand with a `.group-marker` rule each, a third opened its fills with no glyph
 * at all, and the operator could not find the disclosure on screen (2026-10-08). The half-measure
 * then cost its own defect: the list drew a heading's glyph as well, so a position heading carried
 * TWO triangles — measured 2026-10-09, and invisible in a test that read the first of them.
 * A reader learns one shape once.
 */
/** The row a group's heading is, where the caller names one and the group draws a heading. */
function headRow(section: ListGroup<T>): T | null {
  if (!props.headOf || !hasHead(section.key)) return null
  return props.headOf(section)
}

/** A group's rows beneath its head row — every row but that one. */
function rowsUnder(section: ListGroup<T>): T[] {
  const head = headRow(section)
  return head ? section.rows.filter(row => row !== head) : section.rows
}

/** A head row's attributes: those of any row, standing on its own rather than under a heading. */
function headAttrs(row: T): Record<string, unknown> {
  const attrs = rowAttrs(row)
  const classes = attrs['class'] as unknown[]
  return { ...attrs, class: [...classes.slice(0, 2), { ...(classes[2] as object), grouped: false }] }
}

function markerFor(row: T): IconName | '' {
  if (!props.showsChildren || !isControl(row)) return ''
  return glyph(props.showsChildren(row))
}

/** The one shape, in one place. '' where nothing opens, so a caller can draw it unconditionally. */
function glyph(open: boolean): IconName {
  return open ? 'status-expanded' : 'status-collapsed'
}

/**
 * One shape for both modes: without `groupBy` the whole list is a single open section that draws no
 * heading. That keeps the row, its detail and its children written once rather than in two branches
 * that drift apart.
 */
/** First-appearance buckets, which is what keeps a list in the order its rows arrived. */
function bucket(rows: T[], by: (row: T) => string): Map<string, T[]> {
  const buckets = new Map<string, T[]>()
  for (const row of rows) {
    const held = buckets.get(by(row))
    if (held) held.push(row)
    else buckets.set(by(row), [row])
  }
  return buckets
}

/** Does this group state itself? Every group does unless the caller says otherwise. */
function hasHead(key: string): boolean {
  return props.showsGroupHead?.(key) ?? true
}

/**
 * Is a heading's disclosure open? Its CHILDREN where it has them, its ROWS otherwise. One answer
 * for the glyph and for `aria-expanded`, so what a reader sees and what a screen reader hears
 * cannot disagree.
 */
function groupShown(section: ListGroup<T>): boolean {
  return props.showsGroupChildren ? props.showsGroupChildren(section.key) : section.open
}

function sectionsOf(rows: T[]): ListGroup<T>[] {
  const by = props.groupBy
  if (!by) return [{ key: '', rows, open: true }]
  return [...bucket(rows, by)].map(([key, held]) => ({
    key,
    rows: held,
    // a group with no heading has nothing to open it, so it is never closed — the alternative is
    // rows that cannot be reached and a list that is quietly short
    open: hasHead(key) ? (props.isOpen?.(key) ?? true) : true,
  }))
}

/**
 * ONE shape for one level and for two: without `outerBy` the whole list is a single outer section
 * that draws no heading, exactly as `groupBy`'s own absence already works. That keeps the row, its
 * detail and its children written once rather than in branches that drift apart.
 */
/** The rows no open group draws, for a list that measures them anyway (`measureClosed`). */
const unseenRows = computed<T[]>(() => {
  if (!props.measureClosed) return []
  return layout.value.flatMap(outer =>
    outer.groups.flatMap(section => (outer.open && section.open ? [] : rowsUnder(section))))
})

const layout = computed<(ListGroup<T> & { groups: ListGroup<T>[] })[]>(() => {
  const by = props.outerBy
  if (!by) {
    return [{ key: '', rows: props.rows, open: true, groups: sectionsOf(props.rows) }]
  }
  return [...bucket(props.rows, by)].map(([key, held]) => ({
    key,
    rows: held,
    open: props.isOuterOpen?.(key) ?? true,
    groups: sectionsOf(held),
  }))
})
</script>

<template>
  <div class="record-shell">
  <ul
    class="record-list"
    :class="{ ranked: deepestRank > 1, grouping, 'fold-first': foldFirst }"
    :style="{
      '--list-tracks': tracks,
      '--list-head-top': bandSpans ? bandHeight : '0px',
      ...tierTracks,
    }"
  >
    <!--
      `aria-hidden`, deliberately: this is a `<ul>` of buttons rather than a table, so a heading
      here cannot be ASSOCIATED with a cell the way `<th>` is. A screen reader reads each row's
      button as one sentence that already names its own figures, and a loose row of words above it
      would only add noise. Sighted scanning is what these are for.
    -->
    <!-- the columns grouped by the question they answer, above the headings that name them -->
    <li v-if="bandSpans && !hideHead" class="record-bands" aria-hidden="true">
      <!-- all four spans on the element, and the container query below picks the one in force -->
      <span
        v-for="(band, index) in bandSpans"
        :key="`${band.label}-${index}`"
        :style="band.tiers"
      >{{ band.label }}</span>
    </li>

    <li v-if="!hideHead" class="record-head" aria-hidden="true">
      <WordTip
        v-for="(column, index) in columns"
        :key="`${column.label}-${index}`"
        :word="column.word"
        :label="column.label"
        :note="column.hint"
      >
        <span
          :class="{ 'head-figure': column.figure }"
          :data-rank="column.rank ?? 1"
          :title="headTitle(column)"
        ><span class="word-name">{{ column.label }}</span></span>
      </WordTip>
    </li>

    <template v-for="outer in layout" :key="outer.key">
      <!--
        The OUTER heading, where a list has two levels. Same two branches as the inner one: a
        button where the caller tracks its open state, a plain heading otherwise.
      -->
      <li v-if="outerBy">
        <button
          v-if="isOuterOpen"
          type="button"
          class="record-group outer"
          :aria-expanded="outer.open"
          @click="emit('toggleOuter', outer.key)"
        >
          <slot name="outer" :group="outer" :marker="glyph(outer.open)" />
        </button>
        <div v-else class="record-group outer quiet">
          <slot name="outer" :group="outer" marker="" />
        </div>
      </li>

    <template v-for="section in (outer.open ? outer.groups : [])" :key="section.key">
      <!--
        A BUTTON only where the caller tracks the open state, a plain heading otherwise. Without
        `isOpen` a click emits `toggle` into nothing, and the heading still wore the pointer, the
        hover and the press — a control that looks like one and does nothing, which is the defect
        class this project has paid for most. Found on screen 2026-10-09: *"warum kann man das
        klicken?"* about an order heading in the step list.
      -->
      <!--
        A head ROW where the caller names one (`headOf`): the group's newest row, chosen by a click
        like any row, and beside it — a sibling, never inside it, since a button cannot hold one — the
        button that folds the others, placed in its named column over the row's own cells.
      -->
      <li v-if="headRow(section)">
        <div class="record-headed">
          <HoverCard
            v-if="isControl(headRow(section)!) && rowCard?.(headRow(section)!)"
            :title="rowCard(headRow(section)!)!.title"
            :details="rowCard(headRow(section)!)!.details"
            side="top"
          >
            <button type="button" v-bind="headAttrs(headRow(section)!)" @click="emit('pick', headRow(section)!)">
              <slot :row="headRow(section)!" marker="" :head="section" />
            </button>
          </HoverCard>
          <button v-else type="button" v-bind="headAttrs(headRow(section)!)" @click="emit('pick', headRow(section)!)">
            <slot :row="headRow(section)!" marker="" :head="section" />
          </button>
          <AppButton
            variant="quiet"
            size="compact"
            class="record-fold"
            :style="{ gridColumn: foldColumn }"
            :aria-expanded="section.open"
            data-action="fold"
            @click="emit('toggle', section.key)"
          >
            <slot name="fold" :group="section" :marker="glyph(section.open)" :count="section.rows.length - 1" />
          </AppButton>
        </div>
      </li>
      <li v-else-if="groupBy && hasHead(section.key)">
        <!-- the button twice, as on a row: a card must WRAP its trigger -->
        <HoverCard
          v-if="(isOpen || showsGroupChildren) && groupCard?.(section)"
          :title="groupCard(section)!.title"
          :details="groupCard(section)!.details"
          side="top"
        >
          <button
            type="button"
            class="record-group"
            :aria-expanded="groupShown(section)"
            @click="emit('toggle', section.key)"
          >
            <slot name="group" :group="section" :marker="glyph(groupShown(section))" />
          </button>
        </HoverCard>
        <button
          v-else-if="isOpen || showsGroupChildren"
          type="button"
          class="record-group"
          :aria-expanded="groupShown(section)"
          @click="emit('toggle', section.key)"
        >
          <slot name="group" :group="section" :marker="glyph(groupShown(section))" />
        </button>
        <div v-else class="record-group quiet">
          <slot name="group" :group="section" marker="" />
        </div>
      </li>

      <li v-for="row in (section.open ? rowsUnder(section) : [])" :key="rowKey(row)">
        <!-- what changed BETWEEN this row and the one above it — a statement about the gap, so it
             is a line of its own and not a control -->
        <p v-if="hasLead?.(row)" class="record-lead">
          <slot name="lead" :row="row" />
        </p>
        <!--
          The button appears twice because a card, where there is one, must WRAP it: reka-ui's
          trigger takes a single element, and this button is it. Wrapping every row unconditionally
          would mount a tooltip context per row — 500 of them on a long trade list, for the lists
          that offer no card at all. `v-bind` keeps the two branches one line each.
        -->
        <!--
          `aria-pressed` wherever the caller has a notion of a chosen row, and only there: a row
          that can be chosen is a toggle, and a reader who cannot see the marked edge has nothing
          else to tell a chosen row from an unchosen one.
        -->
        <!-- a read-only row with something to say: no control, but reachable by the keyboard, so
             its card is not the pointer's alone — it answers on focus and does nothing on a click -->
        <HoverCard
          v-if="!isControl(row) && rowCard?.(row)"
          :title="rowCard(row)!.title"
          :details="rowCard(row)!.details"
          side="top"
        >
          <div v-bind="rowAttrs(row)" class="readable" tabindex="0"><slot :row="row" marker="" /></div>
        </HoverCard>
        <div v-else-if="!isControl(row)" v-bind="rowAttrs(row)"><slot :row="row" marker="" /></div>
        <HoverCard
          v-else-if="rowCard?.(row)"
          :title="rowCard(row)!.title"
          :details="rowCard(row)!.details"
          side="top"
        >
          <button type="button" v-bind="rowAttrs(row)" @click="emit('pick', row)">
            <slot :row="row" :marker="markerFor(row)" />
          </button>
        </HoverCard>
        <button v-else type="button" v-bind="rowAttrs(row)" @click="emit('pick', row)">
          <slot :row="row" :marker="markerFor(row)" />
        </button>
        <p v-if="hasDetail?.(row)" class="record-detail">
          <slot name="detail" :row="row" />
        </p>
        <div v-if="showsChildren?.(row)" class="record-children">
          <slot name="children" :row="row" />
        </div>
      </li>

      <!-- the GROUP's own children, beneath its rows rather than beneath one of them -->
      <li v-if="showsGroupChildren?.(section.key)">
        <div class="record-children">
          <slot name="groupChildren" :group="section" />
        </div>
      </li>
    </template>
    </template>

    <!-- the rows of the closed groups: in the grid for the column widths, with no height, unseen
         and out of reach — see `measureClosed`. Memoised on the row, because only a new row can
         change a width: a pick re-renders the list, and these rows would be drawn again for nothing -->
    <li
      v-for="row in unseenRows"
      :key="`unseen:${rowKey(row)}`"
      v-memo="[row, isUnderHead(row)]"
      aria-hidden="true"
      inert
    >
      <div v-bind="rowAttrs(row)" class="record-unseen"><slot :row="row" marker="" /></div>
    </li>
  </ul>
  </div>
</template>

<style scoped>
/* The container the queries below measure. It exists only for that: an element cannot query its
   own width, so the grid needs a parent to ask about. Nothing else about the layout changes —
   `display: contents` inside the `<ul>` is unaffected by a box outside it. */
.record-shell {
  container-type: inline-size;
  container-name: record-list;
  /*
   * ONE step for every level of nesting, and nothing indents by anything else.
   *
   * There were four scales before: a grouped row's first cell stepped by `space-lg`, the detail
   * line by `space-lg`, a continuation glyph added `space-sm` of its own and a nested list's leg
   * `space-xs`. Each was reasonable alone and together they were not a ladder — reported on screen
   * 2026-10-08, *"keine einheitlichen Einrückungen an den Aufklapp-Stufen, das schadet der
   * Übersicht"*. A reader follows a left edge to see what belongs to what, so the edges have to
   * form a sequence rather than a set of opinions.
   */
  --record-step: var(--space-lg);
}

.record-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: var(--list-tracks);
  align-content: start;
}

/*
 * COLUMNS GIVEN UP AS THE LIST NARROWS.
 *
 * Only for a list that declares ranks — `.ranked` — so every other list keeps every column at
 * every width, exactly as before.
 *
 * Both halves are needed and neither alone works. The TRACKS must change, because a cell hidden
 * with `display: none` leaves its track standing and its share of the width with it. And the CELLS
 * must go, because a track removed under cells that stay shifts every later cell into the wrong
 * column. `:deep` for the second half: the row's cells come from the caller's slot and so carry
 * the caller's scope, not this component's.
 *
 * The breakpoints are the list's own width, not the window's — a panel's width is the reader's
 * arrangement, since they drag the seams.
 */
.record-list.ranked {
  grid-template-columns: var(--list-tracks-5);
}

/* The rung that was missing, and it is not a NARROW width: measured 2026-09-30, the booking periods
   drew all fourteen columns at 69 rem in tracks of 22 px and overflowed by 18 px, while the run list
   gave the set name that names the run 112 px for 157 px of text. Both are the ordinary width of a
   maximised window on this machine. A list that declares no rank 5 is untouched by it. */
@container record-list (max-width: 80rem) {
  .record-list.ranked {
    grid-template-columns: var(--list-tracks-4);
  }

  .record-list.ranked .record-bands > span {
    grid-column: span var(--s4);
    display: var(--d4);
  }

  .record-list.ranked :deep([data-rank="5"]) {
    display: none;
  }
}

@container record-list (max-width: 62rem) {
  .record-list.ranked {
    grid-template-columns: var(--list-tracks-3);
  }

  /* the bands with them: a span fixed at the widest tier reaches past the end of a narrowed grid */
  .record-list.ranked .record-bands > span {
    grid-column: span var(--s3);
    display: var(--d3);
  }

  .record-list.ranked :deep([data-rank="4"]) {
    display: none;
  }
}

@container record-list (max-width: 48rem) {
  .record-list.ranked {
    grid-template-columns: var(--list-tracks-2);
  }

  /* the bands with them: a span fixed at the widest tier reaches past the end of a narrowed grid */
  .record-list.ranked .record-bands > span {
    grid-column: span var(--s2);
    display: var(--d2);
  }

  .record-list.ranked :deep([data-rank="3"]) {
    display: none;
  }
}

@container record-list (max-width: 34rem) {
  .record-list.ranked {
    grid-template-columns: var(--list-tracks-1);
  }

  /* the bands with them: a span fixed at the widest tier reaches past the end of a narrowed grid */
  .record-list.ranked .record-bands > span {
    grid-column: span var(--s1);
    display: var(--d1);
  }

  .record-list.ranked :deep([data-rank="2"]) {
    display: none;
  }
}

/* the row and the heading are grid ITEMS of the list, so the `<li>` must not be a box */
.record-list > li {
  display: contents;
}

/* the bands sit ABOVE the headings, so the headings stick below them rather than at zero */
.record-bands > span {
  /* the span of the WIDEST tier, which is the only one an unranked list ever uses. The four
     container queries above swap it for the tier in force — one rule for every band, since the
     count each band keeps rides on the band itself. */
  grid-column: span var(--s5);
  position: sticky;
  top: 0;
  z-index: var(--z-list-head);
  padding: var(--space-xs) var(--space-sm) 0;
  background-color: var(--color-bg-surface);
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  text-align: center;
  letter-spacing: 0.08em;
  white-space: nowrap;
}

.record-head > span {
  /* CLIPPED, and that is a correctness floor rather than tidiness: `nowrap` with no overflow rule
     let a heading wider than its column spill over the one beside it and the two words overprinted.
     Measured 2026-10-01 at 620 px — `Final equity` wanted 98 px of 90. A heading that truncates
     keeps its whole word in the title, exactly as a cell does; a column that must stay legible at
     every width says so with a floor in its own track. */
  overflow: hidden;
  text-overflow: ellipsis;
  position: sticky;
  /* below the bands where there are bands, at the top where there are none: both rows stick, and
     at the same offset the headings would have covered the bands they belong to */
  top: var(--list-head-top, 0);
  z-index: var(--z-list-head);
  padding: var(--space-xs) var(--space-sm);
  background-color: var(--color-bg-surface);
  border-bottom: 1px solid var(--color-border);
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  white-space: nowrap;
}

/* a figure column is read downwards and right-aligned, so its heading sits over its digits */
.record-head > .head-figure {
  text-align: right;
}

.record-row,
.record-group {
  /* the LIST's tracks, not its own */
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: subgrid;
  /* CENTRE, not baseline. A row must be the SAME height whatever its cells carry, or changing the
     sort or the filter changes the rhythm of the list and the reader sees it move rather than the
     data change. Baseline alignment lets a cell with a different inline box shift the row by a
     pixel or two — measured 2026-09-30 on the run list, 27 px against 29. The corollary is on the
     cells: a decoration inside one fits the text line rather than standing on it. */
  align-items: center;
  gap: var(--space-sm);
  width: 100%;
  padding: var(--space-xs) var(--space-sm);
  border: none;
  border-left: 2px solid transparent;
  border-bottom: 1px solid var(--color-border);
  background: none;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  text-align: left;
  cursor: pointer;
}

/* a head row and the button that folds the rows beneath it, on one line of the list's tracks: both
   in the first row of this grid, the button over the row in its named column, at that column's start
   so the glyphs stand one under another */
.record-headed {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: subgrid;
}

.record-headed > .record-row,
.record-headed > :deep(.record-row) {
  grid-row: 1;
}

.record-fold {
  grid-row: 1;
  justify-self: start;
  align-self: center;
  z-index: 1;
  /* past the row's own padding and its edge, as the row's cells stand: the subgrid around it has
     none, so the button would start ten pixels left of the cells beneath it */
  margin-left: calc(var(--space-sm) + 2px);
}

/* measured for the column widths, drawn with no height: its cells widen a track and take no line */
.record-row.record-unseen {
  height: 0;
  padding-block: 0;
  border-bottom: none;
  overflow: hidden;
  visibility: hidden;
}

/* the four states, the same two channels every control in this app uses */
.record-row:hover,
.record-group:hover {
  background-color: var(--color-bg-hover);
}

.record-row:active,
.record-group:active {
  background-color: var(--color-bg-active);
}

.record-row:focus-visible,
.record-group:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

/* the chosen row is marked WHERE the click happened, not only where it takes effect */
.record-row.picked {
  border-left-color: var(--color-annotation);
}

/*
 * `marked` is a caller's class (`rowClass`): the rows of the position a reader jumped to, in the
 * trade history and the orders. Drawn here, the way the chosen row is, so both lists mark alike —
 * they each carried their own rule on a `--color-bg-raised` no theme defines, which drew nothing
 * from 2026-10-05 on. Edge and surface together: a surface step alone is too weak to be seen.
 */
.record-row.marked {
  border-left-color: var(--color-annotation);
}

/*
 * The raised surface AT REST only. Stated plainly, the two rules came after the hover and the press
 * and outranked them, so a chosen or marked row that is a control gave no feedback under the
 * pointer; the edge carries the mark through both states.
 */
.record-row.picked:not(:hover):not(:active),
.record-row.marked:not(:hover):not(:active) {
  background-color: var(--color-bg-elevated);
}

/* the group heading is a boundary in the list, so it is raised rather than coloured */
.record-group {
  background-color: var(--color-bg-elevated);
}

/* the OUTER heading is the stronger boundary of the two, so it takes the rule and the weight */
.record-group.outer {
  border-top: 1px solid var(--color-border);
  font-weight: 600;
}

/* a heading nobody can act on claims nothing: no pointer, no hover, no press */
.record-group.quiet {
  cursor: default;
}

.record-group.quiet:hover,
.record-group.quiet:active {
  background-color: var(--color-bg-elevated);
}

/*
 * The disclosure glyph, styled once here rather than in every panel that draws one.
 *
 * It sits IN the indent a grouped row already has, and therefore costs the cell no width. That is
 * not neatness: a first cell clips (`overflow: hidden`), so content it cannot hold does not merely
 * look cramped — it pushes a button inside that cell past the visible edge, and a click aimed at
 * that button's centre then lands on the cell instead. Measured 2026-10-08, the browser suite
 * reporting *"span.trade-position intercepts pointer events"* on a jump that had worked for weeks.
 */
.record-row > :first-child {
  position: relative;
}

/*
 * `:deep`, and it is not decoration. The glyph is rendered by the PANEL inside this component's
 * slot, so it carries the panel's scope attribute and a plain `.record-marker` rule here never
 * matched it — the span stayed unstyled, took inline width, and pushed the jump button inside a
 * clipping cell past its visible edge until a click aimed at the button landed on the cell.
 * Measured 2026-10-08: *"span.trade-position intercepts pointer events"*, a jump that had worked
 * for weeks, and two wrong explanations before the experiment of removing the glyph found it.
 */
.record-group :deep(.record-marker) {
  margin-right: var(--space-xs);
  color: var(--color-text-secondary);
}

.record-row :deep(.record-marker) {
  position: absolute;
  left: 0;
  color: var(--color-text-secondary);
}

/* a read-only row claims nothing: no pointer, and no hover that suggests one */
.record-row.inert {
  cursor: default;
}

.record-row.inert:hover {
  background-color: transparent;
}

/* a read-only row with a card answers the pointer with a surface, as the card does: it says the row
   holds more, and the default cursor says that a click does nothing */
.record-row.inert.readable:hover {
  background-color: var(--color-bg-hover);
}

.record-row.readable:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

/* a read-only row keeps its mark under the pointer, where it has no hover of its own to show */
.record-row.inert.marked:hover {
  background-color: var(--color-bg-elevated);
}

/* Only the FIRST cell is indented, never the row: padding on the row would shift every column out
   of the alignment the whole component exists to produce. */
.record-list.grouping .record-row > :first-child {
  padding-left: var(--record-step);
}

/*
 * The step is RESERVED on every row and taken back VISUALLY from the rows that stand on their own.
 * A transform moves the ink without moving the box, and that is the whole point: an `auto` track
 * is sized from its cells, so a step only SOME rows carry sizes the column differently depending
 * on which groups happen to be open. Measured 2026-10-10 on the run list — opening one family grew
 * the first track by exactly one step and pushed the `Set` column 24 px sideways. The invariant is
 * held by `e2e/list_ranks.spec.ts`, which is the only instrument that can see it.
 *
 * Both rules are scoped to a list that GROUPS: a flat list has no step to reserve, and reserving
 * one there would take 24 px from its first cell for nothing — an ellipsised name would start
 * truncating earlier for a ladder that does not exist.
 *
 * The disclosure glyph lives in that step (below), so a list that gives SOME rows a marker and
 * leaves others ungrouped would carry the marker out of the row with the shift. No list does today.
 */
.record-list.grouping .record-row:not(.grouped) > :first-child {
  transform: translateX(calc(-1 * var(--record-step)));
}

/* where the fold buttons have the first column, the step is the second cell's: an indent of a
   column that holds nothing on a grouped row would move nothing a reader can see */
.record-list.grouping.fold-first .record-row > :first-child {
  padding-left: 0;
  transform: none;
}

.record-list.grouping.fold-first .record-row > :nth-child(2) {
  padding-left: var(--record-step);
}

.record-list.grouping.fold-first .record-row:not(.grouped) > :nth-child(2) {
  transform: translateX(calc(-1 * var(--record-step)));
}

/* A boundary in the list, in the annotation role and DASHED — it marks that the thing changed
   here, which is exactly what that role is for, and the dash is the second channel so it does not
   rest on hue alone. Above the row, because it is about the gap and not about the row.
   The words stand ON the rule, half a row high: a boundary between two rows is not a row of its
   own (operator, 2026-10-20). */
.record-lead {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  margin: 0;
  padding: 0 var(--space-sm);
  color: var(--color-annotation);
  font-family: monospace;
  font-size: var(--font-size-sm);
  line-height: 1.1;
}

/* with a length of its own: long words would squeeze it away, and with it the second channel */
.record-lead::before,
.record-lead::after {
  content: '';
  flex: 1 0 var(--space-md);
  border-top: 1px dashed var(--color-annotation);
}

/* prose spanning every track: a sentence in a column would set the column's width */
.record-detail {
  grid-column: 1 / -1;
  margin: 0;
  /* the row's own content, one step in — it speaks ABOUT that row */
  padding: 0 var(--space-sm) var(--space-xs) var(--record-step);
  border-bottom: 1px solid var(--color-border);
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-error);
}

/* records of ANOTHER kind, with their own columns — so they get their own box rather than tracks */
.record-children {
  grid-column: 1 / -1;
  /* one step in from the row that holds them, and the list inside steps once more from here */
  padding: 0 var(--space-sm) var(--space-xs) var(--record-step);
  border-bottom: 1px solid var(--color-border);
}

/*
 * The row *Show in list* led to, for a moment: a dashed edge in the annotation colour — "here it
 * is", not "something is wrong" — on a raised surface, fading out. Never the accent, which is the
 * keyboard's focus ring and would read as one.
 */
.record-row.flash {
  animation: record-flash 1.6s ease-out;
}

@keyframes record-flash {
  0%, 55% {
    outline: 2px dashed var(--color-annotation);
    outline-offset: -2px;
    background-color: var(--color-bg-hover);
  }
  100% {
    outline: 2px dashed transparent;
    outline-offset: -2px;
  }
}

/* without motion the mark stands still for the same moment instead of fading */
@media (prefers-reduced-motion: reduce) {
  .record-row.flash {
    animation: none;
    outline: 2px dashed var(--color-annotation);
    outline-offset: -2px;
    background-color: var(--color-bg-hover);
  }
}
</style>
