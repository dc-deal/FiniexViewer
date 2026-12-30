import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import HoverCard from '@/components/base/HoverCard.vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import ScenarioRosterPanel from '@/components/runs/ScenarioRosterPanel.vue'
import { provideFillsPanel } from '@/composables/use_fills_panel'
import { provideTestPositionLink, type TestPositionLink } from './position_link_harness'
import { setActivePinia, createPinia } from 'pinia'
import { provideTestSelection } from './scenario_selection_harness'
import { searchFor, sortBy } from './facet_harness'
import type {
  ScenarioDetailsReport, ScenarioRosterView, ScenarioRow,
} from '@/types/api/scenario_types'
import type {
  PortfolioReport, PortfolioUnitRow, WarningsErrorsReport,
} from '@/types/api/report_types'
import type { Figure } from '@/types/figure_types'

import portfolioFixture from './fixtures/portfolio.json'

let mounted: VueWrapper | null = null

const BASE: ScenarioRow = {
  name: 'ETHUSD_blocks_03',
  symbol: 'ETHUSD',
  data_broker_type: 'kraken_spot',
  market_type: 'crypto',
  account_currency: 'USD',
  account_currency_explicit: false,
  status: 'success',
  data_origin_classes: 'production',
  data_origin_evidence_grades: 'attested',
  price_bases: 'order_driven',
  data_format_versions: '1.0.5',
  modelled_spread: null,
  execution_time_ms: 120,
  ticks_processed: 4200,
  first_tick_time: '',
  last_tick_time: '',
  tick_timespan_seconds: 0,
  buy_signals: 1,
  sell_signals: 0,
  flat_signals: 0,
  trades_requested: 2,
  // per tick processed, in percent
  non_flat_signals: 1,
  non_flat_signal_pct: 100 / 4200,
  trades_requested_pct: 200 / 4200,
  // contract 57: how often the algo and a heartbeat decision ran — absent, as on a backtest recorded before
  algo_passes: null,
  ghost_passes: null,
  worker_count: 3,
  error_type: '',
  error_message: '',
}

function row(overrides: Partial<ScenarioRow> = {}): ScenarioRow {
  return { ...BASE, ...overrides }
}

function report(units: ScenarioRow[]): ScenarioDetailsReport {
  return {
    run_id: '20260927_092959_cd1d9b1e',
    units,
    data_brokers: [{
      data_broker_type: 'kraken_spot',
      market_type: 'crypto',
      scenario_count: units.length,
      symbols: ['ETHUSD'],
      price_bases: 'order_driven',
      data_origin_classes: 'production',
    }],
    keys: { units: ['name'], data_brokers: ['data_broker_type'] },
    scenario_count: units.length,
    completed_scenario_count: units.filter(unit => unit.status === 'success').length,
    failed_scenario_count: units.filter(unit => unit.status !== 'success').length,
  }
}

const MIXED = report([
  row({ name: 'eth_a', symbol: 'ETHUSD', market_type: 'crypto', ticks_processed: 10 }),
  row({ name: 'eth_b', symbol: 'ETHUSD', market_type: 'crypto', ticks_processed: 30 }),
  row({ name: 'gbp_a', symbol: 'GBPUSD', market_type: 'forex', account_currency: 'EUR',
    ticks_processed: 20 }),
  row({
    name: 'eth_broken',
    status: 'failed',
    error_type: 'ValidationError',
    error_message: 'Warmup for M30 has 1/20 bars (5%) — insufficient for stabilization.',
    ticks_processed: 0,
  }),
])

/**
 * The composed model the host hands the panel: the roster plus what each unit earned and what went
 * wrong with it. Portfolio and warnings default to absent, which is the honest default — a run
 * carries them separately and either may be missing.
 */
function view(
  scenarios: ScenarioDetailsReport = MIXED,
  portfolio: PortfolioReport | null = null,
  warningsErrors: WarningsErrorsReport | null = null
): ScenarioRosterView {
  return { scenarios, portfolio, warningsErrors }
}

/* the hint line reads the store that remembers what a reader dismissed, so a mount needs one */
function asView(model: ScenarioDetailsReport | ScenarioRosterView): ScenarioRosterView {
  return 'scenarios' in model ? model : view(model)
}


/** The section shown as a panel of its own: its host says so, as the dock's panel host does. */
function mountAsPanel(model: ScenarioDetailsReport | ScenarioRosterView = MIXED) {
  const Host = defineComponent({
    setup() {
      provideFillsPanel()
      return () => h(ScenarioRosterPanel, { model: asView(model) })
    },
  })
  mounted = mount(Host, { attachTo: document.body, global: { plugins: [createPinia()] } })
  return mounted
}

