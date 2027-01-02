import { describe, it, expect, vi } from 'vitest'
import { ChartDrawingHost, paintLayer, type DrawingColours } from '@/components/chart_drawing_host'
import { laneBox, placeLayer, type BarRange } from '@/components/chart_geometry'
import type { ChartLayer } from '@/types/chart_drawing_types'
import type { ChartMark } from '@/types/run_chart_types'

/**
 * The chart's own drawings, painted by one series primitive. The library is replaced by the few
 * calls the host makes — a bar's time to x, a price to y, the bars in view — and the canvas by a
 * context that records what it was told to draw: jsdom has no canvas, and what is painted is a
 * sequence of calls, which a recording can be asked about.
 */

const COLOURS: DrawingColours = {
  roles: { positive: '#0a0', negative: '#a00', flat: '#888', mixed: '#888', entry: '#fff', annotation: '#f0f', warning: '#fa0', order: '#999' },
  surface: '#111',
  ink: '#eee',
}
const BARS = new Map<number, BarRange>([[1, { high: 300, low: 200 }], [2, { high: 310, low: 210 }]])

function mark(fields: Partial<ChartMark>): ChartMark {
  return {
    kind: 'marker', time: 1, at: 1, position: 'aboveBar', shape: 'circle', role: 'positive', text: '+', focused: false,
    id: 'exit|a', card: { title: 'a', details: [] }, line: { label: 'a', value: '' },
    ...fields,
  }
}

const LAYERS: ChartLayer[] = [
  {
    id: 'levels',
    drawings: [{
      kind: 'segment', id: 'level|SL|a', from: 1, to: 2, price: 250, label: 'SL', role: 'negative', focused: true,
      card: { title: 'Stop loss · a', details: [] },
    }, {
      // another position's stop, drawn where the reader asks for every position's levels
      kind: 'segment', id: 'level|SL|b', from: 1, to: 2, price: 220, label: 'SL', role: 'negative', focused: false,
      card: { title: 'Stop loss · b', details: [] },
    }],
  },
  { id: 'trades', drawings: [mark({}), mark({ id: 'entry|a', shape: 'arrowUp', position: 'belowBar', role: 'entry', text: '' })] },
]

/** A library that places bar `t` at x = 10·t and price `p` at y = 500 − p, ten bars in view on 800 px, a pane 400 px tall. */
function attachTo(host: ChartDrawingHost): { requestUpdate: ReturnType<typeof vi.fn> } {
  const requestUpdate = vi.fn()
  const timeScale = {
    timeToCoordinate: (time: number) => time * 10,
    getVisibleLogicalRange: () => ({ from: 0, to: 10 }),
    width: () => 800,
  }
  const chart = {
    timeScale: () => timeScale, options: () => ({ layout: { fontFamily: 'Probe Sans' } }), paneSize: () => ({ width: 800, height: 400 }),
  }
  const series = { priceToCoordinate: (price: number) => 500 - price, priceFormatter: () => ({ format: (price: number) => price.toFixed(2) }) }
  host.attached({ chart, series, requestUpdate } as never)
  return { requestUpdate }
}

/** A canvas context that records the calls a painting made. */
function recordingContext(): { context: CanvasRenderingContext2D, calls: string[] } {
  const calls: string[] = []
  const record = (name: string) => (...args: unknown[]) => { calls.push(`${name}(${args.join(',')})`) }
  // a word six pixels a letter, so the painter can tell where one would cover another
  const measureText = (text: string) => ({ width: text.length * 6 })
  const context = new Proxy({ measureText } as Record<string, unknown>, {
    get: (target, name: string) => target[name] ?? record(name),
    set: (target, name: string, value) => { calls.push(`${name}=${value}`); target[name] = value; return true },
  })
  return { context: context as unknown as CanvasRenderingContext2D, calls }
}

