<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import HoverCard from '@/components/base/HoverCard.vue'
import JumpLink from '@/components/base/JumpLink.vue'
import type { TimelineLane, TimeWindow } from '@/types/timeline_types'

/**
 * Spans on a shared horizontal scale, one lane per row, with the axis on top.
 *
 * Deliberately knows nothing about runs, periods or time: it places numbers on a scale and labels
 * the scale with a formatter the caller supplies. Every domain decision — what a lane is, which
 * clock the numbers are on, how a span is coloured — belongs to the caller, so the same chart
 * draws one run's ledger and a whole deployment without either meaning leaking in here.
 */
const props = withDefaults(defineProps<{
  lanes: TimelineLane[]
  /** The scale. Positions outside it are clamped rather than drawn off the edge. */
  from: number
  to: number
  /** Turns a position into an axis label — the caller owns what the scale means. */
  format: (value: number) => string
  /**
   * The scale's meaning in two or three words, ALWAYS visible, in the room left of the axis that
   * would otherwise be empty. A note only a hover reveals is a note nobody reads: the reader who
   * needs it is exactly the one who does not know it is there.
   */
  scaleLabel?: string
  /** The whole of it, one hover away — what a short label cannot carry. */
  scaleNote?: string
  /**
   * Said beneath the lanes where one of them draws its spans edge to edge, too close to set apart.
   * What a span IS belongs to the caller, so the words are the caller's; empty says nothing.
   */
  denseNote?: string
  /**
   * Remove a stretch where NOTHING is drawn once it exceeds this length, and mark the removal.
   *
   * This breaks the axis, which is only honest because of what is removed: a time axis encodes
   * duration through length, and cutting an EMPTY stretch leaves every drawn length and every
   * ratio between them exactly as it was. Compressing the gap instead of removing it would not —
   * that would claim a proportion the data does not have. Zero or absent keeps the axis linear.
   */
  collapseGapsLongerThan?: number
  /** Renders the length of a removed stretch — the caller owns what the scale's units mean. */
  formatGap?: (length: number) => string
  /**
   * Renders a kept piece as ONE label spanning it. A piece's two edges can sit closer together
   * than a single label is wide, and two labels then overprint into a smear; one range says the
   * same thing in the space that is actually there. Falls back to two formatted ends.
   */
  formatRange?: (from: number, to: number) => string
  /**
   * Renders the removals as ONE caption instead of labelling each. Above a handful of breaks the
   * per-gap captions and the per-piece ranges crowd into a smear — measured on a scenario set of
   13 one-hour slices over five weeks, 98.5 % of the span empty and twelve breaks, which put 25
   * labels in one width. The geometry stays honest; only the labels stop pretending to be legible.
   */
  formatBreaks?: (count: number, total: number) => string
  ticks?: number
  /**
   * Mark ROUND MOMENTS rather than equal divisions — midnight, six o'clock, the hour.
   *
   * Opt-in, and it has to be: this chart's scale is a NUMBER, and only its caller knows that the
   * number is a millisecond. Assuming it made an axis of 0..100 fall back to its two ends, which
   * the suite caught. A caller that passes something else keeps equal divisions.
   */
  naturalTime?: boolean
  /** Width of the lane-label column, in rem. */
  labelWidth?: number
  /**
   * A stretch of the scale FRAMED over the lanes, which the reader moves (viewer#48): a click centres
   * it where the pointer is, a drag moves it, its edges set its length, the arrow keys step it.
   * Every change is asked for through `update:window`, always inside the scale; the caller decides
   * what the frame stands for and draws it again elsewhere. Absent or null, nothing is framed.
   */
  window?: TimeWindow | null
  /** The frame's name for a screen reader — the caller's words, the chart knowing none. */
  windowLabel?: string
}>(), {
  ticks: 5,
  naturalTime: false,
  labelWidth: 15,
  scaleLabel: '',
  scaleNote: '',
  denseNote: '',
  collapseGapsLongerThan: 0,
  formatGap: (length: number) => String(length),
  formatRange: undefined,
  formatBreaks: undefined,
  window: null,
  windowLabel: '',
})

const emit = defineEmits<{
  'update:window': [TimeWindow]
  /** Whether any lane draws its spans edge to edge, too close to set apart — known once measured. */
  dense: [boolean]
  /** The plot's width in pixels, once the browser has laid it out and whenever it changes. */
  measured: [number]
}>()

