import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useRunSectionsStore } from '@/stores/run_sections_store'
import { useContextStore } from '@/stores/context_store'
import { useRunsStore } from '@/stores/runs_store'
import { useRunReportsStore } from '@/stores/run_reports_store'
import type { SectionAbsence } from '@/types/api/absence_types'
import type {
  RunInfo,
  OrderHistoryReport,
  PortfolioReport,
  RunConfigReport,
  TradeHistoryReport,
  WarningsErrorsReport,
} from '@/types/api/report_types'
import type { ScenarioDetailsReport } from '@/types/api/scenario_types'
import type { SignalReport } from '@/types/api/signal_types'

const ABSENT: SectionAbsence = { absent: true, cause: 'artifact_not_produced', detail: 'This run does not write that section' }

describe('useRunSectionsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  /** Three responses, one question: what was declared, what it earned, what went wrong. */
  it('composes the roster from the declared, the earned and the failed', () => {
    const reports = useRunReportsStore()
    const roster = { units: [] } as unknown as ScenarioDetailsReport
    const portfolio = { units: [] } as unknown as PortfolioReport
    const failures = { warnings: [], errors: [] } as unknown as WarningsErrorsReport
    reports.scenarios = roster
    reports.portfolio = portfolio
    reports.warningsErrors = failures
    expect(useRunSectionsStore().sources['scenarioRoster'])
      .toEqual({ scenarios: roster, portfolio, warningsErrors: failures })
  })

  /**
   * A composed model built inside one literal was a new object whenever ANY section arrived, and a
   * panel watching it handed the reader's choices back. Apart, it changes only with its own parts.
   */
  it('keeps a composed model the same while an unrelated section arrives', () => {
    const reports = useRunReportsStore()
    reports.orderHistory = { orders: [] } as unknown as OrderHistoryReport
    const sections = useRunSectionsStore()
    const before = sections.sources['orders']
    reports.config = {} as RunConfigReport
    expect(sections.sources['orders']).toBe(before)
    reports.tradeHistory = { trades: [] } as unknown as TradeHistoryReport
    expect(sections.sources['orders']).not.toBe(before)
  })

  /** A run that read no signal source has nothing to say there: its section leaves, like Feed health. */
  it('hands the signal sources on only where the run read one', () => {
    const reports = useRunReportsStore()
    reports.signal = { run_id: 'r', units: [] }
    expect(useRunSectionsStore().sources['signal']).toBeNull()
    const read = { run_id: 'r', units: [{ source: 's' }] } as unknown as SignalReport
    reports.signal = read
    expect(useRunSectionsStore().sources['signal']).toEqual(read)
  })

  /**
   * A run whose accounts never fell below their peak, or one recorded before contract 66, lists no
   * drawdown period on any unit: its section leaves. One unit that fell is enough to hand it on.
   */
  it('hands the drawdown periods on only where a unit fell below its peak', () => {
    const reports = useRunReportsStore()
    const unit = (periods: number) => ({ name: `u${periods}`, account_drawdown_periods: Array.from({ length: periods }, (_, rank) => ({ rank: rank + 1 })) })
    reports.portfolio = { run_id: 'r', units: [unit(0), unit(0)] } as unknown as PortfolioReport
    expect(useRunSectionsStore().sources['drawdownPeriods']).toBeNull()
    const fell = { run_id: 'r', units: [unit(0), unit(2)] } as unknown as PortfolioReport
    reports.portfolio = fell
    expect(useRunSectionsStore().sources['drawdownPeriods']).toEqual(fell)
    reports.loadingPortfolio = true
    expect(useRunSectionsStore().pending['drawdownPeriods']).toBe(true)
  })

  it('says which sections are on their way, the summary standing for two', () => {
    useRunReportsStore().loadingTradeHistory = true
    useRunsStore().loadingSummary = true
    const pending = useRunSectionsStore().pending
    expect(pending['tradeHistory']).toBe(true)
    expect(pending['runSummary']).toBe(true)
    expect(pending['feedHealth']).toBe(true)
    expect(pending['broker']).toBe(false)
  })

  it('names every absence with its reason, the summary among them', () => {
    useRunReportsStore().absences = { broker: ABSENT }
    useRunsStore().summaryAbsence = ABSENT
    expect(useRunSectionsStore().absences).toEqual({ broker: ABSENT, runSummary: ABSENT })
  })

  describe('what a section reads', () => {
    /** The Orders panel draws with no pending funnel, but not without its orders. */
    it('takes the absence of a section from the slot it cannot do without', () => {
      useRunReportsStore().absences = { pendingOrders: ABSENT }
      expect(useRunSectionsStore().absenceOf('orders')).toBeNull()
      useRunReportsStore().absences = { orderHistory: ABSENT }
      expect(useRunSectionsStore().absenceOf('orders')).toEqual(ABSENT)
    })

    it('says every failure among the slots a section reads', () => {
      useRunReportsStore().errors = { pendingOrders: 'Could not load the pending orders: boom' }
      expect(useRunSectionsStore().failuresOf('orders')).toEqual(['Could not load the pending orders: boom'])
    })

    it('finds the summary in an older schema for both sections it feeds', () => {
      useRunsStore().summaryUnreadable = 'Written by an older schema.'
      const sections = useRunSectionsStore()
      expect(sections.unreadablesOf('runSummary')).toEqual(['Written by an older schema.'])
      expect(sections.unreadablesOf('feedHealth')).toEqual(['Written by an older schema.'])
    })

    it('names every section that reads a slot', () => {
      const readers = useRunSectionsStore().sectionsOfSlot('tradeHistory')
      expect(readers).toContain('trade-history')
      expect(readers).toContain('orders')
    })

    it('says a chosen run lacks a section only once it is known not to come', () => {
      useRunsStore().runs = [{ run_id: 'r1' } as RunInfo]
      useContextStore().selectRun('r1')
      const reports = useRunReportsStore()
      reports.loadingTradeHistory = true
      const sections = useRunSectionsStore()
      expect(sections.lacks('tradeHistory')).toBe(false)
      reports.loadingTradeHistory = false
      expect(sections.lacks('tradeHistory')).toBe(true)
    })
  })
})
