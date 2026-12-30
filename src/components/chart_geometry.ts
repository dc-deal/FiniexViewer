import type {
  BandDrawing, ChartLayer, ChartLayerId, LaneMarkDrawing, LineDrawing, SegmentDrawing, SpanDrawing, TimeDrawing,
} from '@/types/chart_drawing_types'
import type { ChartMark } from '@/types/run_chart_types'

/**
 * Where a chart's own drawings stand on screen, and which one is under the pointer — plain
 * functions over the scales, so they are tested without a canvas. The drawing host asks the chart
 * library for the scales and paints what is placed here.
 */

/** Where the chart puts a time and a price, in the pane's CSS pixels — null off its scale. */
export interface ChartScale {
  x: (time: number) => number | null
  y: (price: number) => number | null
  /** The width of a bar on screen. */
  spacing: number
  /** The pane's width — where a segment open to the right ends. */
  width: number
  /** Where the time lane's rows stand — absent where nothing is drawn in it. */
  lane?: LaneBox | null
}

/** The room between the time lane and the pane's edge, and between its rows. */
const LANE_PAD_PX = 2
const LANE_GAP_PX = 3
/** The booking periods' strip: tall enough for a sign written inside it. */
export const LANE_STRIP_PX = 12
/** The largest an order's mark is drawn in the lane. */
const LANE_MARK_PX = 9
/** How far from a drawdown period's rank the pointer may rest and still be on it: half a mark and a little. */
const TAG_REACH_PX = LANE_MARK_PX / 2 + 6

/** The room a rank keeps to the next one and to the pane's edge. */
const TAG_ROOM_PX = 10

/**
 * The time lane along the bottom of the pane, where TradingView puts its event marks (viewer#41,
 * decided 2026-11-08): the booking periods' strip at the bottom, the orders refused or expired in a
 * row above it. Only the rows something is drawn in take room.
 */
export interface LaneBox {
  /** The strip's top edge — the pane's height where no strip is drawn. */
  stripTop: number
  stripHeight: number
  /** The middle of the marks' row — null where no mark is drawn. */
  markY: number | null
  /** How much of the pane the lane takes from the bottom: what the price scale leaves free. */
  height: number
  /** Its top edge — where a drawing over the candles stops. */
  top: number
}

/** The time lane in a pane `height` px tall, with the rows drawn in — null where neither is. */
export function laneBox(height: number, rows: { strip: boolean, marks: boolean }): LaneBox | null {
  if (!rows.strip && !rows.marks) return null
  const stripTop = rows.strip ? height - LANE_PAD_PX - LANE_STRIP_PX : height
  const markY = rows.marks ? (rows.strip ? stripTop - LANE_GAP_PX : height - LANE_PAD_PX) - LANE_MARK_PX / 2 : null
  const top = markY !== null ? markY - LANE_MARK_PX / 2 - LANE_PAD_PX : stripTop - LANE_PAD_PX
  return { stripTop, stripHeight: rows.strip ? LANE_STRIP_PX : 0, markY, height: height - top, top }
}

/** A bar's range: its marks stand away from it, above its high or below its low. */
export interface BarRange {
  high: number
  low: number
}

const MARK_MIN_PX = 5
const MARK_MAX_PX = 12
/** The room between a bar and its first mark, and between two marks of one bar. */
const MARK_GAP_PX = 2
/** The height of a mark's text — its count, or an exit's sign. */
export const MARK_TEXT_PX = 10
/** How far from a level or a line the pointer may rest and still be on it. */
const HIT_TOLERANCE_PX = 4
/** How far a level known at one bar alone reaches back from it: a short stroke, never a span. */
const LEVEL_AT_PX = 24

/**
 * The size a mark is drawn at: as wide as its bar, between a floor still readable and the library's
 * own 12 px — its markers were never narrower, so on a long window they covered their neighbours.
 * The mark of the position looked at is drawn half as large again.
 */
export function markSize(spacing: number, focused = false): number {
  const size = Math.min(MARK_MAX_PX, Math.max(MARK_MIN_PX, Math.round(spacing)))
  return focused ? Math.round(size * 1.5) : size
}

/** The room a mark takes away from its bar: its shape, a gap, and its text where it has one. */
function reach(mark: ChartMark, size: number): number {
  return size + MARK_GAP_PX + (mark.text ? MARK_TEXT_PX + 1 : 0)
}

export interface PlacedMark {
  mark: ChartMark
  x: number
  y: number
  size: number
  /** Where its text stands, beyond the shape — null without text. */
  textY: number | null
}

export interface PlacedSegment {
  segment: SegmentDrawing
  x1: number
  x2: number
  y: number
}