interface Segment {
  from: number
  to: number
  /** Share of the plot width this segment occupies. */
  width: number
  /** Where it starts, in plot percent. */
  at: number
}

/** A removed stretch, drawn as a fixed-width break rather than to scale. */
interface Break {
  at: number
  length: number
  /** Thinner the more of them there are — see BREAK_BUDGET. */
  width: number
}

/**
 * What one break costs, and the ceiling on what they cost together.
 *
 * A break has to take SOME width — a zero-width one is invisible and the two sides then read as
 * contiguous, which is the thing the break exists to deny. But at a fixed 5 % each, ten breaks take
 * half the plot for nothing. So the budget is capped: the removals share it and the data keeps the
 * rest, which means more breaks make each one thinner rather than eating the chart.
 */
const BREAK_WIDTH_MAX = 5
const BREAK_BUDGET = 20

/**
 * Labels need room. Below these shares of the plot a span falls back, then goes silent — the rule
 * only until the browser has measured the plot; after that a label is drawn where its characters
 * actually fit (see `fits`).
 */
const LABEL_MIN_WIDTH = 6
const SHORT_LABEL_MIN_WIDTH = 2.5

/** A span label's padding, both sides, and the space two axis labels on one row keep apart. */
const LABEL_PADDING_PX = 8
const LABEL_GAP_PX = 8

/** Above this many breaks the labels are summarised rather than drawn one per piece. */
const MAX_LABELLED_BREAKS = 3

const length = computed(() => props.to - props.from)

/** Every drawn stretch, merged — what the axis has to keep. */
const occupied = computed(() => {
  const all = props.lanes
    .flatMap(lane => lane.spans)
    .map(span => ({ from: Math.min(span.from, span.to), to: Math.max(span.from, span.to) }))
    .sort((a, b) => a.from - b.from)
  const merged: { from: number, to: number }[] = []
  for (const piece of all) {
    const last = merged[merged.length - 1]
    if (last && piece.from <= last.to) last.to = Math.max(last.to, piece.to)
    else merged.push({ ...piece })
  }
  return merged
})

/**
 * The axis as kept pieces plus removed stretches. Without collapsing this is one piece spanning
 * the whole scale, so every caller reads the same shape.
 */
const axis = computed(() => {
  const threshold = props.collapseGapsLongerThan
  const pieces = occupied.value
  if (threshold <= 0 || !pieces.length || length.value <= 0) {
    return {
      segments: [{ from: props.from, to: props.to, at: 0, width: 100 }] as Segment[],
      breaks: [] as Break[],
    }
  }

  // an empty stretch before the first piece or after the last is removed by the same rule: a frame that
  // ends in one drew it to scale, and every bar shrank to a sliver beside it (on screen 2026-12-30)
  const lead = pieces[0]!.from - props.from
  const trail = props.to - pieces[pieces.length - 1]!.to
  // group the kept stretches, absorbing any gap that is not worth removing
  const kept: { from: number, to: number }[] = [{ from: lead > threshold ? pieces[0]!.from : props.from, to: pieces[0]!.to }]
  const removed: number[] = lead > threshold ? [lead] : []
  for (let i = 1; i < pieces.length; i += 1) {
    const gap = pieces[i]!.from - pieces[i - 1]!.to
    if (gap > threshold) {
      kept.push({ from: pieces[i]!.from, to: pieces[i]!.to })
      removed.push(gap)
    } else {
      kept[kept.length - 1]!.to = pieces[i]!.to
    }
  }
  if (trail > threshold) removed.push(trail)
  else kept[kept.length - 1]!.to = Math.max(kept[kept.length - 1]!.to, props.to)

  const breakWidth = Math.min(BREAK_WIDTH_MAX, BREAK_BUDGET / removed.length)
  const dataWidth = 100 - removed.length * breakWidth
  const total = kept.reduce((sum, piece) => sum + (piece.to - piece.from), 0)
  const segments: Segment[] = []
  const breaks: Break[] = []
  let cursor = 0
  function breakHere(): void {
    breaks.push({ at: cursor, length: removed[breaks.length]!, width: breakWidth })
    cursor += breakWidth
  }
  kept.forEach((piece, index) => {
    if (index > 0 || lead > threshold) breakHere()
    const width = total > 0 ? ((piece.to - piece.from) / total) * dataWidth : dataWidth
    segments.push({ from: piece.from, to: piece.to, at: cursor, width })
    cursor += width
  })
  if (trail > threshold) breakHere()
  return { segments, breaks }
})

