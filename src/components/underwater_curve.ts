import type {
  AutoscaleInfo, IChartApiBase, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive,
  Logical, PrimitiveHoveredItem, SeriesAttachedParameter, SeriesType, Time,
} from 'lightweight-charts'
import { MARK_TEXT_PX } from '@/components/chart_geometry'
import { barOf } from '@/components/runs/run_chart_marks'
import type { UnderwaterSample, UnderwaterTrough } from '@/types/run_chart_types'

/** The canvas target the library hands a renderer — taken from its own signature, not a second import. */
type CanvasTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]

/** How faint the stretch under water is filled, at full strength — the curve over it reads first. */
const UNDERWATER_FILL = 0.15
/** A trough's ring, and how far from its middle the pointer still finds it. */
const TROUGH_RADIUS = 3
const TROUGH_REACH = 10
/**
 * The least depth the pane's scale reaches, in percent: a stretch in view where the account stood at
 * its peak keeps a scale from 0 down, where the library would centre one on 0 and print a negative
 * drawdown above it.
 */
const SCALE_FLOOR = 0.01

/** What the curve is placed by: the middle of a bar by its open, a value's height, a bar's width. */
export interface UnderwaterScale {
  x: (time: number) => number | null
  y: (value: number) => number | null
  spacing: number
}

/** A stretch of the curve in the pane's pixels, unbroken by a missing value. */
export type CurveRun = [number, number][]

export interface PlacedTrough {
  trough: UnderwaterTrough
  x: number
  y: number
}

/** The inks the curve is painted in, and the strength the Layers panel sets. */
export interface UnderwaterInks {
  /** The negative polarity's colour: the account below its peak. */
  colour: string
  /** The surface a trough's ring is filled with. */
  surface: string
  opacity: number
}

/**
 * Where an instant stands across the chart: inside the bar it fell in, as far into it as it lies into
 * the bar's period — never a point of the time scale of its own, so a frame a minute apart parts no
 * candle on a coarser timeframe. The middle of its bar where the period is unknown; null before the
 * first bar, past the last bar's period, or off the scale.
 */
export function instantX(at: number, barTimes: number[], barSeconds: number | null, scale: UnderwaterScale): number | null {
  const open = barOf(barTimes, at)
  if (open === null) return null
  const middle = scale.x(open)
  if (middle === null) return null
  if (!barSeconds) return middle
  if (open === barTimes.at(-1) && at >= open + barSeconds) return null
  const into = Math.min(1, Math.max(0, (at - open) / barSeconds))
  return middle + (into - 0.5) * scale.spacing
}

/**
 * The index of the first sample at or after an instant — strictly after it where `after` says so —
 * and the samples' length where none is.
 */
function firstFrom(samples: readonly UnderwaterSample[], at: number, after = false): number {
  let low = 0
  let high = samples.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (samples[middle]!.at < at || (after && samples[middle]!.at === at)) low = middle + 1
    else high = middle
  }
  return low
}

/** The samples of a stretch, and one on either side of it, so the curve runs on out of view. */
export function inView(samples: readonly UnderwaterSample[], from: number, to: number): UnderwaterSample[] {
  return samples.slice(Math.max(0, firstFrom(samples, from) - 1), Math.min(samples.length, firstFrom(samples, to) + 1))
}

/** The curve in the pane's pixels: its samples joined, broken where a value is null or has no place. */
export function placeCurve(
  samples: readonly UnderwaterSample[], barTimes: number[], barSeconds: number | null, scale: UnderwaterScale,
): CurveRun[] {
  const runs: CurveRun[] = []
  let run: CurveRun = []
  for (const sample of samples) {
    const x = instantX(sample.at, barTimes, barSeconds, scale)
    const y = sample.value === null ? null : scale.y(sample.value)
    if (x === null || y === null) {
      if (run.length) runs.push(run)
      run = []
      continue
    }
    run.push([x, y])
  }
  if (run.length) runs.push(run)
  return runs
}

/** The troughs in the pane's pixels, each at its instant and its depth — one without a place is left out. */
export function placeTroughs(
  troughs: readonly UnderwaterTrough[], barTimes: number[], barSeconds: number | null, scale: UnderwaterScale,
): PlacedTrough[] {
  return troughs.flatMap(trough => {
    const x = instantX(trough.at, barTimes, barSeconds, scale)
    const y = scale.y(trough.depth)
    return x === null || y === null ? [] : [{ trough, x, y }]
  })
}

