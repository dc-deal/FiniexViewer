import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import AggregatedPortfolioPanel from '@/components/runs/AggregatedPortfolioPanel.vue'
import FigureBlock from '@/components/base/FigureBlock.vue'
import type {
  AggregatedCurrency,
  AggregatedPortfolioReport,
} from '@/types/api/report_types'
import type { Figure } from '@/types/figure_types'
import aggregatedFixture from './fixtures/aggregated_portfolio.json'
import { provideTestSelection } from './scenario_selection_harness'

/**
 * The fold of a run over its scenarios, and the panel's whole discipline is what it LEAVES OUT: the
 * response carries 42 fields per currency on top of a 21-field headline, and almost all of the
 * headline is `run-summary` again — which the Executive Summary already shows.
 */
const REPORT: AggregatedPortfolioReport = aggregatedFixture
const ROW: AggregatedCurrency = REPORT.currencies[0]!

function mountPanel(model: AggregatedPortfolioReport = REPORT) {
  return mount(AggregatedPortfolioPanel, { props: { model } })
}

/**
 * Every figure the panel drew for ONE currency, as label -> value.
 *
 * **Scoped to a single `.aggregate` section, and that is not tidiness.** It used to flatten every
 * FigureBlock in the panel, which was correct only while the captured run held ONE currency. The
 * 2026-10-08 capture holds two, and `Object.fromEntries` then let the last section win per label —
 * so the helper returned a MIXTURE: `Highest equity` from EUR beside `Maker / taker` from USD,
 * silently, with every assertion still reading like a statement about one account.
 */
/**
 * The figures of ONE currency section, found through the TYPED wrapper and narrowed by containment.
 *
 * Going through the section's DOM wrapper instead would lose the component typing and make every
 * callback an implicit `any` — the opposite of what this file is for.
 */
function figurePairs(wrapper: ReturnType<typeof mountPanel>, at = 0): Figure[] {
  const section = wrapper.findAll('.aggregate')[at]!.element
  return wrapper.findAllComponents(FigureBlock)
    .filter(block => section.contains(block.element))
    .flatMap(block => block.props('figures') ?? [])
}

function figures(wrapper: ReturnType<typeof mountPanel>, at = 0): Record<string, string> {
  return Object.fromEntries(figurePairs(wrapper, at).map(pair => [pair.label, pair.value]))
}

function withRow(changes: Partial<AggregatedCurrency>): AggregatedPortfolioReport {
  return { ...REPORT, currencies: [{ ...ROW, ...changes }] }
}

function withFold(changes: Partial<AggregatedCurrency['combined']>): AggregatedPortfolioReport {
  return withRow({ combined: { ...ROW.combined, ...changes } })
}