/** Position as a percentage of the plot, piecewise where the axis is broken. Clamped. */
function offset(value: number): number {
  const segments = axis.value.segments
  for (const segment of segments) {
    if (value <= segment.to) {
      const span = segment.to - segment.from
      const inside = span > 0 ? Math.max(0, (value - segment.from) / span) : 0
      return Math.min(100, segment.at + Math.min(1, inside) * segment.width)
    }
  }
  const last = segments[segments.length - 1]!
  return Math.min(100, last.at + last.width)
}

/**
 * A tick at each kept piece's edges rather than at even intervals: once the axis is broken, an
 * evenly spaced tick can fall inside a stretch that was removed and would name a moment the chart
 * does not show.
 */
interface Tick {
  at: number
  label: string
  /** Where the label hangs: 'start' right of its mark, 'end' left of it, 'mid' centred. */
  edge: string
}

/**
 * True where labelling each removal would produce a smear: too many of them, or two so close together
 * that their words would print over each other, once the browser has measured the plot.
 */
const crowded = computed(() => {
  const breaks = axis.value.breaks
  if (breaks.length > MAX_LABELLED_BREAKS) return true
  if (!measured.value) return false
  return breaks.some((gap, index) => {
    const next = breaks[index + 1]
    if (!next) return false
    const apart = ((next.at + next.width / 2 - gap.at - gap.width / 2) / 100) * axisPx.value
    const words = (props.formatGap(gap.length).length + props.formatGap(next.length).length) / 2
    return apart < words * charPx.value + LABEL_GAP_PX
  })
})

const axisTicks = computed<Tick[]>(() => {
  // too many pieces to label: the two ends of the whole scale, and nothing between them
  if (crowded.value) {
    return [
      { at: 0, label: props.format(props.from), edge: 'start' },
      { at: 100, label: props.format(props.to), edge: 'end' },
    ]
  }
  if (!axis.value.breaks.length && !props.naturalTime) {
    const count = Math.max(2, props.ticks)
    return Array.from({ length: count }, (_, i) => {
      const value = props.from + (length.value * i) / (count - 1)
      return { at: (i / (count - 1)) * 100, label: props.format(value), edge: 'mid' }
    })
  }
  if (!axis.value.breaks.length) {
    // Marks on ROUND moments — midnight, six o'clock — rather than on equal divisions of the span.
    // Divided evenly, a four-tick axis over two days reads `23:59:40Z`, which is a quarter of the
    // span and nothing else; the stems under such labels mark nothing a reader recognises. On a
    // natural step they mark the day and the hour, which is what the eye is looking for.
    const marks: { at: number, label: string, edge: string }[] = naturalMoments(
      props.from, props.to, Math.max(2, props.ticks),
    ).map(value => ({
      at: ((value - props.from) / length.value) * 100,
      label: props.format(value),
      edge: 'mid',
    }))
    // a span shorter than one step has no round moment inside it, so it keeps its own two ends
    if (marks.length < 2) {
      return [
        { at: 0, label: props.format(props.from), edge: 'start' },
        { at: 100, label: props.format(props.to), edge: 'end' },
      ]
    }
    return marks
  }
  // one label per kept piece, centred on it: its two edges are what a reader wants, and they fit
  // in the width the piece actually has only when they share a label
  return axis.value.segments.map(segment => ({
    at: segment.at + segment.width / 2,
    label: props.formatRange
      ? props.formatRange(segment.from, segment.to)
      : `${props.format(segment.from)} → ${props.format(segment.to)}`,
    edge: 'mid',
  }))
})

/**
 * The steps an axis of TIME is allowed to mark, coarsest first once it fits.
 *
 * Not arbitrary: each is a unit a reader already counts in. A step of 6 h puts a mark at every
 * midnight, six, noon and eighteen — the moments a trading day is read by — where 5 h would drift
 * through the day and mark nothing twice the same.
 */
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const STEPS = [
  MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE,
  HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR,
  DAY, 2 * DAY, 7 * DAY, 14 * DAY,
]