/**
 * The depths a stretch reaches, from 0 down to the deepest sample or trough in it — what the pane's
 * scale is fitted to. A stretch that never fell reaches `SCALE_FLOOR`.
 */
export function depthRange(
  samples: readonly UnderwaterSample[], troughs: readonly UnderwaterTrough[], from: number, to: number,
): { minValue: number, maxValue: number } {
  let deepest = SCALE_FLOOR
  for (let index = firstFrom(samples, from); index < samples.length && samples[index]!.at < to; index++) {
    const value = samples[index]!.value
    if (value !== null && value > deepest) deepest = value
  }
  for (const trough of troughs) {
    if (trough.at >= from && trough.at < to && trough.depth > deepest) deepest = trough.depth
  }
  return { minValue: 0, maxValue: deepest }
}

/**
 * Whether any sample carries a reading. A frame recorded before contract 67, or served by a server
 * older than it, has no `account_drawdown_pct`, so its sample reads null: frames of nulls draw no
 * curve, and the pane gives its room up rather than stand empty.
 */
export function readsAny(samples: readonly UnderwaterSample[]): boolean {
  return samples.some(sample => sample.value !== null)
}

/**
 * The reading a bar shows in its pane's legend: the last sample inside it — its close, the way a
 * candle's is. Null where no frame fell in the bar, or its value is null; a bar whose period is not
 * known takes only a sample at its open.
 */
export function readingOf(samples: readonly UnderwaterSample[], open: number, barSeconds: number | null): number | null {
  const end = barSeconds ? firstFrom(samples, open + barSeconds) : firstFrom(samples, open, true)
  const last = samples[end - 1]
  return last && last.at >= open ? last.value : null
}

/**
 * The underwater curve (viewer#65), painted by one series primitive in a pane of its own: each state
 * frame's `account_drawdown_pct` at its own instant within its candle, joined, the stretch under it
 * faint — and the troughs of the deepest drawdown periods as rings with their rank, at their own depth,
 * never spliced into the curve. The frames are samples; the troughs were measured at every tick, so
 * a trough may stand below the curve beside it, and that is the honest picture.
 *
 * It is attached to a series that carries, at each bar's open, the reading of the last frame inside
 * it, and draws nothing: the library draws a pane only for a series, and its crosshair's magnet snaps
 * to that series — so the crosshair reads the bar's drawdown on the pane's scale, as the legend does,
 * where a series at 0 pulled it to the top. The scale is inverted, so the curve runs down from 0.
 */