export interface PlacedLine {
  line: LineDrawing
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface PlacedTime {
  time: TimeDrawing
  x: number
}

export interface PlacedSpan {
  span: SpanDrawing
  x1: number
  x2: number
  y: number
  height: number
}

export interface PlacedLaneMark {
  mark: LaneMarkDrawing
  x: number
  y: number
  size: number
}

export interface PlacedBand {
  band: BandDrawing
  x1: number
  x2: number
  /** Where its fill stops: the time lane's top, null for the pane's foot where no lane is drawn. */
  bottom: number | null
  /** Where its rank stands, in the lane's row of marks — null without a trough loaded or that row. */
  tag: { x: number, y: number } | null
}

export interface PlacedLayer {
  id: ChartLayerId
  /** The share of its strength it is painted at, 0–1. */
  opacity: number
  /** Switched off: placed only for the room its marks keep, never painted or hit. */
  hidden: boolean
  marks: PlacedMark[]
  segments: PlacedSegment[]
  lines: PlacedLine[]
  times: PlacedTime[]
  spans: PlacedSpan[]
  laneMarks: PlacedLaneMark[]
  bands: PlacedBand[]
  /** How far the marks reach beyond their bars, above and below — room the price scale has to leave. */
  reach: { above: number, below: number }
}

/**
 * One layer, placed. Marks stack away from their bar — above its high, below its low — each beyond
 * the one before, its text beyond its shape. A segment open to the right runs to the pane's edge.
 * What falls off the scale is left out, never drawn at a guessed place.
 */
export function placeLayer(layer: ChartLayer, bars: ReadonlyMap<number, BarRange>, scale: ChartScale): PlacedLayer {
  const placed: PlacedLayer = {
    id: layer.id, opacity: layer.opacity ?? 1, hidden: layer.hidden ?? false,
    marks: [], segments: [], lines: [], times: [], spans: [], laneMarks: [], bands: [], reach: { above: 0, below: 0 },
  }
  const lane = scale.lane ?? null
  const taken = new Map<string, number>()
  for (const drawing of layer.drawings) {
    if (drawing.kind === 'marker') {
      const x = scale.x(drawing.time)
      const bar = bars.get(drawing.time)
      if (x === null || !bar) continue
      const above = drawing.position === 'aboveBar'
      const edge = scale.y(above ? bar.high : bar.low)
      if (edge === null) continue
      const size = markSize(scale.spacing, drawing.focused)
      const key = `${drawing.time}|${drawing.position}`
      const before = taken.get(key) ?? 0
      const after = before + reach(drawing, size)
      taken.set(key, after)
      if (above) placed.reach.above = Math.max(placed.reach.above, after)
      else placed.reach.below = Math.max(placed.reach.below, after)
      const offset = MARK_GAP_PX + before + size / 2
      const y = above ? edge - offset : edge + offset
      const beyond = size / 2 + 1 + MARK_TEXT_PX / 2
      placed.marks.push({ mark: drawing, x, y, size, textY: drawing.text ? (above ? y - beyond : y + beyond) : null })
    } else if (drawing.kind === 'segment') {
      const x2 = drawing.to === null ? scale.width : scale.x(drawing.to)
      // known at one bar alone: a stroke ending at it, so no time before it is drawn as held
      const x1 = drawing.from === drawing.to ? (x2 === null ? null : x2 - LEVEL_AT_PX) : scale.x(drawing.from)
      const y = scale.y(drawing.price)
      if (x1 === null || x2 === null || y === null) continue
      placed.segments.push({ segment: drawing, x1, x2, y })
    } else if (drawing.kind === 'time') {
      const x = scale.x(drawing.time)
      if (x !== null) placed.times.push({ time: drawing, x })
    } else if (drawing.kind === 'span') {
      // from the left edge of the bar it opened in to the right edge of the one it closed in — or to
      // that bar's left edge where it closed at its open, which is where the next period starts
      const from = scale.x(drawing.from)
      const to = scale.x(drawing.to)
      if (!lane || !lane.stripHeight || from === null || to === null) continue
      const half = scale.spacing / 2
      placed.spans.push({
        span: drawing, x1: from - half, x2: drawing.endsAtOpen ? to - half : to + half, y: lane.stripTop, height: lane.stripHeight,
      })
    } else if (drawing.kind === 'band') {
      // as a booking period's strip: from the left edge of its first bar to the right edge of its last
      const from = scale.x(drawing.from)
      const to = scale.x(drawing.to)
      if (from === null || to === null) continue
      const half = scale.spacing / 2
      const trough = drawing.trough === null ? null : scale.x(drawing.trough)
      placed.bands.push({
        band: drawing, x1: from - half, x2: to + half, bottom: lane ? lane.top : null,
        tag: lane && lane.markY !== null && trough !== null ? { x: trough, y: lane.markY } : null,
      })
    } else if (drawing.kind === 'lane-mark') {
      const x = scale.x(drawing.time)
      if (!lane || lane.markY === null || x === null) continue
      placed.laneMarks.push({ mark: drawing, x, y: lane.markY, size: Math.min(LANE_MARK_PX, markSize(scale.spacing)) })
    } else {
      const x1 = scale.x(drawing.from.time)
      const y1 = scale.y(drawing.from.price)
      const x2 = scale.x(drawing.to.time)
      const y2 = scale.y(drawing.to.price)
      if (x1 === null || y1 === null || x2 === null || y2 === null) continue
      placed.lines.push({ line: drawing, x1, y1, x2, y2 })
    }
  }
  standApart(placed.bands, scale.width)
  return placed
}

/**
 * Stands the ranks of one lane apart and inside the pane, in the order of their troughs: two troughs a
 * few bars apart printed one numeral over the other, and one at the first or last bar was cut in half
 * (operator, on screen 2026-12-30). A rank whose trough is out of view stays where it is, out of view.
 */
function standApart(bands: PlacedBand[], width: number): void {
  const tags = bands.flatMap(band => band.tag && band.tag.x >= -TAG_ROOM_PX && band.tag.x <= width + TAG_ROOM_PX ? [band.tag] : [])
    .sort((a, b) => a.x - b.x)
  let least = TAG_ROOM_PX / 2
  for (const tag of tags) {
    tag.x = Math.max(tag.x, least)
    least = tag.x + TAG_ROOM_PX
  }
  let most = width - TAG_ROOM_PX / 2
  for (const tag of [...tags].reverse()) {
    tag.x = Math.min(tag.x, most)
    most = tag.x - TAG_ROOM_PX
  }
}

/** The distance from a point to a stretch between two others. */
function distanceToStretch(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const length = dx * dx + dy * dy
  const along = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length))
  return Math.hypot(x - (x1 + along * dx), y - (y1 + along * dy))
}