/**
 * Past a fortnight the steps are the CALENDAR's, counted in months — a month, a quarter, half a
 * year, a year and more — because a month has no fixed length. Counted in days from the epoch
 * instead, a 91-day step put its marks wherever the division fell, and a year of booking periods
 * found no 365-day mark inside it at all: the axis kept its two ends and nothing between them
 * (measured 2026-10-19, `01 Jan … 23:59Z`).
 */
const MONTH_STEPS = [1, 3, 6, 12, 24, 60, 120]

/** Midnight UTC on the first day of a month counted from year 0. */
function monthStart(index: number): number {
  return Date.UTC(Math.floor(index / 12), index % 12, 1)
}

/** Every round moment of one step inside the scale: a multiple of a length, or a month's first day. */
function momentsOf(from: number, to: number, step: { every: number } | { months: number }): number[] {
  const moments: number[] = []
  if ('every' in step) {
    for (let value = Math.ceil(from / step.every) * step.every; value <= to; value += step.every) {
      moments.push(value)
    }
    return moments
  }
  const first = new Date(from)
  let index = first.getUTCFullYear() * 12 + first.getUTCMonth()
  if (monthStart(index) < from) index += 1
  // on the step's own multiples, so a quarter starts in January, April, July or October
  index = Math.ceil(index / step.months) * step.months
  for (; monthStart(index) <= to; index += step.months) moments.push(monthStart(index))
  return moments
}

/** The round moments of the smallest step that keeps the marks at or under the count asked for. */
function naturalMoments(from: number, to: number, count: number): number[] {
  const every = STEPS.find(step => (to - from) / step <= count)
  if (every !== undefined) return momentsOf(from, to, { every })
  for (const months of MONTH_STEPS) {
    const moments = momentsOf(from, to, { months })
    if (moments.length <= count) return moments
  }
  return momentsOf(from, to, { months: MONTH_STEPS[MONTH_STEPS.length - 1]! })
}

/**
 * How close two labels may sit, in percent of the width, before the second moves to the row below.
 * A timestamp is wide and the marks it belongs to can be near each other; this is the threshold
 * that decides between one row and two.
 */
const MIN_TICK_GAP = 14

/**
 * The plot's width and one character's, in pixels — both 0 until the browser has laid them out,
 * and jsdom never does. The labels are monospace, so a label's width is its length times one
 * character, measured once from a hidden probe rather than guessed per font.
 */
const axisPx = ref(0)
const charPx = ref(0)
const measured = computed(() => axisPx.value > 0 && charPx.value > 0)

const axisElement = ref<HTMLElement | null>(null)
const probe = ref<HTMLElement | null>(null)

function measure(): void {
  if (!axisElement.value || !probe.value) return
  axisPx.value = axisElement.value.getBoundingClientRect().width
  charPx.value = probe.value.getBoundingClientRect().width / 10
}

// the plot's width is the reader's arrangement: they drag the seams and the panel narrows
const observer = new ResizeObserver(() => measure())

function observeAxis(element: unknown): void {
  if (!(element instanceof HTMLElement)) return
  axisElement.value = element
  observer.observe(element)
}

onMounted(measure)
onUnmounted(() => observer.disconnect())

/** A tick on its row; `labelAt` where its label was slid along the axis away from its mark. */
interface PlacedTick extends Tick {
  row: number
  labelAt?: number
}

/** Where a label's box lies on the axis, in pixels, given how it hangs from its mark. */
function extent(tick: Tick): [number, number] {
  const x = (tick.at / 100) * axisPx.value
  const width = tick.label.length * charPx.value
  if (tick.edge === 'start') return [x, x + width]
  if (tick.edge === 'end') return [x - width, x]
  return [x - width / 2, x + width / 2]
}

/**
 * Labels are STAGGERED onto a second line rather than shrunk. A timestamp is wide and the marks it
 * belongs to can be close: shrinking the text makes the axis unreadable. Two rows double the room,
 * and a pointer under each label says which mark it belongs to — which is the thing a staggered
 * axis otherwise leaves ambiguous.
 *
 * Measured, the rows are decided in PIXELS: the two ends first, so the axis always says where it
 * starts and stops, then each mark on the first row where its box touches nothing, else the
 * second, else not at all — a label that fits on neither row is dropped rather than overprinted.
 * The share of the width a label needs is not a constant: fourteen percent of a narrow panel was a
 * few pixels, and three stamps printed into one (measured 2026-10-14).
 */
