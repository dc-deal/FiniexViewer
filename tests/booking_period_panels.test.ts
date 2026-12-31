import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { defineComponent, h, nextTick, reactive } from 'vue'
import BookingPeriodsPanel from '@/components/runs/BookingPeriodsPanel.vue'
import { provideFillsPanel } from '@/composables/use_fills_panel'
import { provideTestSelection } from './scenario_selection_harness'
import { provideTestOpenInContext } from './open_in_context_harness'
import type { TestOpenInContext } from './open_in_context_harness'
import BookingPeriodTable from '@/components/runs/BookingPeriodTable.vue'
import BookingPeriodTimeline from '@/components/runs/BookingPeriodTimeline.vue'
import TimelineChart from '@/components/base/TimelineChart.vue'
import { providePanelView } from '@/composables/use_panel_view'
import type { RunWindowChannel } from '@/composables/use_run_window'
import { useArrangementStore } from '@/stores/arrangement_store'
import type { BookingPeriodRow, BookingPeriodsReport } from '@/types/api/report_types'
import type { DeploymentSessionRow } from '@/types/api/deployment_types'

import fixture from './fixtures/run_booking_periods.json'

const BASE: BookingPeriodsReport = fixture

function report(overrides: Partial<BookingPeriodsReport> = {}): BookingPeriodsReport {
  return { ...BASE, ...overrides }
}

function period(overrides: Partial<BookingPeriodRow> = {}): BookingPeriodRow {
  return { ...(BASE.periods[0] as BookingPeriodRow), ...overrides }
}

function mountPanel(model: BookingPeriodsReport) {
  return mount(BookingPeriodsPanel, {
    props: { model },
  })
}

/** The panel narrowed to one scenario, or to the run's window of time, the way RunsView narrows it. */
function mountNarrowed(model: BookingPeriodsReport, unit: string[], inWindow: string[] | null = null) {
  const Host = defineComponent({
    setup() {
      provideTestSelection(unit, inWindow)
      return () => h(BookingPeriodsPanel, { model })
    },
  })
  return mount(Host)
}

describe('BookingPeriodsPanel — narrowed to one scenario', () => {
  const MIXED = report({
    periods: [
      period({ unit_name: 'unit_a', period_no: 1 }),
      period({ unit_name: 'unit_b', period_no: 1 }),
      period({ unit_name: 'unit_a', period_no: 2 }),
    ],
  })

  it('draws only the chosen scenario\'s lanes', () => {
    const wrapper = mountNarrowed(MIXED, ['unit_a'])
    const labels = wrapper.findAll('.lane-label').map(node => node.text())
    expect(labels).toEqual(['unit_a'])
  })

  it('draws every lane again once the narrowing is cleared', () => {
    const wrapper = mountNarrowed(MIXED, [])
    const labels = wrapper.findAll('.lane-label').map(node => node.text())
    expect(labels).toHaveLength(2)
  })

  /**
   * `reconciles` compares the whole run's booked records against the whole run's count — there is
   * no per-unit version of the check. Left unlabelled above one lane it claims to be about that
   * lane, which is exactly the misreading the narrowing exists to prevent.
   */
  // only where there IS a verdict: a check that passed renders nothing, so nothing can mislead
  it('keeps the verdict run-wide, and says so', () => {
    const wrapper = mountNarrowed({ ...MIXED, reconciles: false }, ['unit_a'])
    const scope = wrapper.find('.verdict-text .scope')
    expect(scope.text()).toBe('whole run')
    expect(scope.attributes('title')).toContain('the periods below are those of the scenario in focus')
  })

  it('says nothing about scope where nothing is narrowed', () => {
    const wrapper = mountNarrowed(MIXED, [])
    expect(wrapper.find('.verdict-text .scope').exists()).toBe(false)
  })

  /**
   * No run-wide figure under the table (2026-10-19): the final equity over all accounts stands in
   * the executive summary with the account's deepest drawdown, and a unit's deepest period
   * drawdown on its total's card. The line was never read, and it pushed the table up.
   */
  it('prints no run-wide figure under the table', () => {
    const text = mountPanel(report({})).text()
    expect(text).not.toContain('Deepest period drawdown')
    expect(text).not.toContain('Final equity, all accounts')
  })

  /** A panel of its own gives the table the height the rest leaves; in the bundle's column it keeps its cap. */
  it('lets the period table fill a panel of its own, and only there', () => {
    const Alone = defineComponent({
      setup() {
        provideFillsPanel()
        return () => h(BookingPeriodsPanel, { model: BASE })
      },
    })
    const alone = mount(Alone)
    expect(alone.find('.booking-periods').classes()).toContain('filling')
    expect(alone.findComponent(BookingPeriodTable).props('fill')).toBe(true)
    const stacked = mountPanel(BASE)
    expect(stacked.find('.booking-periods').classes()).not.toContain('filling')
    expect(stacked.findComponent(BookingPeriodTable).props('fill')).toBe(false)
  })

  /** A total stands under its unit's periods, so a unit the narrowing left out has none. */
  it('draws the total of the scenario in focus only', () => {
    const several = report({ unit_totals: BASE.unit_totals.map(total => ({ ...total, period_count: 2 })) })
    const wrapper = mountNarrowed(several, [BASE.periods[0]!.unit_name])
    const totals = wrapper.findAll('.unit-total')
    expect(totals).toHaveLength(1)
    expect(totals[0]!.text()).toContain(BASE.periods[0]!.unit_name)
  })

  it('draws the lanes of every chosen scenario, not just the first', () => {
    const wrapper = mountNarrowed(MIXED, ['unit_a', 'unit_b'])
    const labels = wrapper.findAll('.lane-label').map(node => node.text())
    expect(labels.sort()).toEqual(['unit_a', 'unit_b'])
  })

  // A scenario the run declared but that booked nothing — a statement about it, not a bad match.
  it('says the chosen scenario booked nothing, rather than the run', () => {
    const wrapper = mountNarrowed(MIXED, ['unit_c'])
    expect(wrapper.find('.hint').text()).toContain('The scenario in focus booked no periods')
  })

  /**
   * The run's window of time (viewer#64) narrows the TABLE; the timeline above keeps the whole run,
   * because the window is its frame and has to be movable over all of it.
   */
  it('narrows the table to the window\'s scenarios, and keeps every lane in the timeline', () => {
    const wrapper = mountNarrowed({ ...MIXED, reconciles: false }, [], ['unit_a'])
    expect(wrapper.findAll('.lane-label').map(node => node.text()).sort()).toEqual(['unit_a', 'unit_b'])
    const rows = wrapper.findComponent(BookingPeriodTable).props('periods') as BookingPeriodRow[]
    expect(rows.map(row => row.unit_name)).toEqual(['unit_a', 'unit_a'])
    expect(wrapper.find('.verdict-text .scope').attributes('title')).toContain('the periods below are those of the window')
  })

  it('says where the window holds no period, and still draws the timeline to move it by', () => {
    const wrapper = mountNarrowed(MIXED, [], ['unit_c'])
    expect(wrapper.find('.hint').text()).toBe('No booking period in the window')
    expect(wrapper.findAll('.lane-label')).toHaveLength(2)
    expect(wrapper.findComponent(BookingPeriodTable).exists()).toBe(false)
  })
})

