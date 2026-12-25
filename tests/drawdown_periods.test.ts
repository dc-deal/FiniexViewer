import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import DrawdownPeriodsPanel from '@/components/runs/DrawdownPeriodsPanel.vue'
import { amount, magnitude } from '@/components/runs/report_format'
import type { DrawdownPeriod, PortfolioReport, PortfolioUnitRow } from '@/types/api/report_types'
import { provideTestSelection } from './scenario_selection_harness'

import portfolioFixture from './fixtures/portfolio.json'

/** Five units of a captured backtest, five periods each, recovered and open ones among them. */
const PORTFOLIO: PortfolioReport = portfolioFixture

/** The unit whose deepest period was still open when it ended. */
const OPEN_FIRST = 'EURGBP_refusals_02'

function mountWith(model: PortfolioReport, focus: string[] = [], inWindow: string[] | null = null) {
  const Host = defineComponent({
    setup() {
      provideTestSelection(focus, inWindow)
      return () => h(DrawdownPeriodsPanel, { model })
    },
  })
  return mount(Host)
}

function unitOf(name: string): PortfolioUnitRow {
  return PORTFOLIO.units.find(unit => unit.name === name)!
}

/** The portfolio with one unit's periods replaced as a case asks for. */
function withPeriods(name: string, periods: DrawdownPeriod[]): PortfolioReport {
  return { ...PORTFOLIO, units: PORTFOLIO.units.map(unit => unit.name === name ? { ...unit, account_drawdown_periods: periods } : unit) }
}

/** The cells of a unit's rows, in the column order. */
function cellsOf(wrapper: ReturnType<typeof mountWith>, name: string): string[][] {
  return wrapper.find(`[data-unit="${name}"]`).findAll('.record-row')
    .map(row => row.findAll(':scope > span').map(cell => cell.text()))
}

describe('DrawdownPeriodsPanel', () => {
  it('draws a block per unit in the order served, headed by its name and currency', () => {
    const wrapper = mountWith(PORTFOLIO)
    const blocks = wrapper.findAll('.drawdown-unit')
    expect(blocks.map(block => block.attributes('data-unit'))).toEqual(PORTFOLIO.units.map(unit => unit.name))
    const first = PORTFOLIO.units[0]!
    expect(blocks[0]!.find('.rule-heading').text()).toBe(`${first.name} · ${first.currency}`)
  })

  /** Deepest first, as served: the rank, the share, the amount and the peak it fell from. */
  it('lists the periods in their served order with their figures', () => {
    const unit = unitOf(OPEN_FIRST)
    const rows = cellsOf(mountWith(PORTFOLIO), OPEN_FIRST)
    expect(rows.map(row => row[0])).toEqual(unit.account_drawdown_periods.map(period => String(period.rank)))
    const deepest = unit.account_drawdown_periods[0]!
    expect(rows[0]!.slice(1, 4)).toEqual(['0.10%', magnitude(deepest.depth, 'EUR'), amount(deepest.peak, 'EUR')])
  })

  /** Still open when the unit ended: no recovery and no length, never a zero. */
  it('says a period still open is open, and gives it no length', () => {
    const rows = cellsOf(mountWith(PORTFOLIO), OPEN_FIRST)
    expect(rows[0]!.slice(4)).toEqual(['2025-10-10 06:44:53Z → 06:56:43Z (12 min)', 'open'])
    expect(rows[1]!.slice(4)).toEqual(['2025-10-10 06:09:00Z → 06:13:28Z (4 min)', '06:19:35Z (11 min)'])
  })

  /**
   * Their nulls (the `portfolio` document): no share where the peak was not above zero, no instant
   * where a session's clock was not running yet, no length where an instant lay before the start. Each
   * reads as the hole it is, and the amount stands.
   */
  it('reads every null as a hole, the amount still standing', () => {
    const recovered = unitOf(OPEN_FIRST).account_drawdown_periods[1]!
    const blind: DrawdownPeriod = { ...recovered, depth_pct: null, started_at: null, trough_at: null, to_trough_s: null, duration_s: null }
    const rows = cellsOf(mountWith(withPeriods(OPEN_FIRST, [blind])), OPEN_FIRST)
    expect(rows[0]!.slice(1, 3)).toEqual(['—', magnitude(blind.depth, 'EUR')])
    expect(rows[0]![4]).toBe('— → —')
    expect(rows[0]![5]).toBe('2025-10-10 06:19:35Z')
  })

  /** Where everything is fine nothing is printed: an account that never fell has no block. */
  it('leaves out a unit that never fell below its peak', () => {
    const wrapper = mountWith(withPeriods(OPEN_FIRST, []))
    expect(wrapper.find(`[data-unit="${OPEN_FIRST}"]`).exists()).toBe(false)
    expect(wrapper.findAll('.drawdown-unit').length).toBeGreaterThan(0)
  })

  /** The scenario in focus narrows the blocks, else the window does; none that fell says so. */
  it('narrows to the scenarios in focus, else to the window', () => {
    const focused = mountWith(PORTFOLIO, [OPEN_FIRST])
    expect(focused.findAll('.drawdown-unit').map(block => block.attributes('data-unit'))).toEqual([OPEN_FIRST])
    const windowed = mountWith(PORTFOLIO, [], ['ETHUSD_spot_two_balances', 'EURGBP_left_open'])
    expect(windowed.findAll('.drawdown-unit').map(block => block.attributes('data-unit')))
      .toEqual(['ETHUSD_spot_two_balances', 'EURGBP_left_open'])
    const calm = mountWith(withPeriods(OPEN_FIRST, []), [OPEN_FIRST])
    expect(calm.findAll('.drawdown-unit')).toHaveLength(0)
    expect(calm.find('.hint').text()).toBe('The scenarios on show never fell below their peak')
  })
})
