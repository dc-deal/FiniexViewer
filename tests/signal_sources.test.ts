import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import SignalSourcesPanel from '@/components/runs/SignalSourcesPanel.vue'
import FigureBlock from '@/components/base/FigureBlock.vue'
import { percent } from '@/components/runs/report_format'
import type { Figure } from '@/types/figure_types'
import type { SignalReport, SignalSource } from '@/types/api/signal_types'
import { provideTestSelection } from './scenario_selection_harness'

import signalFixture from './fixtures/signal.json'

/** The catalog's `signal_feed` run: two sources, gaps, stale ticks, a producer configuration that changed. */
const SIGNAL: SignalReport = signalFixture

function mountWith(model: SignalReport, focus: string[] = []) {
  const Host = defineComponent({
    setup() {
      provideTestSelection(focus)
      return () => h(SignalSourcesPanel, { model })
    },
  })
  return mount(Host)
}

function figuresOf(wrapper: ReturnType<typeof mountWith>, source: string): Figure[] {
  return wrapper.find(`[data-source="${source}"]`).findComponent(FigureBlock).props('figures') as Figure[]
}

/** One source, its usages and stamps replaced as a case asks for. */
function variant(fields: Partial<SignalSource>): SignalReport {
  return { ...SIGNAL, units: [{ ...SIGNAL.units[0]!, ...fields }] }
}

describe('SignalSourcesPanel', () => {
  it('draws a block per source, headed by the source and the kind of its series', () => {
    const wrapper = mountWith(SIGNAL)
    const blocks = wrapper.findAll('.signal-source')
    expect(blocks).toHaveLength(SIGNAL.units.length)
    expect(blocks[0]!.find('.rule-heading').text()).toBe(`${SIGNAL.units[0]!.source} · ${SIGNAL.units[0]!.series_kind}`)
  })

  /** What the series could offer: every value as served, a sentence left a sentence. */
  it('states the source plane as served', () => {
    const source = SIGNAL.units[0]!
    const figures = figuresOf(mountWith(SIGNAL), source.source)
    const value = (label: string) => figures.find(figure => figure.label === label)?.value
    expect(value('Snapshots')).toBe(source.snapshot_count.toLocaleString())
    expect(value('Cadence')).toBe('10 min')
    expect(value('Sequence')).toBe(source.sequence)
    expect(value('Gaps')).toBe(Object.entries(source.gap_counts).map(([key, count]) => `${key} ${count}`).join(' · '))
    expect(value('Without a reason')).toBe(source.trigger_unknown.toLocaleString())
  })

  /** A producer that changed within the series: its scores are not comparable across that change. */
  it('warns where a stamp reads mixed, and says nothing of a prompt version an archive cannot answer', () => {
    const wrapper = mountWith(SIGNAL)
    const block = wrapper.find(`[data-source="${SIGNAL.units[0]!.source}"]`)
    const notice = block.find('.notice.mixed')
    expect(notice.text()).toBe('Config fingerprint mixed — scores either side of a change are not comparable')
    expect(notice.find('[data-icon="status-warning"]').exists()).toBe(true)
    const figures = figuresOf(wrapper, SIGNAL.units[0]!.source)
    expect(figures.map(figure => figure.label)).not.toContain('Prompt version')
    const stamped = figuresOf(mountWith(variant({ config_fingerprint: 'a1b2c3', data_origin: '' })), SIGNAL.units[0]!.source)
    expect(stamped.find(figure => figure.label === 'Config fingerprint')).toEqual({ label: 'Config fingerprint', value: 'a1b2c3' })
    expect(mountWith(variant({ config_fingerprint: 'a1b2c3' })).find('.notice.mixed').exists()).toBe(false)
    expect(stamped.find(figure => figure.label === 'Data origin')?.value).toBe('not stamped')
  })

  /** `{}` is not measured — on a feed, not measurable — and a null coverage is no full one. */
  it('says a gap map nobody measured is not measured, and a coverage nobody measured is absent', () => {
    const usage = { ...SIGNAL.units[0]!.usages[0]!, coverage_ratio: null }
    const wrapper = mountWith(variant({ series_kind: 'feed', gap_counts: {}, usages: [usage] }))
    expect(figuresOf(wrapper, SIGNAL.units[0]!.source).find(figure => figure.label === 'Gaps')?.value).toBe('not measured')
    expect(wrapper.find('.usage-list .record-row').text()).toContain('—')
  })

  /** What the strategy did read: the fresh ticks with their share, the stale and the blind as counted. */
  it('lists the decision basis per scenario as counted', () => {
    const usage = SIGNAL.units[1]!.usages[0]!
    const row = mountWith(SIGNAL).find(`[data-source="${SIGNAL.units[1]!.source}"] .usage-list .record-row`)
    expect(row.text()).toContain(usage.scenario)
    expect(row.text()).toContain(`${usage.fresh_ticks.toLocaleString()} (${percent(usage.fresh_ratio)})`)
    expect(row.text()).toContain(usage.stale_ticks.toLocaleString())
  })

  /** The look-ahead guard at work, said only where it was needed. */
  it('says where availability stamps were refused, and nothing where none was', () => {
    expect(mountWith(SIGNAL).find('.clamps').exists()).toBe(false)
    const usage = { ...SIGNAL.units[0]!.usages[0]!, availability_clamps: 3, max_clamp_correction_ms: 120 }
    const line = mountWith(variant({ usages: [usage] })).find('.clamps')
    expect(line.text()).toContain(`${usage.scenario}: 3`)
    expect(line.text()).toContain('120 ms')
  })

  /** The scenario in focus narrows the rows; a source it did not read leaves, and none read says so. */
  it('narrows to the sources and rows of the scenario in focus', () => {
    const focus = SIGNAL.units[1]!.usages[0]!.scenario
    const narrowed = mountWith(SIGNAL, [focus])
    expect(narrowed.findAll('.signal-source')).toHaveLength(1)
    expect(narrowed.find('.signal-source').attributes('data-source')).toBe(SIGNAL.units[1]!.source)
    const elsewhere = mountWith(SIGNAL, ['a_scenario_that_read_nothing'])
    expect(elsewhere.findAll('.signal-source')).toHaveLength(0)
    expect(elsewhere.find('.hint').text()).toBe('The scenario in focus read no signal source')
  })
})