describe('ChartDrawingHost', () => {
  it('asks the library to draw again whenever it is handed something to draw', () => {
    const host = new ChartDrawingHost()
    const { requestUpdate } = attachTo(host)
    host.setDrawings(LAYERS, BARS, COLOURS)
    expect(requestUpdate).toHaveBeenCalledTimes(1)
  })

  /**
   * The library caches by the array it is handed, so the host hands the same one every time — in the
   * stage in front of every series of its pane: the candles, and a worker's series on them.
   */
  it('hands the library one pane view, the same array every time, in front of every series', () => {
    const host = new ChartDrawingHost()
    expect(host.paneViews()).toBe(host.paneViews())
    expect(host.paneViews()[0]!.zOrder!()).toBe('top')
  })

  it('answers a hit with the drawing\'s id, a mark ranked as a point above a stroke', () => {
    const host = new ChartDrawingHost()
    attachTo(host)
    host.setDrawings(LAYERS, BARS, COLOURS)
    // the level at price 250 stands at y 250, from x 10 to 20
    expect(host.hitTest(15, 250)).toMatchObject({ externalId: 'level|SL|a', zOrder: 'top', hitTestPriority: 1 })
    const placed = placeLayer(LAYERS[1]!, BARS, { x: time => time * 10, y: price => 500 - price, spacing: 80, width: 800 })
    const exit = placed.marks.find(entry => entry.mark.id === 'exit|a')!
    expect(host.hitTest(exit.x, exit.y)).toMatchObject({ externalId: 'exit|a', hitTestPriority: 2, itemType: 'marker' })
    expect(host.hitTest(700, 20)).toBeNull()
  })

  /** Every position's levels would bury the axis in tags: only the position looked at puts its prices there. */
  it('puts the price of each level of the position looked at on the axis, in the colour of its role', () => {
    const host = new ChartDrawingHost()
    attachTo(host)
    host.setDrawings(LAYERS, BARS, COLOURS)
    const labels = host.priceAxisViews()
    expect(labels).toHaveLength(1)
    expect([labels[0]!.text(), labels[0]!.coordinate(), labels[0]!.backColor(), labels[0]!.textColor()])
      .toEqual(['250.00', 250, '#a00', '#111'])
  })

  /** A layer set fainter is painted at its share, whole; a layer as it is, at full strength. */
  it('paints a layer at the opacity it was given, and leaves the others at full strength', () => {
    const scale = { x: (time: number) => time * 10, y: (price: number) => 500 - price, spacing: 80, width: 800 }
    const faint = recordingContext()
    paintLayer(faint.context, placeLayer({ ...LAYERS[1]!, opacity: 0.4 }, BARS, scale), COLOURS, '10px Probe Sans', 400)
    expect(faint.calls).toContain('globalAlpha=0.4')
    const plain = recordingContext()
    paintLayer(plain.context, placeLayer(LAYERS[1]!, BARS, scale), COLOURS, '10px Probe Sans', 400)
    expect(plain.calls.some(call => call.startsWith('globalAlpha='))).toBe(false)
  })

  /**
   * Room beyond the candles for the marks, and the levels of the position looked at inside the scale
   * — a stop beyond the candles was drawn where nobody saw it. Another position's level does not
   * stretch the scale.
   */
  it('asks the price scale for room for its marks and for the levels looked at, and for nothing without them', () => {
    const host = new ChartDrawingHost()
    attachTo(host)
    host.setDrawings(LAYERS, BARS, COLOURS)
    const room = host.autoscaleInfo()!
    expect(room.priceRange).toEqual({ minValue: 250, maxValue: 250 })
    expect(room.margins!.above).toBeGreaterThan(0)
    expect(room.margins!.below).toBeGreaterThan(0)
    host.setDrawings([LAYERS[1]!], BARS, COLOURS)
    expect(host.autoscaleInfo()!.priceRange).toBeNull()
    host.setDrawings([], BARS, COLOURS)
    expect(host.autoscaleInfo()).toBeNull()
  })

  /**
   * A layer switched off is neither painted nor hit nor on the axis, and its marks keep their room:
   * switching the trades off once stretched the candles to the room they had left. A hidden level
   * stops widening the scale, since nobody is looking at it.
   */
  it('keeps the room of a hidden layer\'s marks, and paints, hits and labels nothing of it', () => {
    const host = new ChartDrawingHost()
    attachTo(host)
    host.setDrawings(LAYERS, BARS, COLOURS)
    const shown = host.autoscaleInfo()!.margins
    host.setDrawings(LAYERS.map(layer => ({ ...layer, hidden: true })), BARS, COLOURS)
    expect(host.autoscaleInfo()!.margins).toEqual(shown)
    expect(host.autoscaleInfo()!.priceRange).toBeNull()
    expect(host.priceAxisViews()).toHaveLength(0)
    expect(host.hitTest(15, 250)).toBeNull()
    const { context, calls } = recordingContext()
    host.paneViews()[0]!.renderer()!.draw({ useMediaCoordinateSpace: (paint: (scope: { context: CanvasRenderingContext2D }) => void) => paint({ context }) } as never)
    expect(calls.filter(call => call.startsWith('fill(') || call.startsWith('stroke('))).toEqual([])
  })

  /** A level is a dashed rule with its word; a mark its shape and its sign beyond it, in one colour. */
  it('paints a level dashed with its word, and a mark with its sign in the colour of its role', () => {
    const placed = LAYERS.map(layer => placeLayer(layer, BARS, { x: time => time * 10, y: price => 500 - price, spacing: 80, width: 800 }))
    const { context, calls } = recordingContext()
    for (const layer of placed) paintLayer(context, layer, COLOURS, '10px Probe Sans', 400)
    expect(calls).toContain('setLineDash(4,3)')
    expect(calls.some(call => call.startsWith('fillText(SL,'))).toBe(true)
    expect(calls).toContain('strokeStyle=#a00')
    // the exit's circle and its sign, in the gain colour; the entry's arrow in plain ink
    expect(calls.some(call => call.startsWith('arc('))).toBe(true)
    expect(calls.some(call => call.startsWith('fillText(+,'))).toBe(true)
    expect(calls).toContain('fillStyle=#0a0')
    expect(calls).toContain('fillStyle=#fff')
  })

  /** A resting order is dotted, told from a level by its form; a stretch without a word paints none. */
  it('paints a resting order dotted in its role, and no word where it carries none', () => {
    const orders: ChartLayer = {
      id: 'resting-orders',
      drawings: [{
        kind: 'segment', id: 'order|u|1|0', from: 1, to: 2, price: 250, label: 'limit · open long', role: 'order',
        stroke: 'dotted', focused: false, card: { title: 'Resting order', details: [] },
      }, {
        kind: 'segment', id: 'order|u|1|1', from: 2, to: null, price: 240, label: '', role: 'order',
        stroke: 'dotted', focused: false, card: { title: 'Resting order', details: [] },
      }],
    }
    const placed = placeLayer(orders, BARS, { x: time => time * 10, y: price => 500 - price, spacing: 80, width: 800 })
    const { context, calls } = recordingContext()
    paintLayer(context, placed, COLOURS, '10px Probe Sans', 400)
    expect(calls).toContain('setLineDash(1,2)')
    expect(calls).not.toContain('setLineDash(4,3)')
    expect(calls).toContain('strokeStyle=#999')
    expect(calls.filter(call => call.startsWith('fillText('))).toEqual([expect.stringMatching(/^fillText\(limit · open long,/)])
  })

  /**
   * Orders placed close together: a word goes below its stroke where another word or another order's
   * stroke takes the room above it, and is left out where there is room for neither.
   */
  it('moves a word below its stroke where the room above is taken, and paints every stroke', () => {
    const order = (id: string, price: number) => ({
      kind: 'segment' as const, id, from: 1, to: 1, price, label: 'limit · open long', role: 'order' as const,
      stroke: 'dotted' as const, focused: false, card: { title: 'Resting order', details: [] },
    })
    const paint = (...prices: number[]) => {
      const placed = placeLayer({ id: 'resting-orders', drawings: prices.map((price, index) => order(`${index}`, price)) }, BARS,
        { x: time => time * 10, y: price => 500 - price, spacing: 80, width: 800 })
      const { context, calls } = recordingContext()
      paintLayer(context, placed, COLOURS, '10px Probe Sans', 400)
      expect(calls.filter(call => call.startsWith('stroke('))).toHaveLength(prices.length)
      // the bottom of each word, against strokes at 500 − price
      return calls.filter(call => call.startsWith('fillText(')).map(call => Number(call.slice(0, -1).split(',').pop()))
    }
    // far apart: each above its own stroke
    expect(paint(250, 200)).toEqual([248, 298])
    // the first order's stroke, at 250, would run through the second's word: that one goes below
    const [above, below] = paint(250, 240)
    expect(above).toBe(248)
    expect(below).toBeGreaterThan(260)
    // three on one price: one above, one below, and no room for the last
    expect(paint(250, 250, 250)).toHaveLength(2)
  })

  /**
   * The trades' signs switched off: no text is painted, and its room stays, so the switch rescales
   * nothing — emptied, the text gave its room up and the chart moved (operator, on screen 2026-10-28).
   */
  it('keeps the room of a hidden text, and paints none of it', () => {
    const host = new ChartDrawingHost()
    attachTo(host)
    host.setDrawings(LAYERS, BARS, COLOURS)
    const signed = host.autoscaleInfo()!.margins
    const quiet = LAYERS.map(layer => ({
      ...layer,
      drawings: layer.drawings.map(drawing => drawing.kind === 'marker' ? { ...drawing, textHidden: true } : drawing),
    }))
    host.setDrawings(quiet, BARS, COLOURS)
    expect(host.autoscaleInfo()!.margins).toEqual(signed)
    const placed = quiet.map(layer => placeLayer(layer, BARS, { x: time => time * 10, y: price => 500 - price, spacing: 80, width: 800 }))
    const { context, calls } = recordingContext()
    for (const layer of placed) paintLayer(context, layer, COLOURS, '10px Probe Sans', 400)
    expect(calls.some(call => call.startsWith('fillText(+,'))).toBe(false)
  })

  /** A moment stands over the whole height of the pane, dashed: the role's second channel beside its hue. */
  it('paints a moment dashed over the height of the pane, in its role', () => {
    const scale = { x: (time: number) => time * 10, y: (price: number) => 500 - price, spacing: 10, width: 800 }
    const placed = placeLayer({
      id: 'state-frame',
      drawings: [{ kind: 'time', id: 'state-frame', time: 2, role: 'annotation', card: { title: 'a', details: [] } }],
    }, BARS, scale)
    const { context, calls } = recordingContext()
    paintLayer(context, placed, COLOURS, '10px Probe Sans', 400)
    expect(calls).toContain('strokeStyle=#f0f')
    expect(calls).toContain('setLineDash(4,3)')
    expect(calls).toContain('moveTo(20,0)')
    expect(calls).toContain('lineTo(20,400)')
  })
  /**
   * The time lane (viewer#41, section D): the price scale leaves the bottom of the pane free for it, a
   * hidden layer's lane too, and a booking period under the pointer runs its bounds through the candles.
   */
  describe('the time lane', () => {
    const PERIODS: ChartLayer = {
      id: 'periods',
      drawings: [{
        kind: 'span', id: 'period|u|1', from: 1, to: 2, endsAtOpen: false, label: '+', role: 'positive',
        card: { title: 'u · booking period 1', details: [] },
      }],
    }
    const REFUSALS: ChartLayer = {
      id: 'refusals',
      drawings: [{
        kind: 'lane-mark', id: 'order|u|1', time: 2, at: 2, shape: 'cross', text: '×3', role: 'warning',
        card: { title: '3 orders refused', details: [] },
      }],
    }
    const DRAWDOWNS: ChartLayer = {
      id: 'drawdown-periods',
      drawings: [{
        kind: 'band', id: 'drawdown|u|1', from: 1, to: 2, trough: 2, label: '1', role: 'negative',
        card: { title: 'Drawdown period 1', details: [] },
      }],
    }

    it('leaves the lane free below the candles, for a hidden layer as well, and finds a period in it', () => {
      const host = new ChartDrawingHost()
      attachTo(host)
      host.setDrawings([{ ...PERIODS, hidden: true }], BARS, COLOURS)
      const lane = laneBox(400, { strip: true, marks: false })!
      expect(host.autoscaleInfo()!.margins!.below).toBe(lane.height)
      host.setDrawings([PERIODS, REFUSALS], BARS, COLOURS)
      expect(host.autoscaleInfo()!.margins!.below).toBe(laneBox(400, { strip: true, marks: true })!.height)
      expect(host.hitTest(15, lane.stripTop + 2)).toMatchObject({ externalId: 'period|u|1' })
    })

    /** An empty row between the volume and the strip read as a fault (operator, 2026-12-30). */
    it('gives the row of the marks up once no layer shown draws in it, and keeps the strip\'s', () => {
      const host = new ChartDrawingHost()
      attachTo(host)
      const strip = laneBox(400, { strip: true, marks: false })!.height
      host.setDrawings([PERIODS, { ...DRAWDOWNS, hidden: true }], BARS, COLOURS)
      expect(host.autoscaleInfo()!.margins!.below).toBe(strip)
      host.setDrawings([PERIODS, { ...DRAWDOWNS, hidden: true }, REFUSALS], BARS, COLOURS)
      expect(host.autoscaleInfo()!.margins!.below).toBeGreaterThan(strip)
    })

    /** The volume stands on a scale of its own, which the room asked of the candles' scale does not reach. */
    it('tells the share of the pane the lane takes each time it changes, and only then', () => {
      const host = new ChartDrawingHost()
      const shares: number[] = []
      host.onLaneShare(share => shares.push(share))
      attachTo(host)
      host.setDrawings([PERIODS], BARS, COLOURS)
      host.updateAllViews()
      host.setDrawings([PERIODS, REFUSALS], BARS, COLOURS)
      host.setDrawings([], BARS, COLOURS)
      expect(shares).toEqual([
        laneBox(400, { strip: true, marks: false })!.height / 400,
        laneBox(400, { strip: true, marks: true })!.height / 400,
        0,
      ])
    })

    /** The volume sank into the empty lane, and the candles' scale kept its room (operator, 2026-11-12). */
    it('tells no share once every layer of the lane is switched off, while the candles keep its room', () => {
      const host = new ChartDrawingHost()
      const shares: number[] = []
      host.onLaneShare(share => shares.push(share))
      attachTo(host)
      host.setDrawings([PERIODS, REFUSALS], BARS, COLOURS)
      host.setDrawings([{ ...PERIODS, hidden: true }, REFUSALS], BARS, COLOURS)
      expect(shares.at(-1)).toBeGreaterThan(0)
      host.setDrawings([{ ...PERIODS, hidden: true }, { ...REFUSALS, hidden: true }], BARS, COLOURS)
      expect(shares.at(-1)).toBe(0)
      // the row of the marks goes with its last layer (operator, 2026-12-30); the strip's room stays
      expect(host.autoscaleInfo()!.margins!.below).toBe(laneBox(400, { strip: true, marks: false })!.height)
    })

    it('draws the bounds of a hovered period dashed through the candles, and asks for a new drawing when the pointer moves', () => {
      const host = new ChartDrawingHost()
      const { requestUpdate } = attachTo(host)
      host.setDrawings([PERIODS], BARS, COLOURS)
      const draw = (): string[] => {
        const { context, calls } = recordingContext()
        context.measureText = (() => ({ width: 6 })) as never
        const target = { useMediaCoordinateSpace: (paint: (scope: unknown) => void) => paint({ context, mediaSize: { width: 800, height: 400 } }) }
        host.paneViews()[0]!.renderer()!.draw(target as never)
        return calls
      }
      // ten bars on 800 px: a bar is 80 px wide, so the period runs from x −30 to 60
      expect(draw()).not.toContain('moveTo(60,0)')
      host.setHovered('period|u|1')
      expect(requestUpdate).toHaveBeenCalledTimes(2)
      host.setHovered('period|u|1')
      expect(requestUpdate).toHaveBeenCalledTimes(2)
      const hovered = draw()
      expect(hovered).toContain('moveTo(-30,0)')
      expect(hovered).toContain('moveTo(60,0)')
    })

    /** A drawdown period's rank stands in the row of the marks (viewer#65): the lane takes that row for it. */
    it('takes the row of the marks for a drawdown period\'s rank, and finds the period there', () => {
      const host = new ChartDrawingHost()
      attachTo(host)
      host.setDrawings([DRAWDOWNS], BARS, COLOURS)
      const lane = laneBox(400, { strip: false, marks: true })!
      expect(host.autoscaleInfo()!.margins!.below).toBe(lane.height)
      expect(host.hitTest(20, lane.markY!)).toMatchObject({ externalId: 'drawdown|u|1', hitTestPriority: 2 })
      expect(host.hitTest(20, 100)).toBeNull()
    })

    /** Mostly below its peak, an account tinted the whole chart: the fill comes with the pointer (operator, 2026-12-30). */
    it('draws a drawdown period\'s rank in its role, and its stretch barely filled and bounded only while hovered', () => {
      const host = new ChartDrawingHost()
      attachTo(host)
      host.setDrawings([DRAWDOWNS], BARS, COLOURS)
      const draw = (): string[] => {
        const { context, calls } = recordingContext()
        const target = { useMediaCoordinateSpace: (paint: (scope: unknown) => void) => paint({ context, mediaSize: { width: 800, height: 400 } }) }
        host.paneViews()[0]!.renderer()!.draw(target as never)
        return calls
      }
      const lane = laneBox(400, { strip: false, marks: true })!
      const calls = draw()
      // ten bars on 800 px: a bar is 80 px wide, so the period runs from x −30 to 60, its rank at 20
      expect(calls).toContain('fillStyle=#a00')
      expect(calls.some(call => call.startsWith('fillRect('))).toBe(false)
      expect(calls).toContain(`fillText(1,20,${lane.markY})`)
      expect(calls).not.toContain('moveTo(60,0)')
      host.setHovered('drawdown|u|1')
      const hovered = draw()
      expect(hovered).toContain('globalAlpha=0.1')
      expect(hovered).toContain(`fillRect(-30,0,90,${lane.top})`)
      expect(hovered).toContain('moveTo(-30,0)')
      expect(hovered).toContain(`lineTo(60,${lane.top})`)
    })

    it('fills a period quiet in its role with its sign inside where it fits, and marks an order with its count beside it', () => {
      const scale = { x: (time: number) => time * 10, y: (price: number) => 500 - price, spacing: 10, width: 800, lane: laneBox(400, { strip: true, marks: true }) }
      const { context, calls } = recordingContext()
      context.measureText = (() => ({ width: 6 })) as never
      paintLayer(context, placeLayer(PERIODS, BARS, scale), COLOURS, '10px Probe Sans', 400)
      paintLayer(context, placeLayer(REFUSALS, BARS, scale), COLOURS, '10px Probe Sans', 400)
      expect(calls).toContain('fillStyle=#0a0')
      expect(calls.some(call => call.startsWith('fillRect('))).toBe(true)
      // the sign in plain ink, not in its role on its role's tint
      const sign = calls.findIndex(call => call.startsWith('fillText(+,'))
      expect(sign).toBeGreaterThan(-1)
      expect(calls.slice(0, sign).filter(call => call.startsWith('fillStyle=')).at(-1)).toBe('fillStyle=#eee')
      // the refusal: a cross in the warning role, its count to its right
      expect(calls).toContain('strokeStyle=#fa0')
      expect(calls.some(call => call.startsWith('fillText(×3,'))).toBe(true)
    })
  })
})