describe('AggregatedPortfolioPanel', () => {
  /**
   * The run's money inside the bundle's dashed frame read as the scenario in focus's own. Marked as
   * the summary is, on the first currency's line, and silent where nothing is narrowed.
   */
  it('marks its figures as the whole run while a scenario is in focus', () => {
    const Host = defineComponent({
      setup() {
        provideTestSelection(['unit_a'])
        return () => h(AggregatedPortfolioPanel, { model: REPORT })
      },
    })
    const marks = mount(Host).findAll('.scope .scope')
    expect(marks).toHaveLength(1)
    expect(marks[0]!.attributes('title')).toContain('every scenario')
    expect(mountPanel().findAll('.scope .scope')).toHaveLength(0)
  })

  it('names the currency and how many scenarios were folded into it', () => {
    expect(mountPanel().find('.scope').text()).toContain('EUR')
    expect(mountPanel().find('.scope').text()).toContain('4 scenarios')
  })

  /**
   * The run-wide cost split. The per-unit version is in the scenario roster's card; this total
   * exists nowhere else, and it is the half of the result a net figure hides.
   */
  describe('what the run paid', () => {
    it('shows the split rather than only the total', () => {
      const shown = figures(mountPanel())
      expect(shown['Spread cost']).toBe('7.93 EUR')
      expect(shown['Commission']).toBe('0.00 EUR')
      expect(shown['Swap']).toBe('0.00 EUR')
    })

    /** Two zeroes on a forex run are noise; on a spot run they are the whole cost. */
    it('shows the maker and taker halves only where a fee of that kind was charged', () => {
      // the captured run holds BOTH cases, one per currency: the forex EUR account was
      // charged neither, the spot USD account was charged a taker fee
      expect(figures(mountPanel(), 0)['Maker / taker']).toBeUndefined()
      expect(figures(mountPanel(), 1)['Maker / taker']).toBe('0.00 USD / 33.89 USD')
    })

    /** The spread cost over the trades: money per trade, which their figures divide out to exactly. */
    it('says the average spread in the account currency', () => {
      const row = REPORT.currencies[0]!
      const spread = figurePairs(mountPanel()).find(pair => pair.label === 'Avg spread')
      expect(spread?.value).toBe(`${row.combined.avg_spread!.toFixed(2)} ${row.currency}`)
      expect(spread?.title).toBeUndefined()
    })

    /** Contract 32: null as soon as one unit read data without a quote — not a spread of zero. */
    it('says a spread the data never measured is not recorded, and why', () => {
      const pairs = figurePairs(mountPanel(withFold({ total_spread_cost: null, avg_spread: null })))
      for (const label of ['Spread cost', 'Avg spread']) {
        const pair = pairs.find(entry => entry.label === label)!
        expect(pair.value, label).toBe('not recorded')
        expect(pair.title, label).toContain('no quote')
      }
    })

    /** Contract 33: what the modelled quotes cost, beside the spread — and only where it is not 0. */
    it('names the modelled spread beside the measured one where any was charged', () => {
      const modelled = figurePairs(mountPanel(withFold({ total_spread_cost: null, total_modelled_spread_cost: 6.25 })))
        .find(pair => pair.label === 'Modelled spread')
      expect(modelled?.value).toContain('6.25')
      expect(modelled?.title).toContain('modelled')
      expect(figurePairs(mountPanel()).map(pair => pair.label)).not.toContain('Modelled spread')
    })
  })

  describe('the account, and the distinctions a reader gets wrong without it', () => {
    /**
     * `highest_equity` is the highest peak ANY account reached. `max_equity` in the summary belongs
     * to the account that fell DEEPEST, which is a different account — so the two are different
     * numbers about different things, and only this one names where it happened.
     */
    it('tells the highest peak from the deepest account own peak', () => {
      const peak = figurePairs(mountPanel()).find(pair => pair.label === 'Highest equity, any account')
      expect(peak?.value).toBe('10,003.10 EUR')
      expect(peak?.title).toContain('fell deepest')
      expect(figures(mountPanel())['Reached by']).toBe('EURGBP_refusals_02')
    })

    /** Realised against valued: the two differ by exactly the unrealised movement. */
    it('puts the realised balance beside its own caveat', () => {
      const balance = figurePairs(mountPanel()).find(pair => pair.label === 'Final balance')
      expect(balance?.value).toBe('40,003.95 EUR')
      expect(balance?.title).toContain('Realised only')
    })

    it('carries the balance change as a magnitude and a percentage together', () => {
      expect(figures(mountPanel())['Balance change']).toBe('3.95 EUR (0.0099%)')
    })

    it('shows the averages behind the profit factor, and the direction split', () => {
      const shown = figures(mountPanel())
      expect(shown['Avg win / loss']).toBe('0.68 EUR / 0.06 EUR')
      expect(shown['Long / short']).toBe('6 / 2')
    })

    /** Undefined rather than zero: a run with no decline has nothing to recover from. */
    it('states an undefined recovery factor as n/a', () => {
      expect(figures(mountPanel())['Recovery factor']).toBe('n/a')
      expect(figures(mountPanel(withFold({ recovery_factor: 2.5 })))['Recovery factor']).toBe('2.50')
    })
  })

  describe('spot holdings', () => {
    /**
     * A spot account is an INVENTORY, so its worth is an estimate: the quote balance plus the base
     * holding valued at a price. The backend says so by serving `last_price` beside it, and the
     * word stays on screen.
     */
    it('says the worth of a spot account is estimated', () => {
      // section 1, because the captured run's FIRST currency is a forex account now
      const shown = figures(mountPanel(), 1)
      expect(shown['Estimated now']).toBe('2,978.12 USD')
      expect(shown['At the start']).toBe('3,003.88 USD')
      expect(shown['Base asset held']).toBe('yes')
    })

    it('draws no holdings block for a currency that is not spot', () => {
      const shown = figures(mountPanel(withRow({ is_spot: false })))
      expect(shown['Estimated now']).toBeUndefined()
      // and what is not about the account model is unaffected
      expect(shown['Highest equity, any account']).toBe('10,003.10 EUR')
    })
  })

  /**
   * A currency holding BOTH account models folds two different kinds of account into one set of
   * figures, and the backend says so itself. Silent otherwise, because one model is the ordinary
   * case and has nothing to caveat.
   */
  describe('a currency that mixes account models', () => {
    it('says the figures fold two models together', () => {
      const text = mountPanel(withRow({ is_mixed: true })).find('.notice').text()
      expect(text).toContain('margin and spot accounts together')
    })

    it('is silent where the currency holds one model', () => {
      expect(mountPanel().find('.notice').exists()).toBe(false)
    })
  })

  /**
   * What the panel deliberately does NOT print, because the Executive Summary already does or
   * another route owns it. Measured field by field on 2026-09-30; this is the guard against the
   * panel quietly growing back into a second copy of the summary.
   */
  describe('what it leaves out', () => {
    it('repeats no figure the executive summary already states', () => {
      const shown = figures(mountPanel())
      for (const label of ['Net P&L', 'Win rate', 'Profit Factor', 'Highest equity', 'Trades']) {
        expect(shown[label]).toBeUndefined()
      }
    })

    /** The pending block is the `pending-orders` route's subject and would pre-empt it. */
    it('shows no pending-order or latency figure', () => {
      const labels = Object.keys(figures(mountPanel())).join(' ').toLowerCase()
      expect(labels).not.toContain('latency')
      expect(labels).not.toContain('pending')
    })

    /** `spot_scenarios[]` is a list of eight rows, not a figure — and the roster names them. */
    it('draws no per-scenario inventory table', () => {
      expect(mountPanel().findAll('.record-row')).toHaveLength(0)
    })
  })

  it('draws a block per account currency', () => {
    const two = {
      ...REPORT,
      currencies: [ROW, { ...ROW, currency: 'JPY' }],
    }
    expect(mountPanel(two).findAll('.aggregate')).toHaveLength(2)
  })
})
