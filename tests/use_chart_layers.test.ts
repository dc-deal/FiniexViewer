import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useChartLayers } from '@/composables/use_chart_layers'
import { useArrangementStore } from '@/stores/arrangement_store'
import type { ChartLayerId } from '@/types/chart_drawing_types'

/**
 * The drawing layers of one chart, arranged by its dock id: read front first, written with the
 * chart's own view as only what differs from the chart's own arrangement.
 */
describe('useChartLayers', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('reads a chart\'s layers front first', () => {
    const { rows } = useChartLayers(() => 'run-chart')
    expect(rows.value.map(row => row.id)).toEqual([
      'trades', 'entry-exit', 'levels', 'resting-orders', 'state-frame', 'refusals', 'periods', 'drawdown-periods', 'underwater', 'candles', 'volume',
    ])
  })

  it('keeps a hidden layer, a fainter one and a switched option with the chart\'s own view', () => {
    const arrangement = useArrangementStore()
    arrangement.setPanelView('run-chart', { expanded: { 'periods-table': true } })
    const { show, setOpacity, setOption } = useChartLayers(() => 'run-chart')
    show('levels', false)
    setOpacity('trades', 40)
    setOption('levels', true)
    expect(arrangement.panelViews['run-chart']).toEqual({
      expanded: { 'periods-table': true },
      layers: { hidden: ['levels'], opacity: { trades: 40 }, options: { 'every-position': true } },
    })
  })

  /**
   * A worker's layer (contract 55) stands shown and whole until the reader sets it, and what is set is
   * kept by its id beside the chart's own layers — writing one never drops the other.
   */
  it('keeps a worker\'s layer hidden or fainter beside the chart\'s own, neither dropping the other', () => {
    const arrangement = useArrangementStore()
    const layers = useChartLayers(() => 'run-chart')
    expect(layers.servedState('worker:rsi_fast')).toEqual({ shown: true, opacity: 100 })
    layers.showServed('worker:rsi_fast', false)
    layers.setServedOpacity('worker:macd_main', 30)
    layers.show('levels', false)
    expect(arrangement.panelViews['run-chart']!.layers).toEqual({
      hidden: ['levels'],
      served: { hidden: ['worker:rsi_fast'], opacity: { 'worker:macd_main': 30 } },
    })
    expect(layers.servedState('worker:rsi_fast')).toEqual({ shown: false, opacity: 100 })
    layers.showServed('worker:rsi_fast', true)
    layers.setServedOpacity('worker:macd_main', 100)
    layers.show('levels', true)
    // all of it back as it was: nothing is kept
    expect(arrangement.panelViews['run-chart']?.layers).toBeUndefined()
  })

  /** A group hidden is kept beside the layers' own switches and the workers': none of them drops another. */
  it('keeps a group hidden above the switches of its layers, beside the layers of the workers', () => {
    const arrangement = useArrangementStore()
    const layers = useChartLayers(() => 'run-chart')
    layers.showGroup('pane:volume', false)
    layers.showServed('worker:rsi_fast', false)
    layers.show('levels', false)
    layers.showGroup('workers:price', false)
    expect(arrangement.panelViews['run-chart']!.layers).toEqual({
      hidden: ['levels'],
      served: { hidden: ['worker:rsi_fast'] },
      groupsHidden: ['pane:volume', 'workers:price'],
    })
    expect([...layers.groupsHidden.value]).toEqual(['pane:volume', 'workers:price'])
    layers.showGroup('pane:volume', true)
    layers.showGroup('workers:price', true)
    layers.showServed('worker:rsi_fast', true)
    layers.show('levels', true)
    expect(arrangement.panelViews['run-chart']?.layers).toBeUndefined()
  })

  /** Below the least opacity a layer would be hidden, which the lever does; above the whole there is nothing. */
  it('holds an opacity between the least one and the whole', () => {
    const { rows, setOpacity } = useChartLayers(() => 'run-chart')
    setOpacity('trades', 0)
    expect(rows.value[0]!.opacity).toBe(10)
    setOpacity('trades', 150)
    expect(rows.value[0]!.opacity).toBe(100)
    expect(useArrangementStore().panelViews).toEqual({})
  })

  /**
   * As a drag leaves them (operator, 2026-10-28): the movable layers in a new order, front first, the
   * fixed ones kept at the back — and a list that does not hold every movable layer once changes nothing.
   */
  it('takes a new order of the movable layers whole, and keeps the fixed ones at the back', () => {
    const { rows, reorder } = useChartLayers(() => 'run-chart')
    const moved: ChartLayerId[] = ['levels', 'trades', 'entry-exit', 'resting-orders', 'state-frame', 'refusals', 'periods', 'drawdown-periods']
    reorder(moved)
    expect(rows.value.map(row => row.id)).toEqual([...moved, 'underwater', 'candles', 'volume'])
    reorder(['trades', 'levels'])
    reorder(['trades', 'trades', 'levels'])
    expect(rows.value.map(row => row.id)).toEqual([...moved, 'underwater', 'candles', 'volume'])
  })

  /** Back to the chart's own arrangement, nothing is kept — no entry stands for a chart nobody arranged. */
  it('keeps nothing once the layers are back as the chart has them', () => {
    const arrangement = useArrangementStore()
    const { show } = useChartLayers(() => 'run-chart')
    show('trades', false)
    show('trades', true)
    expect(arrangement.panelViews).toEqual({})
  })

  it('has nothing to arrange without a chart', () => {
    const { rows, show } = useChartLayers(() => null)
    show('trades', false)
    expect(rows.value).toEqual([])
    expect(useArrangementStore().panelViews).toEqual({})
  })
})
