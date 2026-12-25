/**
 * A session's account below its peak (viewer#65), built from the session that draws: its frames spread
 * evenly over its own timeline, each carrying a drawdown of five dips, and a portfolio row naming those
 * five as its deepest periods — so the curve and its troughs agree, as the backend's do. The captured
 * session never fell below its peak, so every captured frame reads 0.
 */

/** Where a dip starts and how long it lasts, as fractions of the timeline, and how deep it falls in %. */
const DIPS = [
  { at: 0.06, length: 0.10, depth: 0.12 },
  { at: 0.20, length: 0.16, depth: 0.35 },
  { at: 0.42, length: 0.07, depth: 0.08 },
  { at: 0.55, length: 0.22, depth: 0.6 },
  { at: 0.83, length: 0.11, depth: 0.2 },
]

/** The peak every dip falls from. */
const PEAK = 10_000

/** The drawdown at a fraction of the timeline: a smooth dip inside each, nothing between them. */
function depthAt(fraction: number): number {
  const dip = DIPS.find(entry => fraction >= entry.at && fraction <= entry.at + entry.length)
  return dip ? dip.depth * Math.sin(Math.PI * (fraction - dip.at) / dip.length) ** 2 : 0
}

const instant = (first: number, last: number, fraction: number) => new Date(first + (last - first) * fraction).toISOString()

/** `count` frames from the captured first one, spread from `first` to `last` (ISO instants). */
export function drawdownFrames(template: Record<string, unknown>, first: string, last: string, count: number): Record<string, unknown>[] {
  const from = Date.parse(first)
  const to = Date.parse(last)
  return Array.from({ length: count }, (_, index) => {
    const fraction = count > 1 ? index / (count - 1) : 0
    const value = depthAt(fraction)
    return {
      ...template,
      record_no: index + 1,
      frame_time: instant(from, to, fraction),
      account_drawdown_pct: value,
      equity: PEAK * (1 - value / 100),
    }
  })
}

/** A portfolio row for `unit` from a captured one, its five periods the dips, deepest first. */
export function drawdownUnit(template: Record<string, unknown>, unit: string, currency: string, first: string, last: string): Record<string, unknown> {
  const from = Date.parse(first)
  const to = Date.parse(last)
  const seconds = (fraction: number) => (to - from) * fraction / 1000
  const periods = [...DIPS].sort((a, b) => b.depth - a.depth).map((dip, index) => ({
    rank: index + 1,
    peak: PEAK,
    depth: PEAK * dip.depth / 100,
    depth_pct: dip.depth,
    started_at: instant(from, to, dip.at),
    trough_at: instant(from, to, dip.at + dip.length / 2),
    recovered_at: instant(from, to, dip.at + dip.length),
    to_trough_s: seconds(dip.length / 2),
    duration_s: seconds(dip.length),
  }))
  return {
    ...template,
    name: unit,
    currency,
    account_max_drawdown: periods[0]!.depth,
    account_max_dd_pct: periods[0]!.depth_pct,
    drawdown_started_at: first,
    account_drawdown_periods: periods,
  }
}