const placedTicks = computed<PlacedTick[]>(() => {
  const all = axisTicks.value.map((tick, index, list) => ({
    ...tick,
    // Whatever a branch above decided, the OUTERMOST two labels hang inwards. A centred label at
    // the far edge keeps half its box past the chart — the transform pulls it back on screen but
    // not in layout, so the panel around it offered 67 px of scrollbar, and scrolling that phantom
    // slid the lane labels away. Measured 2026-09-29; `e2e/panel_layout.spec.ts` holds it.
    edge: index === 0 ? 'start' : (index === list.length - 1 ? 'end' : tick.edge),
  }))

  if (!measured.value) {
    const lastOnRow = [-Infinity, -Infinity]
    return all.map(tick => {
      // the top row unless its neighbour there is too close, in which case the row below
      const row = tick.at - lastOnRow[0]! >= MIN_TICK_GAP ? 0 : 1
      lastOnRow[row] = tick.at
      return { ...tick, row }
    })
  }

  // Measured, each label keeps the way its branch hung it and is SLID along the axis until it lies
  // wholly on it; its stem stays at the mark. A range label centred on the first piece of a broken
  // axis ran past the right edge and was cut off mid-stamp (measured 2026-10-14).
  const raw = axisTicks.value
  if (!raw.length) return []
  const order = [...new Set([0, raw.length - 1, ...raw.keys()])]
  const taken: [number, number][][] = [[], []]
  const placed: PlacedTick[] = []
  for (const index of order) {
    const tick = raw[index]!
    const [left, right] = extent(tick)
    // wider than the whole axis: there is nowhere to put it
    if (right - left > axisPx.value) continue
    const shift = left < 0 ? -left : (right > axisPx.value ? axisPx.value - right : 0)
    const from = left + shift
    const to = right + shift
    const free = (row: number) => taken[row]!.every(([start, end]) =>
      to + LABEL_GAP_PX <= start || from >= end + LABEL_GAP_PX)
    const row = free(0) ? 0 : (free(1) ? 1 : -1)
    if (row < 0) continue
    taken[row]!.push([from, to])
    placed.push(shift
      ? { ...tick, row, edge: 'start', labelAt: (from / axisPx.value) * 100 }
      : { ...tick, row })
  }
  return placed.sort((a, b) => a.at - b.at)
})

/** Measured: whether the characters and the label's padding fit inside a span this wide. */
function fits(text: string, widthPercent: number): boolean {
  return text.length * charPx.value + LABEL_PADDING_PX <= (widthPercent / 100) * axisPx.value
}

/** The span's name where it fits, its short name where only that does, else none. */
function captionFor(label: string, shortLabel: string | undefined, width: number): string {
  if (measured.value) {
    if (fits(label, width)) return label
    return shortLabel && fits(shortLabel, width) ? shortLabel : ''
  }
  if (width >= LABEL_MIN_WIDTH) return label
  return width >= SHORT_LABEL_MIN_WIDTH ? (shortLabel ?? '') : ''
}

const removedTotal = computed(() =>
  axis.value.breaks.reduce((sum, gap) => sum + gap.length, 0)
)

/**
 * How far apart two bars must start for the ring of the second to leave the first in view: the ring
 * reaches 2 px past either side, and a bar needs colour of its own between the two. Closer than this,
 * every bar but the last lies under its neighbour's ring — measured 2026-10-19 on a year of daily
 * booking periods, where each lane showed ONE sliver for some two hundred periods and read as empty.
 */
const SET_APART_PX = 6

/** Bars that stand closer than their rings allow, drawn edge to edge instead: each seen, none set apart. */
function tooCloseToSetApart(bars: { left: number }[]): boolean {
  if (axisPx.value <= 0) return false
  const lefts = bars.map(bar => bar.left).sort((a, b) => a - b)
  return lefts.some((left, index) =>
    index > 0 && ((left - lefts[index - 1]!) / 100) * axisPx.value < SET_APART_PX)
}

