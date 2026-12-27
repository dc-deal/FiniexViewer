import { describe, it, expect } from 'vitest'
import {
  depthRange, inView, instantX, placeCurve, placeTroughs, readingOf, readsAny, type UnderwaterScale,
} from '@/components/underwater_curve'
import type { UnderwaterSample, UnderwaterTrough } from '@/types/run_chart_types'

const T0 = Date.parse('2025-10-10T06:00:00Z') / 1000
const M5 = 300

/** Five-minute bars from `T0`, each a bar 10 px wide whose middle stands at 10 px per bar. */
const BARS = [T0, T0 + M5, T0 + 2 * M5]
const SCALE: UnderwaterScale = {
  x: time => (BARS.includes(time) ? 10 + BARS.indexOf(time) * 10 : null),
  y: value => 100 * value,
  spacing: 10,
}

function sample(at: number, value: number | null): UnderwaterSample {
  return { at, value }
}

function trough(fields: Partial<UnderwaterTrough>): UnderwaterTrough {
  return { id: 'drawdown|u|1', at: T0, depth: 0.1, label: '1', card: { title: '1', details: [] }, ...fields }
}

/**
 * The underwater curve (viewer#65): each state frame at its own instant within its candle, never a
 * point of the time scale — so a frame a minute apart parts no candle on a coarser timeframe.
 */
describe('underwater_curve', () => {
  it('stands an instant inside the bar it fell in, as far into it as it lies into the bar\'s period', () => {
    // a bar's middle at 10 px, its period from 5 px to 15 px
    expect(instantX(T0, BARS, M5, SCALE)).toBe(5)
    expect(instantX(T0 + 75, BARS, M5, SCALE)).toBe(7.5)
    expect(instantX(T0 + M5 + 150, BARS, M5, SCALE)).toBe(20)
    // the period unknown: the middle of its bar
    expect(instantX(T0 + 75, BARS, null, SCALE)).toBe(10)
  })

  it('places nothing before the first bar or past the last bar\'s period', () => {
    expect(instantX(T0 - 1, BARS, M5, SCALE)).toBeNull()
    expect(instantX(T0 + 3 * M5, BARS, M5, SCALE)).toBeNull()
    expect(instantX(T0 + 3 * M5 - 1, BARS, M5, SCALE)).not.toBeNull()
  })

  it('joins the samples into one curve, broken where a value is null or has no place', () => {
    const runs = placeCurve([
      sample(T0, 0), sample(T0 + 75, 0.125), sample(T0 + 120, null), sample(T0 + M5, 0.25), sample(T0 + 4 * M5, 0.5),
    ], BARS, M5, SCALE)
    expect(runs).toEqual([[[5, 0], [7.5, 12.5]], [[15, 25]]])
    expect(placeCurve([], BARS, M5, SCALE)).toEqual([])
  })

  it('reads the samples of a stretch with one on either side, so the curve runs on out of view', () => {
    const samples = [0, 1, 2, 3, 4, 5].map(minute => sample(T0 + minute * 60, minute))
    expect(inView(samples, T0 + 120, T0 + 240).map(entry => entry.value)).toEqual([1, 2, 3, 4])
    expect(inView(samples, T0 - 600, T0 + 30).map(entry => entry.value)).toEqual([0, 1])
    expect(inView(samples, T0 + 3600, T0 + 7200)).toEqual([samples[5]])
  })

  /** A trough was measured at every tick: it stands at its own depth, never on the curve. */
  it('places each trough at its instant and its depth, and leaves out one with no place', () => {
    const placed = placeTroughs([trough({ at: T0 + M5 + 75, depth: 0.375 }), trough({ at: T0 - 60 })], BARS, M5, SCALE)
    expect(placed.map(({ x, y }) => [x, y])).toEqual([[17.5, 37.5]])
  })

  it('fits the scale from 0 to the deepest sample or trough of the stretch, and keeps a floor where it never fell', () => {
    const samples = [sample(T0, 0.03), sample(T0 + 60, null), sample(T0 + M5, 0.08), sample(T0 + 2 * M5, 0.5)]
    expect(depthRange(samples, [], T0, T0 + 2 * M5)).toEqual({ minValue: 0, maxValue: 0.08 })
    expect(depthRange(samples, [trough({ at: T0 + 60, depth: 0.2 })], T0, T0 + M5)).toEqual({ minValue: 0, maxValue: 0.2 })
    expect(depthRange([sample(T0, 0)], [], T0, T0 + M5)).toEqual({ minValue: 0, maxValue: 0.01 })
  })

  it('reads a bar\'s legend from the last sample inside it, and none where no frame fell in it', () => {
    const samples = [sample(T0 + 60, 0.01), sample(T0 + 240, 0.04), sample(T0 + M5, 0.05), sample(T0 + 2 * M5 + 60, null)]
    expect(readingOf(samples, T0, M5)).toBe(0.04)
    expect(readingOf(samples, T0 + M5, M5)).toBe(0.05)
    expect(readingOf(samples, T0 + 2 * M5, M5)).toBeNull()
    expect(readingOf(samples, T0 + 3 * M5, M5)).toBeNull()
    // the period unknown: only a sample at the bar's open
    expect(readingOf(samples, T0 + M5, null)).toBe(0.05)
    expect(readingOf(samples, T0, null)).toBeNull()
  })

  /** Frames recorded before contract 67, or served by an older server, carry no drawdown: nothing to draw. */
  it('says whether any sample carries a reading', () => {
    expect(readsAny([sample(T0, null), sample(T0 + 60, 0)])).toBe(true)
    expect(readsAny([sample(T0, null), sample(T0 + 60, null)])).toBe(false)
    expect(readsAny([])).toBe(false)
  })
})