export class UnderwaterCurve implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private _samples: UnderwaterSample[] = []
  private _troughs: UnderwaterTrough[] = []
  private _barTimes: number[] = []
  private _barSeconds: number | null = null
  private _inks: UnderwaterInks = { colour: 'transparent', surface: 'transparent', opacity: 1 }
  private _font = `${MARK_TEXT_PX}px sans-serif`
  /** The troughs as last painted — what the hit test finds. */
  private _placed: PlacedTrough[] = []
  // the library caches by the array it is handed, so the same one is handed every time
  private readonly _views: readonly IPrimitivePaneView[]

  constructor() {
    const renderer: IPrimitivePaneRenderer = { draw: target => this._draw(target) }
    this._views = [{ zOrder: () => 'normal', renderer: () => renderer }]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this._chart = param.chart
    this._series = param.series
    this._requestUpdate = param.requestUpdate
    this._font = `${MARK_TEXT_PX}px ${param.chart.options().layout.fontFamily}`
  }

  detached(): void {
    this._chart = null
    this._series = null
    this._requestUpdate = null
    this._placed = []
  }

  /** What is drawn: the samples and troughs, the bars they stand in, and a bar's length in seconds. */
  setData(samples: UnderwaterSample[], troughs: UnderwaterTrough[], barTimes: number[], barSeconds: number | null): void {
    this._samples = samples
    this._troughs = troughs
    this._barTimes = barTimes
    this._barSeconds = barSeconds
    this._requestUpdate?.()
  }

  setInks(inks: UnderwaterInks): void {
    this._inks = inks
    this._requestUpdate?.()
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._views
  }

  /**
   * The pane's scale, fitted to the bars in view: from 0 to the deepest sample or trough among them.
   * Read off the time scale, not the series: a bar with no frame holds no value there.
   */
  autoscaleInfo(): AutoscaleInfo | null {
    const chart = this._chart
    if (!chart || (!this._samples.length && !this._troughs.length)) return null
    const visible = chart.timeScale().getVisibleRange()
    if (!visible) return null
    const to = (visible.to as number) + (this._barSeconds ?? 1)
    return { priceRange: depthRange(this._samples, this._troughs, visible.from as number, to) }
  }

  /** A trough under the pointer, its id reported as `hoveredInfo.objectId` — its band's, with its card. */
  hitTest(x: number, y: number): PrimitiveHoveredItem | null {
    let hit: { placed: PlacedTrough, distance: number } | null = null
    for (const placed of this._placed) {
      const distance = Math.hypot(placed.x - x, placed.y - y)
      if (distance <= TROUGH_REACH && (!hit || distance < hit.distance)) hit = { placed, distance }
    }
    if (!hit) return null
    return { externalId: hit.placed.trough.id, zOrder: 'top', distance: hit.distance, hitTestPriority: 2, itemType: 'marker' }
  }

  private _draw(target: CanvasTarget): void {
    const chart = this._chart
    const series = this._series
    if (!chart || !series) return
    const timeScale = chart.timeScale()
    const visible = timeScale.getVisibleRange()
    const zero = series.priceToCoordinate(0)
    // the bar spacing exactly, from two neighbouring places: the plot's width over the logical range in
    // view is close but not equal, and a frame at a bar's end then missed the next bar's start, a step
    // in the curve at every bar on a coarse timeframe
    const first = timeScale.logicalToCoordinate(0 as Logical)
    const next = timeScale.logicalToCoordinate(1 as Logical)
    if (!visible || zero === null || first === null || next === null || next <= first) return
    const scale: UnderwaterScale = {
      x: time => timeScale.timeToCoordinate(time as Time),
      y: value => series.priceToCoordinate(value),
      spacing: next - first,
    }
    const to = (visible.to as number) + (this._barSeconds ?? 1)
    const runs = placeCurve(inView(this._samples, visible.from as number, to), this._barTimes, this._barSeconds, scale)
    this._placed = placeTroughs(this._troughs, this._barTimes, this._barSeconds, scale)
    const { colour, surface, opacity } = this._inks
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      context.save()
      context.fillStyle = colour
      context.strokeStyle = colour
      context.lineWidth = 1
      for (const run of runs) {
        context.globalAlpha = opacity * UNDERWATER_FILL
        context.beginPath()
        context.moveTo(run[0]![0], zero)
        for (const [x, y] of run) context.lineTo(x, y)
        context.lineTo(run.at(-1)![0], zero)
        context.closePath()
        context.fill()
        context.globalAlpha = opacity
        context.beginPath()
        run.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y))
        // a lone sample between two gaps is a dot, which a path of one point does not draw
        if (run.length === 1) context.arc(run[0]![0], run[0]![1], 1, 0, Math.PI * 2)
        context.stroke()
      }
      // a trough: a ring at its depth, its rank beside it in the same colour — a colour never travels
      // alone. Beside, not beneath: the deepest stands at the foot of the pane; to its left where the
      // pane ends, as a trough still open at the last bar does
      context.globalAlpha = opacity
      context.font = this._font
      context.textBaseline = 'middle'
      for (const placed of this._placed) {
        context.beginPath()
        context.arc(placed.x, placed.y, TROUGH_RADIUS, 0, Math.PI * 2)
        context.fillStyle = surface
        context.fill()
        context.stroke()
        context.fillStyle = colour
        const aside = TROUGH_RADIUS + 2
        const cut = placed.x + aside + context.measureText(placed.trough.label).width > mediaSize.width
        context.textAlign = cut ? 'right' : 'left'
        context.fillText(placed.trough.label, placed.x + (cut ? -aside : aside), placed.y)
      }
      context.restore()
    })
  }
}