const drawn = computed(() =>
  props.lanes.map(lane => {
    const bars = lane.spans.map(span => {
      const left = offset(span.from)
      // a span shorter than a pixel still has to be findable, so width has a floor in CSS
      const width = Math.max(0, offset(span.to) - left)
      // a clipped word reads as a fault; a bar with no label reads as a small bar, and the whole
      // name is on its card either way
      const caption = captionFor(span.label, span.shortLabel, width)
      return { ...span, left, width, caption }
    })
    return { ...lane, bars, dense: tooCloseToSetApart(bars) }
  })
)

/** Edge to edge, two spans of one colour read as one span, and only a sentence can say they are not. */
const anyDense = computed(() => drawn.value.some(lane => lane.dense))

watch(anyDense, dense => emit('dense', dense), { immediate: true })
watch(axisPx, width => { if (width > 0) emit('measured', width) })

/** The inverse of `offset`: the scale's value at a share of the plot; inside a removed stretch, where the next piece starts. */
function valueAt(percent: number): number {
  for (const segment of axis.value.segments) {
    if (percent <= segment.at + segment.width) {
      if (percent < segment.at) return segment.from
      const inside = segment.width > 0 ? (percent - segment.at) / segment.width : 0
      return segment.from + inside * (segment.to - segment.from)
    }
  }
  return props.to
}

/** Where the frame stands on the plot, in percent — nothing where none is asked for. */
const frame = computed(() => {
  if (!props.window) return null
  const left = offset(props.window.from)
  return { left, width: Math.max(0, offset(props.window.to) - left) }
})

/** How close to an edge of the frame, in pixels, a press takes that edge rather than the whole. */
const EDGE_PX = 6

/** The shortest frame the edges can make: a two-hundredth of the scale, never a line of no length. */
const shortest = computed(() => length.value / 200)

/** A drag in progress: the whole frame, held where it was grabbed, or one of its edges. */
type Drag = { mode: 'move', grab: number } | { mode: 'from' } | { mode: 'to' }
const drag = ref<Drag | null>(null)

/** A share of the plot from a pointer's position; null where the plot is not laid out. */
function percentAt(clientX: number): number | null {
  const box = axisElement.value?.getBoundingClientRect()
  if (!box || box.width <= 0) return null
  return ((clientX - box.left) / box.width) * 100
}

/** Asks for a frame of the same length kept inside the scale — slid back at an edge, never shrunk. */
function askFor(window: TimeWindow): void {
  const span = window.to - window.from
  if (span >= length.value) return emit('update:window', { from: props.from, to: props.to })
  if (window.from < props.from) return emit('update:window', { from: props.from, to: props.from + span })
  if (window.to > props.to) return emit('update:window', { from: props.to - span, to: props.to })
  emit('update:window', { from: window.from, to: window.to })
}

function onPointerDown(event: PointerEvent): void {
  if (!props.window || !frame.value || event.button !== 0) return
  const percent = percentAt(event.clientX)
  // the lane labels and anything left of the plot are not the scale
  if (percent === null || percent < 0 || percent > 100) return
  const edge = (EDGE_PX / axisPx.value) * 100
  const value = valueAt(percent)
  const { left, width } = frame.value
  if (Math.abs(percent - left) <= edge) drag.value = { mode: 'from' }
  else if (Math.abs(percent - (left + width)) <= edge) drag.value = { mode: 'to' }
  else if (percent > left && percent < left + width) drag.value = { mode: 'move', grab: value - props.window.from }
  else {
    // outside the frame: centred where the pointer is, keeping its length — and held, so a drag goes on
    const span = props.window.to - props.window.from
    askFor({ from: value - span / 2, to: value + span / 2 })
    drag.value = { mode: 'move', grab: span / 2 }
  }
  const plot = event.currentTarget as HTMLElement
  plot.setPointerCapture?.(event.pointerId)
  event.preventDefault()
}

function onPointerMove(event: PointerEvent): void {
  const held = drag.value
  if (!held || !props.window) return
  const percent = percentAt(event.clientX)
  if (percent === null) return
  const value = valueAt(Math.min(100, Math.max(0, percent)))
  const { from, to } = props.window
  if (held.mode === 'move') askFor({ from: value - held.grab, to: value - held.grab + (to - from) })
  else if (held.mode === 'from') askFor({ from: Math.min(value, to - shortest.value), to })
  else askFor({ from, to: Math.max(value, from + shortest.value) })
}

function onPointerUp(): void {
  drag.value = null
}