function mountPanel(model: ScenarioDetailsReport | ScenarioRosterView = MIXED) {
  mounted = mount(ScenarioRosterPanel, {
    props: { model: asView(model) },
    attachTo: document.body,
    global: { plugins: [createPinia()] },
  })
  return mounted
}

/**
 * A portfolio row for one unit, spread from the real capture so the test never has to keep a
 * hand-written mirror of a model with forty fields in step with the backend.
 */
function earning(name: string, overrides: Partial<PortfolioUnitRow> = {}): PortfolioUnitRow {
  return {
    ...(portfolioFixture.units[0] as PortfolioUnitRow),
    name,
    total_trades: 0,
    net_profit: 0,
    profit_factor: null,
    ...overrides,
  }
}

function portfolio(units: PortfolioUnitRow[]): PortfolioReport {
  return { run_id: 'r', keys: { units: ['name'], aggregates: ['currency'] }, units, aggregates: [] }
}

function rowNames(wrapper: VueWrapper): string[] {
  return wrapper.findAll('.roster-name').map(node => node.text())
}

/** The panel under a host that carries the narrowing, the way RunsView does. */
function mountWithSelection(
  model: ScenarioDetailsReport | ScenarioRosterView = MIXED,
  initial: string[] = [],
  inWindow: string[] | null = null
) {
  let unit!: ReturnType<typeof provideTestSelection>
  const Host = defineComponent({
    setup() {
      unit = provideTestSelection(initial, inWindow)
      return () => h(ScenarioRosterPanel, { model: asView(model) })
    },
  })
  mounted = mount(Host, {
    attachTo: document.body,
    global: { plugins: [createPinia()] },
  })
  return { wrapper: mounted, unit }
}

function headOf(wrapper: VueWrapper, name: string) {
  return wrapper.findAll('.record-row').find(node => node.text().startsWith(name))!
}

/** The facet panels are portalled, so a trigger is opened and the options read off the document. */
async function openFacet(wrapper: VueWrapper, label: string): Promise<HTMLElement[]> {
  const trigger = wrapper.findAll('.facet-trigger').find(node => node.text().includes(label))
  await trigger!.trigger('click')
  await flushPromises()
  return [...document.querySelectorAll<HTMLElement>('.facet-option')]
}