/** What the pointer rests on: its id, how far it is, and whether it is a point (a mark) or a line. */
export interface DrawingHit {
  id: string
  distance: number
  point: boolean
}

/**
 * The drawing under the pointer, from the layer in front down — the order they are painted in,
 * reversed, so what is seen on top is what is found. Within a layer a mark wins over a line, the
 * way the library ranks a point over a stroke; the nearest of each kind is taken.
 */
export function hitDrawing(layers: readonly PlacedLayer[], x: number, y: number): DrawingHit | null {
  for (let index = layers.length - 1; index >= 0; index--) {
    const layer = layers[index]!
    let best: DrawingHit | null = null
    for (const placed of layer.marks) {
      const half = placed.size / 2 + 2
      const onShape = Math.abs(x - placed.x) <= half && Math.abs(y - placed.y) <= half
      const onText = placed.textY !== null && Math.abs(x - placed.x) <= MARK_TEXT_PX
        && Math.abs(y - placed.textY) <= MARK_TEXT_PX / 2 + 1
      if (!onShape && !onText) continue
      const distance = Math.hypot(x - placed.x, y - placed.y)
      if (!best || distance < best.distance) best = { id: placed.mark.id, distance, point: true }
    }
    for (const placed of layer.laneMarks) {
      const half = placed.size / 2 + 2
      if (Math.abs(x - placed.x) > half || Math.abs(y - placed.y) > half) continue
      const distance = Math.hypot(x - placed.x, y - placed.y)
      if (!best || distance < best.distance) best = { id: placed.mark.id, distance, point: true }
    }
    // a drawdown period is found at its rank alone: its fill covers the candles, and the pointer resting
    // anywhere on them would bring its card up
    for (const placed of layer.bands) {
      if (!placed.tag || Math.abs(x - placed.tag.x) > TAG_REACH_PX || Math.abs(y - placed.tag.y) > TAG_REACH_PX) continue
      const distance = Math.hypot(x - placed.tag.x, y - placed.tag.y)
      if (!best || distance < best.distance) best = { id: placed.band.id, distance, point: true }
    }
    if (best) return best
    for (const placed of layer.spans) {
      if (x < placed.x1 || x > placed.x2 || y < placed.y || y > placed.y + placed.height) continue
      best = { id: placed.span.id, distance: 0, point: false }
    }
    if (best) return best
    for (const placed of layer.lines) {
      const distance = distanceToStretch(x, y, placed.x1, placed.y1, placed.x2, placed.y2)
      if (distance <= HIT_TOLERANCE_PX && (!best || distance < best.distance)) {
        best = { id: placed.line.id, distance, point: false }
      }
    }
    for (const placed of layer.segments) {
      const distance = Math.abs(y - placed.y)
      const within = x >= Math.min(placed.x1, placed.x2) - HIT_TOLERANCE_PX
        && x <= Math.max(placed.x1, placed.x2) + HIT_TOLERANCE_PX
      if (within && distance <= HIT_TOLERANCE_PX && (!best || distance < best.distance)) {
        best = { id: placed.segment.id, distance, point: false }
      }
    }
    for (const placed of layer.times) {
      const distance = Math.abs(x - placed.x)
      if (distance <= HIT_TOLERANCE_PX && (!best || distance < best.distance)) {
        best = { id: placed.time.id, distance, point: false }
      }
    }
    if (best) return best
  }
  return null
}