/** The arrow keys step the frame a tenth of its length, with Shift its whole length; Home and End go to the ends. */
function onFrameKey(event: KeyboardEvent): void {
  if (!props.window) return
  const span = props.window.to - props.window.from
  const step = event.shiftKey ? span : span / 10
  const moves: Record<string, number> = {
    ArrowLeft: -step,
    ArrowRight: step,
    Home: props.from - props.window.from,
    End: props.to - props.window.to,
  }
  const by = moves[event.key]
  if (by === undefined) return
  event.preventDefault()
  askFor({ from: props.window.from + by, to: props.window.to + by })
}
</script>

<template>
  <div v-if="drawn.length" class="timeline" :style="{ '--label-width': `${labelWidth}rem` }">
    <!-- the axis and the lanes in one box, so a frame stands over both and a press anywhere on the
         plot reaches it -->
    <div
      class="plot"
      :class="{ framed: frame, dragging: drag }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <div class="axis-row">
        <span class="axis-spacer" :title="scaleNote">{{ scaleLabel }}</span>
        <div :ref="observeAxis" class="axis" :title="scaleNote">
          <!-- ten characters in the labels' own font, never seen: what one character takes -->
          <span ref="probe" class="probe" aria-hidden="true">0000000000</span>
          <span
            v-for="tick in placedTicks"
            :key="`tick-${tick.at}`"
            class="tick"
            :class="[tick.edge, `row-${tick.row}`]"
            :style="{ left: `${tick.labelAt ?? tick.at}%` }"
          >{{ tick.label }}</span>
          <!-- the pointer belongs to the MARK, not to the label, so it is placed and centred
               independently — a staggered label otherwise leaves the reader guessing which one -->
          <span
            v-for="tick in placedTicks"
            :key="`stem-${tick.at}`"
            class="stem"
            :class="`row-${tick.row}`"
            :style="{ left: `${tick.at}%` }"
          />
          <!-- the removal is NAMED, which is the only thing that makes a broken axis honest. Where
               there are too many to name individually, one caption says how much was removed in
               total — summarised, never silently dropped -->
          <template v-if="!crowded">
            <span
              v-for="gap in axis.breaks"
              :key="`gaplabel-${gap.at}`"
              class="gap-label"
              :style="{ left: `${gap.at + gap.width / 2}%` }"
            >{{ formatGap(gap.length) }}</span>
          </template>
          <span v-else class="gap-label summary" :style="{ left: '50%' }">
            {{ formatBreaks
              ? formatBreaks(axis.breaks.length, removedTotal)
              : `${axis.breaks.length} / ${formatGap(removedTotal)}` }}
          </span>
        </div>
      </div>

      <div v-for="lane in drawn" :key="lane.id" class="lane-row">
        <!-- the label column keeps its width, its small font and its clip; the jump inside it takes
             that font and shortens itself, the way it does in a table cell -->
        <span class="lane-label" :title="lane.label">
          <JumpLink v-if="lane.open" @click="lane.open?.()">{{ lane.label }}</JumpLink>
          <template v-else>{{ lane.label }}</template>
        </span>
        <div class="lane" :class="{ dense: lane.dense }">
          <span
            v-for="gap in axis.breaks"
            :key="`gap-${gap.at}`"
            class="gap"
            :style="{ left: `${gap.at}%`, width: `${gap.width}%` }"
            :title="formatGap(gap.length)"
          />
          <HoverCard
            v-for="bar in lane.bars"
            :key="bar.id"
            :title="bar.title"
            :details="bar.details"
          >
            <div
              class="span"
              :class="bar.tone"
              :style="{ left: `${bar.left}%`, width: `${bar.width}%` }"
              tabindex="0"
            >
              <span v-if="bar.caption" class="span-label">{{ bar.caption }}</span>
            </div>
          </HoverCard>
        </div>
      </div>

      <!-- the frame takes no press itself, so the spans beneath it keep their cards; the plot decides
           by where a press lands whether it takes the frame, an edge or a new place -->
      <div v-if="frame" class="window-track">
        <div
          class="window"
          data-window
          :style="{ left: `${frame.left}%`, width: `${frame.width}%` }"
          tabindex="0"
          role="group"
          :aria-label="windowLabel || undefined"
          @keydown="onFrameKey"
        >
          <span class="window-edge from" />
          <span class="window-edge to" />
        </div>
      </div>
    </div>

    <p v-if="anyDense && denseNote" class="dense-note">{{ denseNote }}</p>
  </div>