describe('BookingPeriodsPanel — the reconciliation', () => {
  /**
   * A CHECK THAT PASSED SAYS NOTHING. The reconciliation is ours, not the reader's: nobody opens a
   * panel of booking periods asking whether our own arithmetic adds up, and a box is a device for
   * forcing attention that a passing check has no claim on. Where it fails — or could not run —
   * that is the first thing they need.
   */
  it('says nothing at all when the periods account for the run', () => {
    const wrapper = mountPanel(report({ reconciles: true }))
    expect(wrapper.find('.verdict').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('accounted for')
  })

  it('still speaks where the check did not run', () => {
    const wrapper = mountPanel(report({ reconciles: null }))
    expect(wrapper.find('.verdict').classes()).toContain('unchecked')
  })

  it('calls a disagreement a finding and shows both figures', () => {
    const wrapper = mountPanel(report({ reconciles: false, run_net_pnl: -18000, run_total_trades: 4 }))
    expect(wrapper.find('.verdict').classes()).toContain('disagrees')
    expect(wrapper.text()).toContain('Records are missing')
  })

  /**
   * The case the backend found while fixing this: the run reports no figure in this currency, so
   * nothing was compared. A tick there would claim evidence that does not exist.
   */
  it('never shows a tick when the check did not run', () => {
    const wrapper = mountPanel(report({ reconciles: null, run_net_pnl: null, run_total_trades: null }))
    expect(wrapper.text()).toContain('Not checked')
    expect(wrapper.find('.verdict').classes()).not.toContain('agrees')
    expect(wrapper.find('.verdict-mark [data-icon]').attributes('data-icon')).toBe('status-unchecked')
  })

  it('makes an unrun check as loud as a failed one', () => {
    const unchecked = mountPanel(report({ reconciles: null, run_net_pnl: null }))
    const failed = mountPanel(report({ reconciles: false }))
    // both carry the alarming tone; only the wording separates them
    expect(unchecked.find('.verdict-mark').classes()).toEqual(failed.find('.verdict-mark').classes())
  })

  /**
   * The two sides are printed only where they DISAGREE. Where the check passes they are equal by
   * definition and both figures already stand in the Executive Summary above, so repeating them
   * teaches a reader nothing and costs them a line — and the check's own caveat says it compares
   * completeness rather than arithmetic, so a green one carries no figure worth reading twice.
   */
  it('says what the run reported, or that it reported nothing — where they disagree', () => {
    expect(mountPanel(report({ reconciles: false, run_net_pnl: null })).text())
      .toContain('nothing reported')
    expect(mountPanel(report({ reconciles: false, run_net_pnl: -18373.66 })).text())
      .toContain('-18,373.66')
  })

  /**
   * The explanation is within REACH but not on the page: what the check proves is a caveat a
   * reader wants once, and three lines of prose on every run is three lines of noise.
   */
  it('keeps what the check proves on the verdict, not in the page', () => {
    const wrapper = mountPanel(report({ reconciles: false }))
    expect(wrapper.text()).not.toContain('completeness, not arithmetic')
    expect(wrapper.find('.verdict').attributes('title')).toContain('completeness, not arithmetic')
  })

  it('names the other account currencies without repeating the one on show', () => {
    const wrapper = mountPanel(report({ currency: 'JPY', currencies: ['JPY', 'USD'] }))
    const note = wrapper.find('.currencies-note').text()
    expect(note).toContain('USD')
    expect(note).not.toContain('JPY')
  })

  /** The rows are one currency's: only where the run booked another is there anything to say. */
  it('stays silent about other currencies when there are none', () => {
    expect(mountPanel(report({ currencies: [] })).find('.currencies-note').exists()).toBe(false)
    expect(mountPanel(report({ currency: 'JPY', currencies: ['JPY'] })).find('.currencies-note').exists()).toBe(false)
  })
})

describe('BookingPeriodTable', () => {
  function mountTable(periods: BookingPeriodRow[], showRun = false) {
    return mount(BookingPeriodTable, {
      props: { periods, keyFields: ['unit_name', 'period_no'], showRun },
    })
  }

  /** The panel keeps whether the list is open: the table takes it, and reports the reader's toggle. */
  it('opens as its panel says, and reports a toggle', async () => {
    const wrapper = mount(BookingPeriodTable, {
      props: { periods: [period()], keyFields: ['unit_name', 'period_no'], open: true },
    })
    const details = wrapper.find('details').element as HTMLDetailsElement
    expect(details.open).toBe(true)
    details.open = false
    // jsdom fires `toggle` as a task of its own, not within the tick that changed it
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
  })

  /** Where the rows span several runs, a row's run is the way into it — given a host to go to. */
  it('opens the run a period belongs to', async () => {
    let way!: TestOpenInContext
    const Host = defineComponent({
      setup() {
        way = provideTestOpenInContext()
        return () => h(BookingPeriodTable, {
          periods: [{ ...period(), run_id: 'run_b' }],
          keyFields: ['run_id', 'unit_name', 'period_no'],
          showRun: true,
        })
      },
    })
    await mount(Host).find('.jump-link').trigger('click')
    expect(way.opened).toEqual([{ what: 'run', id: 'run_b' }])
  })

  /**
   * The ledger's sum line: each unit's served total after its last period, in the same columns
   * (#46). Max DD there is the deepest SINGLE period, which is what the column shows; the account's
   * own decline across the boundaries is in the total's card.
   */
  describe('the total line of a unit', () => {
    const [first, second] = [BASE.periods[0] as BookingPeriodRow, BASE.periods[1] as BookingPeriodRow]
    const totals = BASE.unit_totals
      .filter(total => [first.unit_name, second.unit_name].includes(total.unit_name))
      // several periods each: a unit of one would repeat its row, and draws no total
      .map(total => total.unit_name === first.unit_name
        ? { ...total, period_count: 3, deepest_period_drawdown: 34.1, account_max_drawdown: 66.5 }
        : { ...total, period_count: 2 })

    function mountWithTotals() {
      return mount(BookingPeriodTable, {
        props: { periods: [first, second], keyFields: ['unit_name', 'period_no'], unitTotals: totals },
      })
    }

    it('closes each unit with its total, after its last period', () => {
      const rows = mountWithTotals().findAll('.periods-list .record-row:not(.record-unseen)')
      expect(rows.map(row => row.classes('unit-total'))).toEqual([false, true, false, true])
      expect(rows[1]!.text()).toContain(`Σ ${first.unit_name}`)
    })

    it('shows the deepest single period in its Max DD, and leaves the account decline to its card', () => {
      const total = mountWithTotals().find('.unit-total')
      expect(total.text()).toContain('34.10')
      expect(total.text()).not.toContain('66.50')
    })

    /** Read-only rows, and still reachable: the card holds what a narrow panel's columns gave up. */
    it('carries a card on every row, reachable by the keyboard and no control', () => {
      const rows = mountWithTotals().findAll('.periods-list .record-row:not(.record-unseen)')
      expect(rows.length).toBeGreaterThan(0)
      for (const row of rows) {
        expect(row.classes('readable')).toBe(true)
        expect(row.attributes('tabindex')).toBe('0')
        expect(row.element.tagName).not.toBe('BUTTON')
      }
    })

    it('draws no total where none is served, as on the deployment view', () => {
      expect(mountTable([first, second]).find('.unit-total').exists()).toBe(false)
    })

    /** One period's total is that period again, figure for figure — nothing a reader is missing. */
    it('draws no total for a unit of one period', () => {
      const single = mount(BookingPeriodTable, {
        props: {
          periods: [first],
          keyFields: ['unit_name', 'period_no'],
          unitTotals: [{ ...totals[0]!, period_count: 1 }],
        },
      })
      expect(single.find('.unit-total').exists()).toBe(false)
    })
  })

  it('names a period\'s run as plain text where nothing can open it', () => {
    const Host = defineComponent({
      setup() {
        provideTestOpenInContext(false)
        return () => h(BookingPeriodTable, {
          periods: [{ ...period(), run_id: 'run_b' }],
          keyFields: ['run_id', 'unit_name', 'period_no'],
          showRun: true,
        })
      },
    })
    const wrapper = mount(Host)
    expect(wrapper.find('.jump-link').exists()).toBe(false)
    expect(wrapper.findAll('.text-cell').map(cell => cell.text())).toContain('run_b')
  })

  /**
   * The sign of a drawdown is not reliable across the archive: stored artifacts keep the negative
   * form the backend has since aligned to a magnitude, and nothing in the payload says which one
   * a row carries. A decline has only one direction, so it is always rendered as a magnitude.
   */
  it('renders a decline as a magnitude whichever sign arrived', () => {
    const negative = mountTable([period({ period_max_drawdown: -22000.12 })]).text()
    const positive = mountTable([period({ period_max_drawdown: 22000.12 })]).text()
    expect(negative).toContain('22,000.12')
    expect(negative).not.toContain('-22,000.12')
    expect(negative).toBe(positive)
  })

  /**
   * The balance the period OPENED with — stamped at the source since contract 17, because
   * `final_equity - net_pnl` is not it: `net_pnl` is realised while equity also values what is
   * still open. `null` on a period recorded before the field existed, which is an absence and not
   * an opening of zero; measured, 4 of 8 deployment periods have none.
   */
  it('states what the period opened with, and says so where nothing was recorded', () => {
    expect(mountTable([period({ opening_equity: 9_500 })]).text()).toContain('9,500.00')
    expect(mountTable([period({ opening_equity: null })]).text()).toContain('n/a')
  })

  /**
   * Three more columns on a table that already carries fourteen would cost more than they tell,
   * so the split rides in the title of the fee.
   *
   * The numbers are the SERVED arithmetic and not a convenient sum: `total_fees` is commission plus
   * swap, and the spread is a cost beside it rather than a third term. Measured 2026-10-08 over
   * 1,044 booking periods — the two-term identity held on all of them. This case carried
   * `total_fees: 14.04` for 9.04 + 1.00 + 4.00 until then, a shape the API never serves.
   */
  it('keeps the fee breakdown one hover from the fee', () => {
    const wrapper = mountTable([period({
      total_fees: 10.04, commission_cost: 9.04, swap_cost: 1.0, spread_cost: 4.0,
    })])
    // by POSITION, not by "the first cell with a title": four cells carry one now, because at this
    // width the unit name, both stamps and the equity band all truncate
    const labels = wrapper.findAll('.record-head > span').map(node => node.text())
    const fees = wrapper.find('.record-row').findAll(':scope > span')[labels.indexOf('Fees')]!
    expect(fees.text()).toContain('10.04')
    expect(fees.attributes('title'))
      .toBe('commission 9.04 · swap 1.00 — spread cost 4.00 besides, not part of this total')
  })

  // contract 33: a spread crossed against modelled quotes stands beside the measured one, not in the fee
  it('names the modelled spread in the fee breakdown where the period was charged one', () => {
    const wrapper = mountTable([period({
      total_fees: 0, commission_cost: 0, swap_cost: 0, spread_cost: 0, modelled_spread_cost: 2.5,
    })])
    const labels = wrapper.findAll('.record-head > span').map(node => node.text())
    const fees = wrapper.find('.record-row').findAll(':scope > span')[labels.indexOf('Fees')]!
    expect(fees.attributes('title'))
      .toBe('commission 0.00 · swap 0.00 — spread cost 0.00 · modelled spread 2.50 besides, not part of this total')
  })

  it('shows the run column only where the rows span several runs', () => {
    expect(mountTable([period()], false).text()).not.toContain('Run')
    expect(mountTable([period()], true).text()).toContain('Run')
  })

  it('withholds a ratio nobody measured', () => {
    const untraded = mountTable([period({ trade_count: 0, win_rate: 0, profit_factor: 0 })])
    expect(untraded.text()).toContain('n/a')
  })

  /**
   * The table showed eleven of a period's fifteen fields while the hover card showed all of them,
   * so the list under the chart carried less than the thing it was supposed to make comparable.
   * The two serve different questions — one period in detail, versus one field across periods —
   * and the table only answers its own if it has the fields.
   */
  it('carries the equity band and the final equity the card already had', () => {
    const wrapper = mountTable([period({
      min_equity: 9_500, max_equity: 10_250, final_equity: 9_875.5,
    })])
    const headers = wrapper.findAll('.record-head > span').map(node => node.text())
    expect(headers).toContain('Equity band')
    expect(headers).toContain('Final equity')
    const cells = wrapper.find('.record-row').findAll(':scope > span').map(node => node.text())
    expect(cells).toContain('9,500.00 … 10,250.00')
    expect(cells).toContain('9,875.50')
  })

  it('groups the columns by the question they answer', () => {
    const groups = mountTable([period()]).findAll('.record-bands > span').map(n => n.text())
    expect(groups).toEqual(['', 'Period', 'Result', 'Account'])
  })

  /**
   * Four currency codes per row is what pushed this table past the width of its panel, and they
   * all say the same thing. Stated once above it, the cells carry figures only.
   */
  it('states one shared currency once, and drops it from every cell', () => {
    const wrapper = mountTable([
      period({ unit_name: 'a', net_pnl: -1.75 }),
      period({ unit_name: 'b', net_pnl: 4.2 }),
    ])
    expect(wrapper.find('.periods-summary').text()).toContain('figures in EUR')
    const cells = wrapper.find('.record-row').findAll(':scope > span').map(node => node.text())
    expect(cells).toContain('-1.75')
    expect(cells.some(cell => cell.includes('USD'))).toBe(false)
  })

  // The single currency per response is the BACKEND's guarantee, not ours to assume.
  it('keeps the code in the cell where the rows do not agree on one', () => {
    const wrapper = mountTable([
      period({ unit_name: 'a', currency: 'USD', net_pnl: -1.75 }),
      period({ unit_name: 'b', currency: 'EUR', net_pnl: 4.2 }),
    ])
    expect(wrapper.find('.periods-summary').text()).not.toContain('figures in')
    // both rows, because the point is that TWO currencies stand side by side
    const cells = wrapper.findAll('.record-row > span').map(node => node.text())
    expect(cells).toContain('-1.75 USD')
    expect(cells).toContain('4.20 EUR')
  })
})

describe('BookingPeriodTimeline', () => {
  function mountTimeline(periods: BookingPeriodRow[], keyFields = ['unit_name', 'period_no']) {
    return mount(BookingPeriodTimeline, { props: { periods, keyFields, order: 'time' } })
  }

  it('gives each unit its own track', () => {
    const wrapper = mountTimeline([
      period({ unit_name: 'alpha' }),
      period({ unit_name: 'beta' }),
    ])
    expect(wrapper.findAll('.lane-row')).toHaveLength(2)
  })

  /**
   * The axis is a CLOCK, not a duration, and the glossary is explicit that `market clock` is not a
   * term: a decision reads the *canonical clock*, and *tick timespan* is the market time a unit
   * processed. Pinned here because the wrong one of those two reads perfectly plausibly.
   */
  it('names the axis with the clock the run actually read', () => {
    const wrapper = mountTimeline([period({ unit_name: 'alpha' })])
    expect(wrapper.text()).toContain('canonical clock')
  })

  it('colours by polarity and leaves a flat result neutral', () => {
    const wrapper = mountTimeline([
      period({ unit_name: 'up', net_pnl: 10 }),
      period({ unit_name: 'down', net_pnl: -10 }),
      period({ unit_name: 'flat', net_pnl: 0 }),
    ])
    const tones = wrapper.findAll('.span').map(bar => bar.classes().join(' '))
    expect(tones.some(tone => tone.includes('positive'))).toBe(true)
    expect(tones.some(tone => tone.includes('negative'))).toBe(true)
    expect(tones.some(tone => tone.includes('flat'))).toBe(true)
  })

  // Periods that share one instant have no extent to scale against; the naive formula divides by
  // zero and writes NaN into the style, which renders as an invisible chart rather than an error.
  it('survives a set of periods with no extent at all', () => {
    const instant = '2026-09-22T12:00:00+00:00'
    const wrapper = mountTimeline([period({ opened_at: instant, closed_at: instant })])
    expect(wrapper.html()).not.toContain('NaN')
    expect(wrapper.findAll('.span')).toHaveLength(1)
  })

  it('drops a period whose timestamps cannot be read rather than guessing one', () => {
    const wrapper = mountTimeline([period(), period({ opened_at: 'not a time' })])
    expect(wrapper.findAll('.span')).toHaveLength(1)
    // nor does the dropped one speak beside the scale: the year there is the drawn periods'
    expect(wrapper.find('.axis-spacer').text()).toBe('canonical clock · Oct 2025')
    expect(wrapper.html()).not.toContain('NaN')
  })

  it('renders nothing at all when there is nothing to place', () => {
    expect(mountTimeline([]).find('.timeline').exists()).toBe(false)
  })
})

/**
 * The defect a screenshot found: across a deployment every session shares one `unit_name`, so
 * laning by the unit stacked four sessions' periods into a single row and only the last bar drawn
 * of each stack stayed visible — eight periods rendered as two.
 */
describe('BookingPeriodTimeline — what a lane is', () => {
  function mountTimeline(periods: BookingPeriodRow[], keyFields = ['unit_name', 'period_no']) {
    return mount(BookingPeriodTimeline, { props: { periods, keyFields, order: 'time' } })
  }

  const sameWindow = { opened_at: '2026-01-24T14:19:46+00:00', closed_at: '2026-01-25T00:00:00+00:00' }

  function sessions(): (BookingPeriodRow & { run_id: string })[] {
    return [
      { ...period({ unit_name: 'bot', period_no: 1, ...sameWindow }), run_id: 'run_a' },
      { ...period({ unit_name: 'bot', period_no: 2, ...sameWindow }), run_id: 'run_b' },
      { ...period({ unit_name: 'bot', period_no: 3, ...sameWindow }), run_id: 'run_c' },
    ]
  }

  /** Sessions that ran one after another on the wall clock, minutes apart. */
  function ledger() {
    return [
      { run_id: 'run_a', started: '2026-09-22T23:10:31Z', ended: '2026-09-22T23:10:57Z' },
      { run_id: 'run_b', started: '2026-09-22T23:11:04Z', ended: '2026-09-22T23:11:30Z' },
      { run_id: 'run_c', started: '2026-09-22T23:11:36Z', ended: '2026-09-22T23:12:02Z' },
    ] as DeploymentSessionRow[]
  }

  it('without sessions it lanes by the unit, which collapses a deployment into one row', () => {
    const wrapper = mount(BookingPeriodTimeline, {
      props: { periods: sessions(), keyFields: ['run_id', 'unit_name', 'period_no'], order: 'time' },
    })
    // the honest failure the screenshot showed: one lane, and the bars on top of each other
    expect(wrapper.findAll('.lane-row')).toHaveLength(1)
  })

  it('with sessions it lanes by the session and gives each its own row', () => {
    const wrapper = mount(BookingPeriodTimeline, {
      props: {
        periods: sessions(),
        keyFields: ['run_id', 'unit_name', 'period_no'],
        sessions: ledger(),
        order: 'time',
      },
    })
    // three session lanes plus the axis row
    expect(wrapper.findAll('.lane-row')).toHaveLength(3)
    expect(wrapper.findAll('.span')).toHaveLength(3)
    expect(wrapper.text()).toContain('run_b')
  })

  /** A session lane names a run, so its label is the way into that run. */
  it('opens the run a session lane names', async () => {
    let way!: TestOpenInContext
    const Host = defineComponent({
      setup() {
        way = provideTestOpenInContext()
        return () => h(BookingPeriodTimeline, {
          periods: sessions(),
          keyFields: ['run_id', 'unit_name', 'period_no'],
          sessions: ledger(),
          order: 'time',
        })
      },
    })
    const links = mount(Host).findAll('.lane-label .jump-link')
    expect(links).toHaveLength(3)
    await links.find(link => link.find('.jump-name').text() === 'run_b')!.trigger('click')
    expect(way.opened).toEqual([{ what: 'run', id: 'run_b' }])
  })

  it('names a session lane\'s run as plain text where nothing can open it', () => {
    const Host = defineComponent({
      setup() {
        provideTestOpenInContext(false)
        return () => h(BookingPeriodTimeline, {
          periods: sessions(),
          keyFields: ['run_id', 'unit_name', 'period_no'],
          sessions: ledger(),
          order: 'time',
        })
      },
    })
    const wrapper = mount(Host)
    expect(wrapper.find('.lane-label .jump-link').exists()).toBe(false)
    expect(wrapper.findAll('.lane-label').map(label => label.text()).sort())
      .toEqual(['run_a', 'run_b', 'run_c'])
  })

  /**
   * The correction a screenshot forced. A replayed session compresses ~27 h of market time into
   * ~26 s of wall clock, so the two clocks differ by a factor of thousands. Squeezing the periods
   * into their session's wall-clock window drew a session that does not exist; the stamps are
   * therefore never rescaled, and sessions that replayed one window look ALIKE — which is the
   * finding, not a fault.
   */
  it('never rescales a period into its session, so identical windows draw identical lanes', () => {
    const wrapper = mount(BookingPeriodTimeline, {
      props: {
        periods: sessions(),
        keyFields: ['run_id', 'unit_name', 'period_no'],
        sessions: ledger(),
        order: 'time',
      },
    })
    const lefts = wrapper.findAll('.span').map(node => node.attributes('style'))
    expect(lefts).toHaveLength(3)
    // the three periods share one window, so they share one geometry
    expect(new Set(lefts).size).toBe(1)
  })

  it('takes the axis from the period stamps, not from when the sessions ran', () => {
    const wrapper = mount(BookingPeriodTimeline, {
      props: {
        periods: sessions(),
        keyFields: ['run_id', 'unit_name', 'period_no'],
        sessions: ledger(),
        order: 'time',
      },
    })
    // the ledger window is 2026-09-22; the periods are 2026-01-24/25 and the axis follows them —
    // across midnight, so the day turns over on a mark rather than being named once for all
    expect(wrapper.find('.axis-spacer').text()).toBe('canonical clock · Jan 2026')
    const ticks = wrapper.findAll('.tick').map(node => node.text())
    expect(ticks).toContain('25 Jan')
    expect(ticks.join(' ')).not.toContain('23:1')
  })

  /**
   * A booking close is NOT a boundary the other lanes share. Units of a run book independently, so
   * a rule drawn across every lane asserted a relationship that does not exist — and on its OWN
   * lane it only repeated the span's edge. Removed 2026-09-27 after the operator spotted it.
   */
  it('draws no rule across the lanes at a booking close', () => {
    const wrapper = mount(BookingPeriodTimeline, {
      props: {
        periods: sessions(),
        keyFields: ['run_id', 'unit_name', 'period_no'],
        sessions: ledger(),
        order: 'time',
      },
    })
    expect(wrapper.findAll('.rule')).toHaveLength(0)
  })

  /**
   * The label of a kept piece drops what both of its ends repeat. Repeating the date is exactly
   * what made two timestamps too wide to sit side by side, so eliding it is not decoration — it is
   * the reason the label fits at all.
   */
  it('names a piece once and drops what both its ends repeat', () => {
    const periods = [
      { ...period({ unit_name: 'bot', period_no: 1 }), run_id: 'run_a',
        opened_at: '2026-02-01T18:00:00+00:00', closed_at: '2026-02-02T00:00:00+00:00' },
      { ...period({ unit_name: 'bot', period_no: 2 }), run_id: 'run_b',
        opened_at: '2026-02-08T18:00:00+00:00', closed_at: '2026-02-09T00:00:00+00:00' },
    ]
    const wrapper = mount(BookingPeriodTimeline, {
      props: {
        periods,
        keyFields: ['run_id', 'unit_name', 'period_no'],
        order: 'time',
        sessions: [
          { run_id: 'run_a', started: '2026-02-01T18:00:00Z', ended: '2026-02-02T00:00:00Z' },
          { run_id: 'run_b', started: '2026-02-08T18:00:00Z', ended: '2026-02-09T00:00:00Z' },
        ] as DeploymentSessionRow[],
      },
    })
    const ticks = wrapper.findAll('.tick').map(node => node.text())
    // a week apart, so the axis breaks and each piece carries its own range
    expect(ticks).toHaveLength(2)
    // the year is the same on both ends of a piece and says nothing, so it goes
    expect(ticks[0]).toBe('02-01 18:00:00Z → 02-02 00:00:00Z')
    expect(wrapper.find('.gap-label').text()).toContain('idle')
  })

  it('says which clock the axis carries, and it differs per scope', () => {
    const run = mountTimeline([period()])
    const deployment = mount(BookingPeriodTimeline, {
      props: {
        periods: sessions(),
        keyFields: ['run_id', 'unit_name', 'period_no'],
        sessions: ledger(),
        order: 'time',
      },
    })
    expect(run.find('.axis').attributes('title')).toContain('the canonical clock')
    // both scopes carry the canonical clock; only the deployment note explains the look-alike lanes
    expect(deployment.find('.axis').attributes('title')).toContain('replayed one window')
  })

  // '#' is the session number in the table beside the chart; one glyph for two counters reads as
  // one counter, which is what made the numbering look broken.
  it('spells out the period rather than borrowing the session glyph', () => {
    const wrapper = mountTimeline([period({ period_no: 4 })])
    expect(wrapper.find('.span-label').text()).toBe('period 4')
  })

})

/**
 * A scenario set is often a set of time SLICES. Measured on one: 13 scenarios, each exactly 60
 * minutes, scattered over 35 days — 13 hours drawn against 830 hours of nothing. The order the
 * backend returns them in (by name) then scatters the bars and the eye has nothing to follow.
 */
describe('BookingPeriodTimeline — many short slices', () => {
  const HOUR = 3600_000

  /** Three one-hour slices whose NAME order is the reverse of their TIME order. */
  function slices(): (BookingPeriodRow & { run_id: string })[] {
    return [
      {
        ...period({ unit_name: 'zeta', period_no: 1 }),
        run_id: 'r1',
        opened_at: new Date(0).toISOString(),
        closed_at: new Date(HOUR).toISOString(),
      },
      {
        ...period({ unit_name: 'mid', period_no: 1 }),
        run_id: 'r2',
        opened_at: new Date(200 * HOUR).toISOString(),
        closed_at: new Date(201 * HOUR).toISOString(),
      },
      {
        ...period({ unit_name: 'alpha', period_no: 1 }),
        run_id: 'r3',
        opened_at: new Date(400 * HOUR).toISOString(),
        closed_at: new Date(401 * HOUR).toISOString(),
      },
    ]
  }

  function mountSlices() {
    return mount(BookingPeriodTimeline, {
      props: { periods: slices(), keyFields: ['unit_name', 'period_no'], order: 'time' },
    })
  }

  it('orders the lanes by start time, so the bars form a diagonal', () => {
    const labels = mountSlices().findAll('.lane-label').map(node => node.text())
    expect(labels).toEqual(['zeta', 'mid', 'alpha'])
  })

  /**
   * Two units CAN open at the same instant — measured on a real walk-forward set, one pair equal
   * to the millisecond — and the order then came from whatever sequence the response carried. The
   * name settles it, so the same run draws the same chart twice. An exact tie only: a millisecond
   * apart is a real difference, and a tolerance would be a rule nobody stated.
   */
  it('settles an exact tie by name, so the same run draws the same chart twice', () => {
    const together = (unit: string) => ({
      ...period({ unit_name: unit, period_no: 1 }),
      opened_at: new Date(5 * HOUR).toISOString(),
      closed_at: new Date(6 * HOUR).toISOString(),
    })
    const wrapper = mount(BookingPeriodTimeline, {
      props: {
        periods: [together('GBPUSD'), together('EURUSD'), together('AUDUSD')],
        keyFields: ['unit_name', 'period_no'],
        order: 'time',
      },
    })
    expect(wrapper.findAll('.lane-label').map(node => node.text()))
      .toEqual(['AUDUSD', 'EURUSD', 'GBPUSD'])
  })

  it('leaves a millisecond of difference as a difference', () => {
    const at = (unit: string, ms: number) => ({
      ...period({ unit_name: unit, period_no: 1 }),
      opened_at: new Date(5 * HOUR + ms).toISOString(),
      closed_at: new Date(6 * HOUR).toISOString(),
    })
    const wrapper = mount(BookingPeriodTimeline, {
      props: {
        periods: [at('EURUSD', 1), at('GBPUSD', 0)],
        keyFields: ['unit_name', 'period_no'],
        order: 'time',
      },
    })
    expect(wrapper.findAll('.lane-label').map(node => node.text()))
      .toEqual(['GBPUSD', 'EURUSD'])
  })

  it('orders them by name when asked to', () => {
    const wrapper = mount(BookingPeriodTimeline, {
      props: { periods: slices(), keyFields: ['unit_name', 'period_no'], order: 'name' },
    })
    expect(wrapper.findAll('.lane-label').map(node => node.text()))
      .toEqual(['alpha', 'mid', 'zeta'])
  })

  /**
   * The control reports the choice instead of keeping it: the TABLE under the chart has to follow
   * the same order, and two orders one above the other means the reader finds every row twice.
   */
  it('reports a change of order rather than owning it', async () => {
    const wrapper = mountSlices()
    await wrapper.findAll('.order-control .app-button')[1]?.trigger('click')
    expect(wrapper.emitted('update:order')).toEqual([['name']])
  })

  it('offers no ordering where there is only one lane to order', () => {
    const wrapper = mount(BookingPeriodTimeline, {
      props: { periods: [period()], keyFields: ['unit_name', 'period_no'], order: 'time' },
    })
    expect(wrapper.find('.order-control').exists()).toBe(false)
  })

  /**
   * Above a handful of removals, a caption per gap plus a range per piece puts 25 labels in one
   * width. The geometry stays; the labels are summarised — and summarised is not dropped, so the
   * caption says how many and how much.
   */
  it('summarises the removals once there are too many to name', () => {
    const many = Array.from({ length: 6 }, (_, index) => ({
      ...period({ unit_name: `unit_${index}`, period_no: 1 }),
      run_id: `r${index}`,
      opened_at: new Date(index * 300 * HOUR).toISOString(),
      closed_at: new Date(index * 300 * HOUR + HOUR).toISOString(),
    }))
    const wrapper = mount(BookingPeriodTimeline, {
      props: { periods: many, keyFields: ['unit_name', 'period_no'], order: 'time' },
    })
    const summary = wrapper.find('.gap-label.summary')
    expect(summary.exists()).toBe(true)
    expect(summary.text()).toContain('breaks')
    expect(summary.text()).toContain('idle removed')
    // and only the two ends of the scale remain as ticks
    expect(wrapper.findAll('.tick')).toHaveLength(2)
  })

  it('still names each removal where there are few enough to read', () => {
    const wrapper = mountSlices()
    expect(wrapper.find('.gap-label.summary').exists()).toBe(false)
    expect(wrapper.findAll('.gap-label').length).toBeGreaterThan(0)
  })
})

/**
 * A year of booking periods is the ordinary case for a bot tested a year at a time (measured
 * 2026-10-19: 203 and 162 daily periods in two lanes). Its axis marked nothing but its two ends, the
 * end without a date, and the year stood nowhere.
 */
describe('BookingPeriodTimeline — a long scale', () => {
  const HOUR = 3600_000

  function mountTimeline(periods: BookingPeriodRow[]) {
    return mount(BookingPeriodTimeline, { props: { periods, keyFields: ['unit_name', 'period_no'], order: 'time' } })
  }

  /** Twelve periods of a month each, one unit, 2021 from end to end. */
  function year(): BookingPeriodRow[] {
    return Array.from({ length: 12 }, (_, index) => period({
      unit_name: 'alpha',
      period_no: index + 1,
      opened_at: new Date(Date.UTC(2021, index, 1, 0, 0, 6)).toISOString(),
      closed_at: new Date(index < 11 ? Date.UTC(2021, index + 1, 1, 0, 0, 4) : Date.UTC(2021, 11, 31, 23, 59))
        .toISOString(),
    }))
  }

  it('marks a year by its quarters and says the year once, beside the scale', () => {
    const wrapper = mountTimeline(year())
    expect(wrapper.findAll('.tick').map(node => node.text())).toEqual(['Apr', 'Jul', 'Oct'])
    expect(wrapper.find('.axis-spacer').text()).toBe('canonical clock · 2021')
  })

  /** Across New Year the years stand beside the scale, and the mark where the year turns over names it. */
  it('names the years of a scale that crosses New Year', () => {
    const wrapper = mountTimeline([
      period({ unit_name: 'alpha', opened_at: '2021-11-01T00:00:06Z', closed_at: '2022-02-01T00:00:00Z' }),
    ])
    expect(wrapper.find('.axis-spacer').text()).toBe('canonical clock · 2021–2022')
    expect(wrapper.findAll('.tick').map(node => node.text())).toEqual(['Dec', '2022', 'Feb'])
  })

  /** Down to its two ends, the axis ends where the periods stop — not a round moment, so it names its day. */
  it('gives an end its day where the scale spans days', () => {
    const many = Array.from({ length: 6 }, (_, index) => ({
      ...period({ unit_name: `unit_${index}`, period_no: 1 }),
      run_id: `r${index}`,
      opened_at: new Date(index * 300 * HOUR).toISOString(),
      closed_at: new Date(index * 300 * HOUR + HOUR).toISOString(),
    }))
    const ticks = mountTimeline(many).findAll('.tick').map(node => node.text())
    expect(ticks.at(-1)).toBe('04 Mar 13:00Z')
  })

  /** Shorter than a day and still across midnight: no single day holds every mark. */
  it('names one day for the scale only where every mark falls on it', () => {
    const across = mountTimeline([period({ opened_at: '2021-03-01T23:00:00Z', closed_at: '2021-03-02T01:00:00Z' })])
    expect(across.find('.axis').attributes('title')).not.toContain('All times on')
    const inside = mountTimeline([period({ opened_at: '2021-03-01T09:00:00Z', closed_at: '2021-03-01T17:00:00Z' })])
    expect(inside.find('.axis').attributes('title')).toContain('All times on 2021-03-01')
  })
})

/**
 * A long timeline (viewer#48): where the overview cannot set its periods apart it frames a stretch
 * and draws it again beneath. The overview says when it is dense and how wide it is; jsdom lays out
 * nothing, so the test says it for the chart.
 *
 * Each test draws a hundred and twenty periods twice: about 2 s alone, and past the default 5 s
 * twice in the full suite on 2026-11-20 with the workers running side by side.
 */
describe('BookingPeriodTimeline — a long timeline drawn apart', { timeout: 20_000 }, () => {
  const DAY = 24 * 60 * 60 * 1000
  const START = Date.parse('2021-01-01T00:00:00Z')
  const stamp = (at: number) => new Date(at).toISOString().replace('.000Z', '+00:00')

  /**
   * Four months of daily periods in one unit — the year-long run's shape, short enough that jsdom draws
   * a card per period in time.
   */
  const DAILY = Array.from({ length: 120 }, (_, day) => period({
    unit_name: 'ETHUSD_blocks_01',
    period_no: day + 1,
    opened_at: stamp(START + day * DAY),
    closed_at: stamp(START + (day + 1) * DAY - 1000),
  }))

  afterEach(() => {
    vi.useRealTimers()
  })

  async function dense(wrapper: ReturnType<typeof mount>, width = 800): Promise<void> {
    const overview = wrapper.findAllComponents(TimelineChart)[0]!
    overview.vm.$emit('measured', width)
    overview.vm.$emit('dense', true)
    await nextTick()
  }

  it('keeps one timeline where the overview sets its periods apart', () => {
    const wrapper = mount(BookingPeriodTimeline, { props: { periods: DAILY, keyFields: ['unit_name', 'period_no'], order: 'time' } })
    expect(wrapper.findAllComponents(TimelineChart)).toHaveLength(1)
    expect(wrapper.find('[data-preset]').exists()).toBe(false)
  })

  it('frames the longest preset whose periods stand apart, and draws them again beneath', async () => {
    const wrapper = mount(BookingPeriodTimeline, { props: { periods: DAILY, keyFields: ['unit_name', 'period_no'], order: 'time' } })
    await dense(wrapper, 300)
    const charts = wrapper.findAllComponents(TimelineChart)
    expect(charts).toHaveLength(2)
    // a quarter's 90 days at 8 px take 720 px, January's 31 take 248: at 300 px, the first month
    expect(charts[0]!.props('window')).toEqual({ from: START, to: Date.parse('2021-02-01T00:00:00Z') })
    expect(charts[1]!.props('lanes')[0].spans).toHaveLength(31)
    expect(charts[1]!.props('scaleLabel')).toBe('Jan 2021')
    // a year is longer than the run: not offered
    expect(wrapper.findAll('[data-preset]').map(button => button.attributes('data-preset'))).toEqual(['quarter', 'month', 'week'])
    expect(wrapper.find('[data-preset="month"]').classes()).toContain('active')
  })

  it('follows where the overview moves the frame, and a preset sets its length around its middle', async () => {
    const wrapper = mount(BookingPeriodTimeline, { props: { periods: DAILY, keyFields: ['unit_name', 'period_no'], order: 'time' } })
    await dense(wrapper, 300)
    const moved = { from: Date.parse('2021-02-03T00:00:00Z'), to: Date.parse('2021-03-20T00:00:00Z') }
    wrapper.findAllComponents(TimelineChart)[0]!.vm.$emit('update:window', moved)
    await nextTick()
    expect(wrapper.findAllComponents(TimelineChart)[0]!.props('window')).toEqual(moved)
    expect(wrapper.find('[data-preset].active').exists()).toBe(false)

    await wrapper.find('[data-preset="month"]').trigger('click')
    // the middle of 3 February – 20 March is in February
    expect(wrapper.findAllComponents(TimelineChart)[0]!.props('window'))
      .toEqual({ from: Date.parse('2021-02-01T00:00:00Z'), to: Date.parse('2021-03-01T00:00:00Z') })
    expect(wrapper.findAllComponents(TimelineChart)[1]!.props('scaleLabel')).toBe('Feb 2021')
  })

  it('keeps the frame for the run on show, after a pause, and only for it', async () => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    const Host = defineComponent({
      setup() {
        providePanelView('report-booking-periods')
        return () => h(BookingPeriodTimeline, { periods: DAILY, keyFields: ['unit_name', 'period_no'], order: 'time', scopeId: 'run-1' })
      },
    })
    const wrapper = mount(Host)
    await dense(wrapper, 300)
    const moved = { from: Date.parse('2021-02-01T00:00:00Z'), to: Date.parse('2021-03-01T00:00:00Z') }
    wrapper.findAllComponents(TimelineChart)[0]!.vm.$emit('update:window', moved)
    expect(useArrangementStore().panelViews['report-booking-periods']?.periodWindow).toBeUndefined()
    vi.advanceTimersByTime(400)
    expect(useArrangementStore().panelViews['report-booking-periods']?.periodWindow).toEqual({ scope: 'run-1', ...moved })
  })
})