describe('ScenarioRosterPanel', () => {
  // each test gets its own hint store, so a dismissal in one cannot hide the line in the next
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    mounted?.unmount()
    mounted = null
  })

  it('lists every scenario the run declared, the ones that produced nothing included', () => {
    const wrapper = mountPanel()
    expect(rowNames(wrapper)).toHaveLength(4)
    expect(rowNames(wrapper)).toContain('eth_broken')
  })

  /**
   * The reason this section exists at all: a scenario that produced nothing appears in no other
   * per-unit response, so a reader comparing only those would never learn it was declared.
   */
  it('says up front how many produced nothing, above the filter', () => {
    const notice = mountPanel().find('.roster-notice')
    expect(notice.exists()).toBe(true)
    expect(notice.text()).toContain('1')
    expect(notice.text()).toContain('4')
    // the counts served beside the rows (contract 52), never the rows counted here
    const served = mountPanel({ ...MIXED, scenario_count: 9, failed_scenario_count: 2 }).find('.roster-notice')
    expect(served.text()).toContain('2 of 9')
  })

  /** In the bundle's column the list keeps its cap; as a panel of its own it takes what is left. */
  it('lets the list fill a panel of its own, and keeps its cap in the column', () => {
    expect(mountPanel().find('.scenario-roster').classes()).not.toContain('filling')
    mounted?.unmount()
    expect(mountAsPanel().find('.scenario-roster').classes()).toContain('filling')
  })

  /**
   * One quiet line, its pointer a link (operator, 2026-11-12): the reason is the backend's sentence in
   * Warnings & errors, and the link puts that section in front — where the run carries it at all.
   */
  it('points at Warnings & errors with a link that shows the section, and in words where there is none', async () => {
    let state: TestPositionLink | null = null
    const Host = defineComponent({
      setup() {
        state = provideTestPositionLink(null, ['warnings-errors'])
        return () => h(ScenarioRosterPanel, { model: asView(MIXED) })
      },
    })
    mounted = mount(Host, { attachTo: document.body, global: { plugins: [createPinia()] } })
    await mounted.find('.roster-notice [data-action="to-warnings"]').trigger('click')
    expect(state!.shown).toEqual(['warnings-errors'])
    mounted.unmount()

    // a host that cannot reach the section: the words stand, no link
    expect(mountPanel().find('.roster-notice [data-action="to-warnings"]').exists()).toBe(false)
    expect(mounted!.find('.roster-notice').text()).toContain('Warnings & errors')
  })

  it('stays silent where every scenario ran', () => {
    const wrapper = mountPanel(report([row(), row({ name: 'other' })]))
    expect(wrapper.find('.roster-notice').exists()).toBe(false)
  })

  /**
   * The reason is the backend's sentence, served again in Warnings & errors: printed on the row as
   * well, it took a screenful of the list for one failed scenario (operator, 2026-11-12).
   */
  it('leaves the reason to Warnings & errors and says so, the failed row marked', () => {
    const wrapper = mountPanel()
    expect(wrapper.find('.record-detail').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Warmup for M30')
    expect(wrapper.findAll('.record-row')).toHaveLength(4)
    expect(wrapper.find('.roster-notice').text()).toContain('produced nothing')
    expect(wrapper.find('.roster-notice').text()).toContain('Warnings & errors')
    expect(wrapper.find('.roster-state.failed').exists()).toBe(true)
  })

  describe('the facet bar over it', () => {
    /**
     * The chips come from `AppButton`, they are not a second button style that looks like one.
     * Sixty lines of CSS restated its four states here until the popover triggers could be wrapped
     * with `as-child`, and a second copy of a button contract drifts the moment the first changes.
     *
     * The trigger is a DISCLOSURE, so it carries the chosen look through `marked` and never
     * `aria-pressed`. The sort is a menu, and its trigger is a button like the chips.
     */
    it('builds its chips from AppButton rather than restating one', () => {
      const wrapper = mountPanel()
      for (const selector of ['.facet-trigger', '.facet-sort-trigger']) {
        const chips = wrapper.findAll(selector)
        expect(chips.length, selector).toBeGreaterThan(0)
        for (const chip of chips) expect(chip.classes(), selector).toContain('app-button')
      }
    })

    it('never announces a facet trigger as a toggle — it is a disclosure', async () => {
      const wrapper = mountPanel()
      const trigger = wrapper.findAll('.facet-trigger')[0]!
      expect(trigger.attributes('aria-pressed')).toBeUndefined()
      expect(trigger.attributes('aria-expanded')).toBeDefined()
    })

    it('narrows the list to a picked value', async () => {
      const wrapper = mountPanel()
      const options = await openFacet(wrapper, 'Symbol')
      options.find(node => node.textContent?.includes('GBPUSD'))!.click()
      await flushPromises()
      expect(rowNames(wrapper)).toEqual(['gbp_a'])
    })

    it('searches the scenario name', async () => {
      const wrapper = mountPanel()
      await searchFor(wrapper, 'broken')
      await flushPromises()
      expect(rowNames(wrapper)).toEqual(['eth_broken'])
    })

    /**
     * The count is read against the WHOLE roster, not against what is left — a filter that counts
     * only its own result can never tell a reader what it is hiding.
     */
    it('says how many of how many are shown', async () => {
      const wrapper = mountPanel()
      await searchFor(wrapper, 'eth')
      await flushPromises()
      expect(wrapper.find('.facet-count-label').text()).toContain('3')
      expect(wrapper.find('.facet-count-label').text()).toContain('4')
    })

    it('reorders without removing anything', async () => {
      const wrapper = mountPanel()
      await sortBy(wrapper, 'ticks')
      expect(rowNames(wrapper)).toEqual(['eth_b', 'gbp_a', 'eth_a', 'eth_broken'])
    })

    it('says so plainly where a narrowing leaves nothing', async () => {
      const wrapper = mountPanel()
      await searchFor(wrapper, 'nothing matches this')
      await flushPromises()
      expect(wrapper.find('.hint').text()).toContain('No scenario matches')
      expect(rowNames(wrapper)).toHaveLength(0)
    })

    /**
     * The narrowing outlives the sections that arrive after it. The host composes this model from
     * three responses that land one by one, so the object is new whenever the portfolio or the
     * warnings arrive — and watching that identity cleared a reader's narrowing on a run that had
     * not changed. Found 2026-10-12; the reset follows the run's own id now.
     */
    it('keeps the narrowing while the rest of the same run arrives', async () => {
      const wrapper = mountPanel()
      await searchFor(wrapper, 'broken')
      await flushPromises()

      await wrapper.setProps({ model: view(MIXED, portfolio([earning('eth_a')])) })
      await flushPromises()
      expect(rowNames(wrapper)).toEqual(['eth_broken'])
    })

    /**
     * `market_type` is empty on every run recorded before the backend added it. An empty string in
     * a dropdown reads as a category of its own, so the facet is DISABLED rather than offering one.
     *
     * It used to be dropped, and the bar then changed shape on every click — see
     * `FacetBar.vue`'s own note and the sibling case in `deployment_picker.test.ts`.
     */
    it('disables a facet no row states a value for', async () => {
      // the symbols DIFFER so that facet can still narrow — otherwise it would be disabled too,
      // by the rule below, and this test would stop proving what it is about
      const wrapper = mountPanel(report([
        row({ name: 'old_a', symbol: 'ETHUSD', market_type: '' }),
        row({ name: 'old_b', symbol: 'BTCUSD', market_type: '' }),
      ]))
      const triggers = wrapper.findAll('.facet-trigger')
      expect(triggers.find(node => node.text().includes('Symbol'))!.attributes('disabled'))
        .toBeUndefined()
      const market = triggers.find(node => node.text().includes('Market'))
      expect(market, 'it keeps its slot in the bar').toBeDefined()
      expect(market!.attributes('disabled')).toBeDefined()
    })

    /**
     * A control that does nothing is worse than one that is missing, because it looks like it
     * works — so it wears the disabled look and keeps its place. Measured over the 40 runs then on
     * this machine: `reporting` read `expected` on all forty and `app_version` read `1.4.0` on all
     * forty, two dropdowns that could never narrow.
     */
    it('disables a facet whose single value every row already carries', () => {
      const wrapper = mountPanel(report([
        row({ name: 'a', account_currency: 'USD' }),
        row({ name: 'b', account_currency: 'USD' }),
      ]))
      const currency = wrapper.findAll('.facet-trigger')
        .find(node => node.text().includes('Currency'))
      expect(currency).toBeDefined()
      expect(currency!.attributes('disabled')).toBeDefined()
    })

    // One value that only SOME rows carry still narrows — to exactly those rows.
    it('keeps a single value that not every row carries', () => {
      const wrapper = mountPanel(report([
        row({ name: 'a', market_type: 'crypto' }),
        row({ name: 'b', market_type: '' }),
      ]))
      const labels = wrapper.findAll('.facet-trigger').map(node => node.text())
      expect(labels.some(label => label.includes('Market'))).toBe(true)
    })

    it('forgets a narrowing when a different run is shown', async () => {
      const wrapper = mountPanel()
      await searchFor(wrapper, 'broken')
      await flushPromises()
      expect(rowNames(wrapper)).toHaveLength(1)

      // a different RUN, said by its id: a new roster object of the same run is only a section
      // arriving late, and that must keep the narrowing (see the test above)
      const another = { ...report([row({ name: 'fresh_one' })]), run_id: '20261012_074826_88026ae2' }
      await wrapper.setProps({ model: view(another) })
      await flushPromises()
      expect(rowNames(wrapper)).toEqual(['fresh_one'])
    })
  })

  /**
   * The roster is where a scenario is CHOSEN, because it is the only complete list — the one place
   * every scenario can be reached from, the ones that produced nothing included.
   */
  describe('choosing a scenario', () => {
    it('narrows to the scenario whose row was clicked', async () => {
      const { wrapper, unit } = mountWithSelection()
      await headOf(wrapper, 'eth_b').trigger('click')
      expect(unit.value).toEqual(['eth_b'])
    })

    it('clears the narrowing when the chosen row is clicked again', async () => {
      const { wrapper, unit } = mountWithSelection(MIXED, ['eth_b'])
      await headOf(wrapper, 'eth_b').trigger('click')
      expect(unit.value).toEqual([])
    })

    // A scenario that produced nothing is exactly the one a reader most wants to narrow to.
    it('lets a failed scenario be chosen like any other', async () => {
      const { wrapper, unit } = mountWithSelection()
      await headOf(wrapper, 'eth_broken').trigger('click')
      expect(unit.value).toEqual(['eth_broken'])
    })

    // Marked by a rule AND by aria-pressed — never by colour alone.
    it('marks the chosen row, and only that one', () => {
      const { wrapper } = mountWithSelection(MIXED, ['eth_b'])
      const picked = wrapper.findAll('.record-row.picked')
      expect(picked).toHaveLength(1)
      expect(picked[0]?.text()).toContain('eth_b')
      expect(headOf(wrapper, 'eth_b').attributes('aria-pressed')).toBe('true')
      expect(headOf(wrapper, 'eth_a').attributes('aria-pressed')).toBe('false')
    })

    /**
     * The run's window of time (viewer#64) narrows the rows and picks none: the window is a stretch
     * read, not a choice, and the scenario in focus stays the one the reader clicked.
     */
    it('lists the scenarios of the run\'s window, and picks none of them', async () => {
      const { wrapper, unit } = mountWithSelection(MIXED, [], ['eth_a', 'eth_broken'])
      expect(rowNames(wrapper)).toEqual(['eth_a', 'eth_broken'])
      expect(unit.value).toEqual([])
      expect(wrapper.findAll('.record-row.picked')).toHaveLength(0)

      await headOf(wrapper, 'eth_a').trigger('click')
      expect(unit.value).toEqual(['eth_a'])
      expect(rowNames(wrapper)).toEqual(['eth_a', 'eth_broken'])
    })

    // A panel mounted with no host behaves as it did before a selection existed.
    it('stays inert where no host supplied a selection', async () => {
      const wrapper = mountPanel()
      await headOf(wrapper, 'eth_b').trigger('click')
      expect(wrapper.findAll('.record-row.picked')).toHaveLength(0)
    })

    // ONE scenario in focus (operator, 2026-10-16): a reader works one case at a time, and the run
    // chart, which draws one unit, shows the same one the lists show
    it('moves the focus to the next scenario clicked, never collecting several', async () => {
      const { wrapper, unit } = mountWithSelection()
      await headOf(wrapper, 'eth_a').trigger('click')
      await headOf(wrapper, 'eth_b').trigger('click')
      expect(unit.value).toEqual(['eth_b'])
      expect(wrapper.findAll('.record-row.picked')).toHaveLength(1)
    })

    /**
     * A pick changes what is MARKED, never what stands where: a line naming the choice moved the
     * whole list under the pointer; the choice is said once, in the menu bar.
     */
    it('marks the choice on its rows only once something is picked', () => {
      const { wrapper } = mountWithSelection(MIXED, ['eth_a'])
      expect(wrapper.findAll('.record-row.picked')).toHaveLength(1)
      expect(wrapper.text()).not.toContain('scenario chosen')
    })
  })

  /**
   * The roster says what was DECLARED; what a scenario EARNED lives in the portfolio, a shorter
   * list. Joining them on the unit name is a documented foreign key, not an invention — and a
   * scenario the portfolio has no row for shows no figures rather than zeros, because "produced
   * nothing" and "earned nothing" are different statements.
   */
  describe('what each scenario produced', () => {
    const ROSTER = report([row({ name: 'winner' }), row({ name: 'loser' }), row({ name: 'absent' })])
    const EARNED = portfolio([
      earning('winner', { total_trades: 3, net_profit: 12.5, profit_factor: 2.4 }),
      earning('loser', { total_trades: 1, net_profit: -4.25, profit_factor: 0 }),
    ])

    /**
     * One scenario's row, read CELL BY CELL against the column headings.
     *
     * Not as running text any more, and that is the point of the columns: the currency a scenario
     * declares and the currency an amount is denominated in are both "USD", so a text probe for
     * what a unit EARNED matched what it merely WAS. Reading by heading cannot confuse the two.
     */
    function cellsFor(wrapper: VueWrapper, name: string): Record<string, string> {
      const labels = wrapper.findAll('.record-head > span').map(node => node.text())
      const row = wrapper.findAll('.record-row').find(node => node.text().includes(name))!
      const cells = row.findAll(':scope > span').map(node => node.text())
      return Object.fromEntries(labels.map((label, index) => [label, cells[index] ?? '']))
    }

    /**
     * The ACCOUNT half of a scenario, which is why the portfolio panel existed and is now gone:
     * the response carries fifty fields per unit and that panel printed seventeen. The four worth
     * a column are columns; the rest answer *what happened to this account* rather than *how do
     * these compare*, which is a question about ONE row and therefore a card.
     */
    it('carries the account the row has no width for', () => {
      const wrapper = mountPanel(view(ROSTER, portfolio([
        earning('winner', {
          total_trades: 3,
          initial_balance: 10_000,
          current_balance: 9_993.36,
          final_equity: 9_987.26,
          unrealized_pnl: -6.1,
          total_spread_cost: 2.74,
        }),
      ])))
      const card = wrapper.findAllComponents(HoverCard)[0]!
      const rows = Object.fromEntries(
        (card.props('details') as { label: string, value: string }[])
          .map(pair => [pair.label, pair.value])
      )
      expect(rows['Opened with']).toBe('10,000.00 EUR')
      expect(rows['Balance']).toBe('9,993.36 EUR')
      expect(rows['Final equity']).toBe('9,987.26 EUR')
      expect(rows['Unrealized']).toBe('-6.10 EUR')
      expect(rows['Spread']).toBe('2.74 EUR')
    })

    /** Contract 32: a unit that read data without a quote measured no spread — said, not shown as 0. */
    it('says a spread the data never measured is not recorded', () => {
      const wrapper = mountPanel(view(ROSTER, portfolio([earning('winner', { total_spread_cost: null })])))
      const details = wrapper.findAllComponents(HoverCard)[0]!.props('details') as { label: string, value: string, title?: string }[]
      const spread = details.find(pair => pair.label === 'Spread')!
      expect(spread.value).toBe('not recorded')
      expect(spread.title).toContain('no quote')
    })

    /**
     * Contract 33: such data is now given a modelled quote, and the card says what that cost and
     * how much of the data it covered — the factor, the estimator and the digest a hover away. Only
     * where it happened: a unit over recorded quotes has nothing to say here.
     */
    it('says what the modelled quotes cost and how much of the data they covered', () => {
      const modelledRoster = report([row({
        name: 'winner',
        modelled_spread: {
          factor: 1, estimator_version: 2, ticks_without_quote: 12_400, ticks_modelled: 12_340,
          median_spread_bps: 3.1, day_digest: 'f'.repeat(64),
        },
      })])
      const wrapper = mountPanel(view(modelledRoster, portfolio([
        earning('winner', { total_spread_cost: null, total_modelled_spread_cost: 4.5 }),
      ])))
      const details = wrapper.findAllComponents(HoverCard)[0]!.props('details') as Figure[]
      const pairs = Object.fromEntries(details.map(pair => [pair.label, pair]))
      expect(pairs['Modelled spread']?.value).toBe('4.50 EUR')
      expect(pairs['Ticks modelled']?.value).toBe(`${(12_340).toLocaleString()} of ${(12_400).toLocaleString()} without a quote · median 3.10 bps`)
      expect(pairs['Ticks modelled']?.title).toContain('f'.repeat(64))
    })

    /**
     * `drawdown_started_at` is an instant on the run's own clock since contract 54 — the replayed time
     * in a backtest — the clock of everything else in the card, so it names none and explains nothing.
     * Labelled as when a drawdown began, it read as when a decline set in.
     */
    it('says when the drawdown curve began, as an instant of the run', () => {
      const wrapper = mountPanel(view(ROSTER, portfolio([earning('winner', { drawdown_started_at: '2025-09-01T00:00:03+00:00' })])))
      const details = wrapper.findAllComponents(HoverCard)[0]!.props('details') as Figure[]
      const began = details.find(pair => pair.label === 'Drawdown curve began')!
      expect(began.value).toBe('2025-09-01 00:00:03Z')
      expect(began.title).toBeUndefined()
      expect(details.map(pair => pair.label)).not.toContain('Drawdown began')
    })

    it('says nothing of the drawdown start where a session ended before its first pass', () => {
      const wrapper = mountPanel(view(ROSTER, portfolio([earning('winner', { drawdown_started_at: '' })])))
      const labels = (wrapper.findAllComponents(HoverCard)[0]!.props('details') as Figure[]).map(pair => pair.label)
      expect(labels).not.toContain('Drawdown curve began')
    })

    it('says nothing of modelled quotes where the unit read recorded ones', () => {
      const wrapper = mountPanel(view(ROSTER, portfolio([earning('winner')])))
      const labels = (wrapper.findAllComponents(HoverCard)[0]!.props('details') as Figure[]).map(pair => pair.label)
      expect(labels).not.toContain('Modelled spread')
      expect(labels).not.toContain('Ticks modelled')
    })

    /**
     * What the venue CHARGED, where the `Fees` column cannot show it.
     *
     * `total_fees` is attributed like `net_pnl` — the trades this unit CLOSED — while
     * `fees_charged` counts every order, so a unit holding an open position was charged more than
     * the column says. Measured 2026-10-08 on a spot unit: the column read `0.00` while the venue
     * had taken 2.35 in taker fees, which reads as *this scenario was free*.
     *
     * Asserted in both directions, because the figure appearing on every row would be noise: on a
     * forex run the two agree and the card has nothing to add.
     */
    it('names what the venue charged where it exceeds what the closed trades cost', () => {
      const cardOf = (unit: PortfolioUnitRow) => {
        const card = mountPanel(view(ROSTER, portfolio([unit])))
          .findAllComponents(HoverCard)[0]!
        return Object.fromEntries(
          (card.props('details') as { label: string, value: string }[])
            .map(pair => [pair.label, pair.value])
        )
      }

      const differs = cardOf(earning('winner', {
        total_trades: 3, total_fees: 0, fees_charged: 2.36, taker_fee: 2.36,
      }))
      expect(differs['Charged']).toBe('2.36 EUR')
      // once: an unconditional `Fees charged` at the end of the card said it a second time
      expect(differs).not.toHaveProperty('Fees charged')

      // and absent where they agree: a figure on every row would be noise, and on a forex run the
      // two are equal. The captured fixture is itself the differing case, which is why this half
      // needs a unit built for it.
      const agrees = cardOf(earning('winner', {
        total_trades: 3, total_fees: 1.5, fees_charged: 1.5, taker_fee: 0,
      }))
      expect(agrees).not.toHaveProperty('Charged')
    })

    /** A scenario the portfolio has no row for has no account to describe. */
    it('offers no card where the portfolio has no row for the unit', () => {
      const wrapper = mountPanel(view(ROSTER, portfolio([earning('winner', { total_trades: 1 })])))
      // three scenarios, one of them earning — only that one is carded
      expect(wrapper.findAllComponents(HoverCard)).toHaveLength(1)
    })

    /**
     * The rank lives twice — on the column and on the cell — and it has to, because the list owns
     * the tracks while the caller owns the cells. A track given up under a cell that stayed would
     * shift every later cell into the wrong column, and nothing on screen would say so. This is
     * the guard against the two drifting apart.
     */
    it('gives every cell the rank its own column declares', () => {
      const wrapper = mountPanel(view(ROSTER, EARNED))
      const heads = wrapper.findAll('.record-head > span').map(n => n.attributes('data-rank'))
      const cells = wrapper.find('.record-row').findAll(':scope > span')
        .map(n => n.attributes('data-rank'))

      expect(heads).not.toHaveLength(0)
      expect(cells).toEqual(heads)
      // and the three a narrow list keeps are the ones worth keeping
      expect(heads.filter(rank => rank === '1')).toHaveLength(3)
    })

    it('shows what a unit earned beside what it was', () => {
      const cells = cellsFor(mountPanel(view(ROSTER, EARNED)), 'winner')
      // the W/L split rides in the same cell: contract 18 counts a trade that realised exactly
      // nothing as neither, so the two need not add up to the total
      expect(cells['Trades']).toContain('3')
      expect(cells['Net P&L']).toBe('12.50 EUR')
      expect(cells['PF']).toBe('2.40')
      // and what it WAS, on the same line
      expect(cells['Symbol']).toBe('ETHUSD')
      expect(cells['Broker']).toBe('kraken_spot')
    })

    /**
     * A column headed "Trades" needs no noun in its cells — that is the heading's job, and
     * repeating it on every row is the ink a table spends on itself. The pluralisation rule the
     * prose version carried lives on where prose remains; `translate.test.ts` holds it.
     */
    it('states a count as a bare figure under its own heading', () => {
      const cells = cellsFor(mountPanel(view(ROSTER, EARNED)), 'loser')
      expect(cells['Trades']).toContain('1')
      expect(cells['Net P&L']).toBe('-4.25 EUR')
    })

    it('shows NO earned figures for a unit the portfolio has no row for', () => {
      const cells = cellsFor(mountPanel(view(ROSTER, EARNED)), 'absent')
      expect(cells['Trades']).toBe('')
      expect(cells['Net P&L']).toBe('')
      expect(cells['PF']).toBe('')
      // what it WAS is still stated — the roster is the complete list whatever the portfolio holds
      expect(cells['Symbol']).toBe('ETHUSD')
    })

    it('shows no earned figures at all where the run carries no portfolio', () => {
      const cells = cellsFor(mountPanel(view(ROSTER, null)), 'winner')
      expect(cells['Trades']).toBe('')
      expect(cells['Net P&L']).toBe('')
    })

    // The response declares `keys.errors: ["name"]` — ONE row per unit — so a count could only
    // ever be 0 or 1. A per-unit WARNING can repeat, and is counted; a run-wide one is not shown
    // here at all, or one notice would appear against forty scenarios.
    it('marks a unit-scoped warning and ignores a run-wide one', () => {
      const warnings: WarningsErrorsReport = {
        run_id: 'r',
        keys: { errors: ['name'], warnings: [] },
        errors: [],
        error_unit_count: 0,
        warnings: [
          { tier: 'major', scope: 'run', message: 'STRESS TEST ACTIVE', check: 'stress_test', domain: 'setup' },
          { tier: 'minor', scope: 'winner', message: 'thin warmup', check: '', domain: '' },
          { tier: 'minor', scope: 'winner', message: 'and again', check: '', domain: '' },
        ],
        outcome: {
          run_outcome: 'success', failed_count: 0, total_units: 3, failed_unit_names: [],
          first_failure_name: '', first_failure_error: '', emergency_reason: '',
          shutdown_mode: '', operator_interrupted: false, refused_at_first_tick: false,
          error_count: null, warning_count: null, log_warning_count: null,
          succeeded_count: 3, success_rate_pct: 100, batch_status: 'success',
          first_failure_messages: [], first_failure_more_messages: 0, other_failed_count: 0,
        },
      }
      const wrapper = mountPanel(view(ROSTER, EARNED, warnings))
      const marks = wrapper.findAll('.roster-mark.warned')
      expect(marks).toHaveLength(1)
      expect(marks[0]?.text()).toContain('2')
    })

    it('sorts by net P&L, putting a unit with no row last rather than at zero', async () => {
      const wrapper = mountPanel(view(ROSTER, EARNED))
      await sortBy(wrapper, 'net P&L')
      expect(rowNames(wrapper)).toEqual(['winner', 'loser', 'absent'])
    })

    /**
     * The TICK TIMESPAN — the market time a scenario processed — is what says how BIG it was, the
     * operator's own reason for wanting it. Both the figure and the word are the backend's.
     */
    it('sorts by the tick timespan', async () => {
      const wrapper = mountPanel(view(report([
        row({ name: 'short', tick_timespan_seconds: 600 }),
        row({ name: 'long', tick_timespan_seconds: 200_000 }),
        row({ name: 'middle', tick_timespan_seconds: 21_600 }),
      ])))
      await sortBy(wrapper, 'tick timespan')
      expect(rowNames(wrapper)).toEqual(['long', 'middle', 'short'])
    })

    /**
     * The same formatter the run list and the executive summary use, so one concept reads one way
     * wherever it appears — it was this panel's own compact form until 2026-09-30.
     */
    it('shows the tick timespan in units a reader takes in', () => {
      const short = mountPanel(view(report([row({ name: 'a', tick_timespan_seconds: 21_600 })])))
      expect(cellsFor(short, 'a')['Tick timespan']).toBe('6.0 h')

      const long = mountPanel(view(report([row({ name: 'b', tick_timespan_seconds: 417_600 })])))
      expect(cellsFor(long, 'b')['Tick timespan']).toBe('116.0 h (4.8 days)')
    })

    /**
     * Execution time is the MACHINE's figure and was withheld until contract 13, where the field
     * stopped carrying seconds under a millisecond name. It is shown beside the tick timespan and
     * must never be confused with it — the two answer different questions about the same scenario.
     */
    it('sorts by the execution time', async () => {
      const wrapper = mountPanel(view(report([
        row({ name: 'quick', execution_time_ms: 120 }),
        row({ name: 'slow', execution_time_ms: 2600 }),
        row({ name: 'middling', execution_time_ms: 700 }),
      ])))
      await sortBy(wrapper, 'execution time')
      expect(rowNames(wrapper)).toEqual(['slow', 'middling', 'quick'])
    })

    it('reads the execution time in milliseconds below a second and in seconds above', () => {
      const wrapper = mountPanel(view(report([
        row({ name: 'a', execution_time_ms: 513.36 }),
        row({ name: 'b', execution_time_ms: 2601.07 }),
      ])))
      expect(cellsFor(wrapper, 'a')['Took']).toBe('513 ms')
      expect(cellsFor(wrapper, 'b')['Took']).toBe('2.6 s')
    })

    /**
     * Neither facet infers a category: "traded" is whether a stated count is zero, and the result
     * is the SIGN of a stated figure — the polarity this project already renders as a colour.
     */
    it('offers activity and result as facets, claiming no row that states neither', () => {
      const wrapper = mountPanel(view(ROSTER, EARNED))
      const labels = wrapper.findAll('.facet-trigger').map(node => node.text())
      expect(labels.some(l => l.includes('Activity'))).toBe(true)
      expect(labels.some(l => l.includes('Result'))).toBe(true)
    })

    it('disables the result facet where no unit traded', () => {
      const idle = portfolio([earning('winner'), earning('loser')])
      const wrapper = mountPanel(view(ROSTER, idle))
      const result = wrapper.findAll('.facet-trigger')
        .find(node => node.text().includes('Result'))
      expect(result, 'it keeps its slot rather than vanishing').toBeDefined()
      expect(result!.attributes('disabled')).toBeDefined()
    })
  })
})