</template>

<style scoped>
.timeline {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

/* the rows the frame stands over, spaced as the timeline spaces them */
.plot {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

/* a press on a framed plot moves the frame: the hand says so, and holds while a drag goes on */
.plot.framed { cursor: pointer; touch-action: none; }
.plot.dragging { cursor: grabbing; }

/* over the plot's column only, never over the lane labels */
.window-track {
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(var(--label-width) + var(--space-sm));
  right: 0;
  pointer-events: none;
}

/* interactive, so in the link role: an edge in the accent and a wash of it, the spans showing through */
.window {
  position: absolute;
  top: 0;
  bottom: 0;
  border: 1px solid var(--color-accent);
  border-radius: 4px;
  background-color: color-mix(in srgb, var(--color-accent) 12%, transparent);
}

.window:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

/* the edges take the press, a little wider than they are drawn */
.window-edge {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 7px;
  pointer-events: auto;
  cursor: ew-resize;
}

.window-edge.from { left: -4px; }
.window-edge.to { right: -4px; }

.axis-row,
.lane-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.axis-spacer,
.lane-label {
  flex: 0 0 var(--label-width);
}

/* the scale's name, in the same ink as the stamps it belongs to, so the two read as one axis */
.axis-spacer {
  align-self: flex-start;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lane-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

/* the axis carries the scale and nothing else — recessive, never competing with the spans */
.axis {
  position: relative;
  flex: 1;
  /* three lines: two staggered rows of labels, then the removals, so none overprints another */
  height: 3.4rem;
  border-bottom: 1px solid var(--color-border);
}

.tick {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  white-space: nowrap;
}

/* By class, not by :first-child — the gap labels share this container, so a positional selector
   matched the wrong element. `start` hangs right of its mark and `end` hangs left of it, which is
   what keeps the outermost two labels inside the chart in LAYOUT as well as on screen. */
.tick.start { transform: none; }
.tick.end { transform: translateX(-100%); }
.tick.mid { transform: translateX(-50%); }

.tick.row-1 { top: 1.05rem; }

.probe {
  position: absolute;
  visibility: hidden;
  font-family: monospace;
  font-size: var(--font-size-sm);
  white-space: nowrap;
}

/* the pointer from a label down to the mark it names */
.stem {
  position: absolute;
  width: 1px;
  background-color: var(--color-border);
}

.stem.row-0 { top: 0.95rem; height: 1.3rem; }
.stem.row-1 { top: 2rem; height: 0.25rem; }

.lane {
  position: relative;
  flex: 1;
  height: 1.25rem;
  background-color: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: 4px;
}

/* the removed stretch: hatched and dashed, so it never reads as a span with no colour */
.gap {
  position: absolute;
  top: -1px;
  bottom: -1px;
  border-left: 1px dashed var(--color-annotation);
  border-right: 1px dashed var(--color-annotation);
  background-color: var(--color-bg-base);
  pointer-events: none;
}

.gap-label {
  position: absolute;
  bottom: 0;
  transform: translateX(-50%);
  text-align: center;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-annotation);
  white-space: nowrap;
  overflow: visible;
}

.span {
  position: absolute;
  top: 2px;
  bottom: 2px;
  min-width: 3px;
  border-radius: 4px;
  /* a 2px surface ring, so two adjacent spans never read as one */
  outline: 2px solid var(--color-bg-elevated);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.span.positive { background-color: var(--color-positive); }
.span.negative { background-color: var(--color-negative); }
.span.flat     { background-color: var(--color-text-secondary); }

/* the keyboard's place in the link role, raised over its neighbours — the surface ring hid it */
.span:focus-visible {
  z-index: 1;
  outline-color: var(--color-accent);
}

/* too close for a ring: edge to edge, so no bar lies under its neighbour's — focus keeps its own */
.lane.dense .span:not(:focus-visible) {
  outline: none;
  border-radius: 0;
}

/* the label wears ink, never the span colour */
.span-label {
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-bg-base);
  padding: 0 var(--space-xs);
  white-space: nowrap;
}

/* under the lanes rather than under their labels, where it reads as the lanes' own caption */
.dense-note {
  margin: 0;
  padding-left: calc(var(--label-width) + var(--space-sm));
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}
</style>