/**
 * The run's window of time as the timeline's frame (viewer#64): the frame IS the window the scenario
 * list reads, named and stepped there, and shown however wide the plot is. Beneath it, only the lanes
 * with a period in the frame — a run of ninety-four day-long scenarios drew ninety-odd empty lanes.
 */
describe('BookingPeriodTimeline — the run\'s window as its frame', () => {
  const DAY = 24 * 60 * 60 * 1000
  const START = Date.parse('2021-01-01T00:00:00Z')
  const stamp = (at: number) => new Date(at).toISOString().replace('.000Z', '+00:00')
  const FEBRUARY = { from: Date.parse('2021-02-01T00:00:00Z'), to: Date.parse('2021-03-01T00:00:00Z') }

  /** One unit trading daily from New Year to 9 February, a second only in the first days of March. */
  const PERIODS = [
    ...Array.from({ length: 40 }, (_, day) => period({
      unit_name: 'early', period_no: day + 1,
      opened_at: stamp(START + day * DAY), closed_at: stamp(START + (day + 1) * DAY - 1000),
    })),
    ...Array.from({ length: 4 }, (_, day) => period({
      unit_name: 'late', period_no: day + 1,
      opened_at: stamp(Date.parse('2021-03-01T00:00:00Z') + day * DAY),
      closed_at: stamp(Date.parse('2021-03-01T00:00:00Z') + (day + 1) * DAY - 1000),
    })),
  ]

  function channel(fields: Partial<RunWindowChannel> = {}): RunWindowChannel {
    return reactive({
      applies: true,
      window: FEBRUARY,
      inWindow: ['early'],
      scenarios: [{ name: 'early' }, { name: 'late' }],
      presets: ['month', 'week'],
      preset: 'month',
      name: 'Feb 2021',
      set: vi.fn(),
      step: vi.fn(),
      canStep: () => true,
      choose: vi.fn(),
      clear: vi.fn(),
      ...fields,
    }) as RunWindowChannel
  }

  function mountBound(runWindow: RunWindowChannel) {
    return mount(BookingPeriodTimeline, {
      props: { periods: PERIODS, keyFields: ['unit_name', 'period_no'], order: 'time', runWindow },
    })
  }

  afterEach(() => {
    vi.useRealTimers()
  })

  it('frames the run\'s window, by its name, without waiting for the overview to grow dense', () => {
    const wrapper = mountBound(channel())
    const charts = wrapper.findAllComponents(TimelineChart)
    expect(charts).toHaveLength(2)
    expect(charts[0]!.props('window')).toEqual(FEBRUARY)
    expect(charts[1]!.props('scaleLabel')).toBe('Feb 2021')
    expect(wrapper.find('.window-control .order-label').text()).toBe('Window')
    expect(wrapper.find('[data-preset="month"]').classes()).toContain('active')
  })

  it('draws beneath only the lanes with a period in the frame', () => {
    const detail = mountBound(channel()).findAllComponents(TimelineChart)[1]!
    const lanes = detail.props('lanes') as { id: string, spans: unknown[] }[]
    expect(lanes.map(lane => lane.id)).toEqual(['early'])
    // 1 to 9 February
    expect(lanes[0]!.spans).toHaveLength(9)
  })

  /** A frame moved on the overview becomes the run's window after a pause, not at every pixel. */
  it('sets the run\'s window where the frame is moved, and a preset through the window', async () => {
    vi.useFakeTimers()
    const runWindow = channel()
    const wrapper = mountBound(runWindow)
    const moved = { from: Date.parse('2021-01-10T00:00:00Z'), to: Date.parse('2021-01-20T00:00:00Z') }
    wrapper.findAllComponents(TimelineChart)[0]!.vm.$emit('update:window', moved)
    await nextTick()
    expect(wrapper.findAllComponents(TimelineChart)[0]!.props('window')).toEqual(moved)
    expect(runWindow.set).not.toHaveBeenCalled()
    vi.advanceTimersByTime(400)
    expect(runWindow.set).toHaveBeenCalledWith(moved)

    await wrapper.find('[data-preset="week"]').trigger('click')
    expect(runWindow.choose).toHaveBeenCalledWith('week')
  })

  /** The whole run, as the reader asked: no frame, and the presets stay to bring one back. */
  it('frames nothing for the whole run and still offers the presets', () => {
    const wrapper = mountBound(channel({ window: null, inWindow: null, preset: null, name: '' }))
    expect(wrapper.findAllComponents(TimelineChart)).toHaveLength(1)
    expect(wrapper.findAll('[data-preset]').length).toBeGreaterThan(0)
  })

  /** A run of few scenarios has no window: the timeline keeps a frame of its own, as before. */
  it('keeps a frame of its own where the run\'s window does not apply', () => {
    const wrapper = mountBound(channel({ applies: false }))
    expect(wrapper.findAllComponents(TimelineChart)).toHaveLength(1)
    expect(wrapper.find('[data-preset]').exists()).toBe(false)
  })

  type Lane = { id: string, label: string, spans: unknown[] }

  /** viewer#67: the overview packed by time, a lane per scenario only beneath it. */
  it('packs the overview by time: scenarios one after another share a row that says how many it holds', () => {
    const [overview, detail] = mountBound(channel()).findAllComponents(TimelineChart)
    const rows = overview!.props('lanes') as Lane[]
    expect(rows).toHaveLength(1)
    expect(rows[0]!.label).toBe('2 scenarios')
    expect(rows[0]!.spans).toHaveLength(PERIODS.length)
    expect((detail!.props('lanes') as Lane[]).map(lane => lane.id)).toEqual(['early'])
  })

  it('opens a second row only for a scenario that overlaps the first', () => {
    // from 20 January into February, across `early`'s days
    const middle = Array.from({ length: 30 }, (_, day) => period({
      unit_name: 'middle', period_no: day + 1,
      opened_at: stamp(START + (19 + day) * DAY), closed_at: stamp(START + (20 + day) * DAY - 1000),
    }))
    const wrapper = mount(BookingPeriodTimeline, {
      props: { periods: [...PERIODS, ...middle], keyFields: ['unit_name', 'period_no'], order: 'time', runWindow: channel() },
    })
    const rows = wrapper.findAllComponents(TimelineChart)[0]!.props('lanes') as Lane[]
    // `late` follows `early` in the first row; `middle` overlaps it and takes the second
    expect(rows.map(row => row.label)).toEqual(['2 scenarios', '1 scenario'])
    expect(rows[1]!.spans).toHaveLength(30)
  })

  it('keeps a labelled lane per scenario in the overview where the run\'s window does not apply', () => {
    const overview = mountBound(channel({ applies: false })).findAllComponents(TimelineChart)[0]!
    expect((overview.props('lanes') as Lane[]).map(lane => lane.label)).toEqual(['early', 'late'])
  })
})
