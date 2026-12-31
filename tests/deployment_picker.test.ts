import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import DeploymentPicker from '@/components/deployments/DeploymentPicker.vue'
import { deploymentCard } from '@/components/deployments/deployment_card'
import HoverCard from '@/components/base/HoverCard.vue'
import { useContextStore } from '@/stores/context_store'
import { useRunsStore } from '@/stores/runs_store'
import type { RunInfo } from '@/types/api/report_types'
import { useDeploymentsStore } from '@/stores/deployments_store'
import type { DeploymentRow } from '@/types/api/deployment_types'
import type { Figure } from '@/types/figure_types'
import { searchFor } from './facet_harness'

const BASE: DeploymentRow = {
  deployment_id: 'deploy_20260927_132812',
  bot: 'demo_btcusd_bot',
  bot_id: 'demo-btc',
  sessions: 1,
  sessions_without_figures: 0,
  sessions_failed: 0,
  first_started: '2026-09-27T13:28:12.700239Z',
  last_started: '2026-09-27T13:28:12.700239Z',
  currency: 'USD',
  net_pnl: -107.407375,
  max_drawdown: 597.3631312500002,
  max_drawdown_pct: 5.969935821483836,
  // null where nothing recorded them (contract 67) — a session recorded before
  account_drawdown_periods: null,
  account_drawdown_periods_key: ['rank'],
  drawdown_started_at: null,
  // null where no idle stretch EXISTS — one session has nothing between its sessions
  longest_gap_hours: null,
  changed: false,
  configuration_changed: false,
  code_summary: null,
  // the DISTINCT values of its sessions (contract 23): one entry is a deployment that stayed on
  // one side, both would be a rehearsal mixed with real money and `changed` by itself
  orders_to: ['simulated'],
}

function deployment(overrides: Partial<DeploymentRow> = {}): DeploymentRow {
  return { ...BASE, ...overrides }
}

/**
 * Seeds the store the way a loaded ledger would, INCLUDING the declared key — which is the point of
 * the store keeping it. A picker that hardcoded (deployment_id) would pass every test here except
 * the two-currency one.
 */
function mountPicker(rows: DeploymentRow[], key = ['deployment_id', 'currency']) {
  const store = useDeploymentsStore()
  store.deployments = rows
  store.deploymentsKey = key
  return mount(DeploymentPicker, {
    attachTo: document.body,
  })
}

function rows(wrapper: VueWrapper) {
  return wrapper.findAll('.record-row')
}

function cardDetails(wrapper: VueWrapper, index = 0): Figure[] {
  return wrapper.findAllComponents(HoverCard)[index]?.props('details') ?? []
}

function cardRows(wrapper: VueWrapper, index = 0): Record<string, string> {
  return Object.fromEntries(cardDetails(wrapper, index).map(row => [row.label, row.value]))
}

describe('DeploymentPicker', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  /**
   * The select this replaces showed two of the twelve fields a ledger row carries, and the other
   * ten only appeared once something had been chosen. A reader choosing a deployment is choosing
   * between its histories.
   */
  it('puts what a deployment DID on the row, not behind the choice', () => {
    const shown = rows(mountPicker([deployment()]))[0]!.text()
    expect(shown).toContain('demo_btcusd_bot')
    expect(shown).toContain('deploy_20260927_132812')
    expect(shown).toContain('-107.41 USD')
    // the drawdown as a magnitude, the same as everywhere else
    expect(shown).toContain('597.36 USD')
  })

  /**
   * ONE ROW PER LEDGER ROW. The response declares its key as (deployment_id, currency), so a bot
   * that booked in two account currencies has two rows carrying different money — and the select
   * had to fold them, because two options reading the same label are two things to a reader.
   */
  it('draws a row per account currency rather than folding them into one', () => {
    const wrapper = mountPicker([
      deployment({ currency: 'USD', net_pnl: -107.4 }),
      deployment({ currency: 'JPY', net_pnl: 250 }),
    ])
    expect(rows(wrapper)).toHaveLength(2)
    const text = wrapper.text()
    expect(text).toContain('-107.40 USD')
    expect(text).toContain('250.00 JPY')
  })

  /**
   * And the key comes from the RESPONSE. Keyed on the deployment alone, Vue would reuse one node
   * for two rows — so this is the assertion that the declaration is actually read.
   */
  it('reads the row identity from the key the ledger declared', () => {
    const wrapper = mountPicker(
      [deployment({ currency: 'USD' }), deployment({ currency: 'JPY' })],
      ['deployment_id', 'currency']
    )
    const keys = rows(wrapper).map(row => row.text())
    expect(new Set(keys).size).toBe(2)
  })

  it('says so plainly where the ledger lists nothing', () => {
    const wrapper = mountPicker([])
    expect(wrapper.text()).toContain('The ledger reports no deployments')
    expect(rows(wrapper)).toHaveLength(0)
  })

  it('chooses the deployment a row belongs to', async () => {
    const wrapper = mountPicker([deployment()])
    const select = vi.spyOn(useDeploymentsStore(), 'selectDeployment').mockResolvedValue()
    await rows(wrapper)[0]!.trigger('click')
    await flushPromises()
    expect(select).toHaveBeenCalledWith('deploy_20260927_132812')
  })

  /**
   * The list is a panel of its own (viewer#43): a pick chooses the deployment and says so — its
   * bundle shows it — and the list stays whole, the chosen row marked, as the run list does.
   */
  it('stays whole after a pick, marks the chosen row and says a deployment was chosen', async () => {
    const wrapper = mountPicker([deployment()])
    vi.spyOn(useDeploymentsStore(), 'selectDeployment').mockResolvedValue()
    await rows(wrapper)[0]!.trigger('click')
    expect(wrapper.emitted('chosen')).toHaveLength(1)

    useContextStore().selectDeployment('deploy_20260927_132812')
    await flushPromises()
    expect(rows(wrapper)).toHaveLength(1)
    expect(rows(wrapper)[0]!.classes()).toContain('picked')
  })

  describe('what the row leaves out, and where it went', () => {
    /**
     * The rank lives twice — on the column and on the cell — because the list owns the tracks
     * while this component owns the cells. A track given up under a cell that stayed would shift
     * every later cell into the wrong column.
     */
    it('gives every cell the rank its own column declares', () => {
      const wrapper = mountPicker([deployment()])
      const heads = wrapper.findAll('.record-head > span').map(n => n.attributes('data-rank'))
      const cells = wrapper.find('.record-row').findAll(':scope > span')
        .map(n => n.attributes('data-rank'))

      expect(heads).not.toHaveLength(0)
      expect(cells).toEqual(heads)
      // WHEN it last started, WHICH deployment, what it is called, what it earned
      expect(heads.filter(rank => rank === '1')).toHaveLength(4)
    })

    /** The date first, as on the run list (operator, 2026-11-13): a list of what ran is scanned by when. */
    it('puts when the deployment last started first, kept however narrow', () => {
      const wrapper = mountPicker([deployment()])
      expect(wrapper.find('.record-head > span').text()).toBe('Last started')
      const first = wrapper.find('.record-row').find(':scope > span')
      expect(first.classes()).toContain('deployment-when')
      expect(first.attributes('data-rank')).toBe('1')
      expect(first.text()).toContain('Sep')
    })

    it('offers a card on every row, titled by the row the ledger declared', () => {
      const wrapper = mountPicker([deployment({ currency: 'JPY' })])
      expect(wrapper.findAllComponents(HoverCard)).toHaveLength(1)
      expect(wrapper.findAllComponents(HoverCard)[0]?.props('title'))
        .toBe('deploy_20260927_132812 · JPY')
    })

    /**
     * `net_pnl` IS a sum over the sessions and `max_drawdown` is NOT — it is their maximum,
     * because each session carries the running decline against the peak the deployment had already
     * reached. That trap is the backend's own warning and the card repeats it where the figure is.
     */
    it('carries the drawdown caveat beside the drawdown', () => {
      const caveat = cardDetails(mountPicker([deployment()]))
        .find(row => row.label === 'Max account drawdown')
      expect(caveat?.value).toContain('597.36 USD')
      expect(caveat?.value).toContain('5.97%')
      expect(caveat?.title).toContain('never their sum')
    })

    /** The identity that does not move — stated, or absent on a profile that declares none. */
    it('names the bot id only where the profile declares one', () => {
      expect(cardRows(mountPicker([deployment()]))['Bot id']).toBe('demo-btc')
      expect(cardRows(mountPicker([deployment({ bot_id: '' })]))['Bot id']).toBeUndefined()
    })

    /**
     * Where everything is fine, nothing is printed: one stand throughout is the ordinary case and
     * says nothing. A configuration that MOVED changes how the figures beneath it must be read.
     */
    it('speaks about the configuration only where it moved', () => {
      const moved = cardRows(mountPicker([deployment({ changed: true, configuration_changed: true })]))
      expect(moved['Configuration']).toBe('moved between sessions')
      expect(cardRows(mountPicker([deployment()]))['Configuration'])
        .toBeUndefined()
    })

    /** Contract 47: `changed` with a held configuration is the code alone, and the card says how long ago. */
    it('says the code moved apart from the configuration, and how long ago', () => {
      const code = { code_stands: 3, sessions: 12, last_change_at: '2026-10-26T08:00:00+00:00', age_days: 5 }
      const rows = cardRows(mountPicker([deployment({ changed: true, code_summary: code })]))
      expect(rows['Configuration']).toBeUndefined()
      expect(rows['Code']).toBe('3 code stands · last moved 5 days ago')
      // whole days, so a 0 is a change of under a day
      const recent = cardRows(mountPicker([deployment({ changed: true, code_summary: { ...code, age_days: 0 } })]))
      expect(recent['Code']).toBe('3 code stands · last moved under a day ago')
      // where the start of that session could not be read the age is null with it
      const undated = cardRows(mountPicker([deployment({ changed: true, code_summary: { ...code, last_change_at: null, age_days: null } })]))
      expect(undated['Code']).toBe('3 code stands')
      expect(cardRows(mountPicker([deployment()]))['Code']).toBeUndefined()
    })

    it('marks a moved configuration on the row as well, and nothing where it held', () => {
      const marks = (row: Partial<DeploymentRow>) => mountPicker([deployment(row)]).findAll('.deployment-mark').map(mark => mark.text())
      const code = { code_stands: 2, sessions: 4, last_change_at: null, age_days: null }
      expect(marks({ changed: true, configuration_changed: true })).toEqual(['config'])
      // `changed` alone says nothing of which: the code moved here and the configuration held
      expect(marks({ changed: true, code_summary: code })).toEqual(['code'])
      expect(marks({ changed: true, configuration_changed: true, code_summary: code })).toEqual(['config', 'code'])
      expect(marks({})).toEqual([])
    })

    /**
     * An absent idle stretch is an absence. A deployment of one session has nothing BETWEEN its
     * sessions, and a `0.0 h` there would claim a measured stretch of no length.
     */
    it('states a missing idle stretch as absent rather than as zero', () => {
      const one = rows(mountPicker([deployment({ longest_gap_hours: null })]))[0]!.text()
      expect(one).toContain('n/a')
      expect(one).not.toContain('0.0 h')

      const several = rows(mountPicker([deployment({ longest_gap_hours: 26.5 })]))[0]!.text()
      expect(several).toContain('26.5 h')
    })
  })

  describe('narrowing the ledger', () => {
    function two() {
      return [
        deployment({ deployment_id: 'a', bot: 'alpha_bot', currency: 'USD', changed: true }),
        deployment({ deployment_id: 'b', bot: 'beta_bot', currency: 'JPY', changed: false }),
      ]
    }

    it('offers the bot and the currency as facets', () => {
      const labels = mountPicker(two()).findAll('.facet-trigger').map(node => node.text())
      expect(labels.some(label => label.includes('Bot'))).toBe(true)
      expect(labels.some(label => label.includes('Currency'))).toBe(true)
    })

    /**
     * And the bar DISABLES one that would change nothing rather than dropping it — a facet offering
     * a single value every row already carries is a control that does nothing while looking like it
     * works. One currency across the whole ledger is exactly that case, and it is the ordinary one
     * here: all three stored deployments book in USD.
     *
     * It used to be dropped, and that was worse. Whether a facet can narrow depends on what is
     * already PICKED, so the set of chips changed on every click and the bar reflowed under an open
     * dropdown — measured on screen 2026-10-08, the operator clicked a value and the menu they were
     * reading moved sideways. The bar keeps its shape now, which is the same decision the Panels
     * menu makes for a section a run does not have.
     */
    it('disables the currency facet where every deployment books in one, and keeps it in place', () => {
      const oneCurrency = [
        deployment({ deployment_id: 'a', bot: 'alpha_bot' }),
        deployment({ deployment_id: 'b', bot: 'beta_bot' }),
      ]
      const triggers = mountPicker(oneCurrency).findAll('.facet-trigger')
      const currency = triggers.find(node => node.text().includes('Currency'))
      expect(currency, 'the facet keeps its slot in the bar').toBeDefined()
      expect(currency!.attributes('disabled')).toBeDefined()
      // and the one that CAN narrow is left alone
      const bot = triggers.find(node => node.text().includes('Bot'))
      expect(bot!.attributes('disabled')).toBeUndefined()
    })

    /**
     * And a chip does not RESIZE when it is used, which is the same complaint with a second cause.
     * The count badge used to be drawn only once something was picked, so the chip grew at that
     * moment and every chip to its right slid along the bar — reported on screen 2026-10-08, one
     * day after the dropped facet above.
     *
     * jsdom computes no layout, so no width can be measured here. What it CAN hold is the
     * invariant that produces the width: every chip carries the slot whether or not it holds a
     * number, and the stylesheet gives that slot a fixed width. The browser measures the rest —
     * `run_selection.spec.ts` compares the bar's geometry across a pick.
     */
    it('keeps the count slot on every chip, picked or not', async () => {
      const wrapper = mountPicker(two())
      const chips = wrapper.findAll('.facet-trigger').length
      expect(wrapper.findAll('.facet-badge')).toHaveLength(chips)
      expect(wrapper.findAll('.facet-badge').every(node => node.text() === '')).toBe(true)

      // the options are teleported to the document, so the pick happens there
      await wrapper.findAll('.facet-trigger')
        .find(node => node.text().includes('Bot'))!
        .trigger('click')
      await flushPromises()
      document.querySelectorAll<HTMLElement>('.facet-option')[0]!.click()
      await flushPromises()

      expect(wrapper.findAll('.facet-badge')).toHaveLength(chips)
      // exactly one chip now counts, and the others still hold their empty slot
      expect(wrapper.findAll('.facet-badge').map(node => node.text()).filter(Boolean))
        .toEqual(['1'])
    })

    /**
     * `changed` is a boolean, and a facet offering `true` / `false` asks the reader to translate.
     * It earns a facet at all because it changes how a deployment's own figures must be read.
     */
    it('offers the configuration as words rather than as a boolean', () => {
      const wrapper = mountPicker(two())
      const trigger = wrapper.findAll('.facet-trigger')
        .find(node => node.text().includes('Configuration'))!
      expect(trigger.text()).not.toContain('true')
      expect(trigger.text()).not.toContain('false')
    })

    it('searches the id and the bot name', async () => {
      const wrapper = mountPicker(two())
      await searchFor(wrapper, 'beta')
      expect(rows(wrapper)).toHaveLength(1)
      expect(rows(wrapper)[0]!.text()).toContain('beta_bot')
    })
  })
})

/** The list's route does not state it: the row reads the run list, by the run's `parent_id`. */
describe('DeploymentPicker, a deployment without booked figures', () => {
  /** Contract 51: a deployment that has booked nothing is served one row, its currency null. */
  const notBooked = { currency: null, net_pnl: null, max_drawdown: null, max_drawdown_pct: null, bot_id: '' }

  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('lists it with dashes, never a zero and never the word null', () => {
    const wrapper = mountPicker([deployment(notBooked)])
    expect(rows(wrapper)).toHaveLength(1)
    expect(rows(wrapper)[0]!.text()).toContain('—')
    expect(rows(wrapper)[0]!.text()).not.toContain('null')
    expect(rows(wrapper)[0]!.text()).not.toContain('0.00')
  })

  it('leaves the currency out of its card, and offers no empty currency to filter by', () => {
    const row = deployment(notBooked)
    expect(deploymentCard(row).title).toBe(row.deployment_id)
    expect(cardRows(mountPicker([row]))['Net P&L']).toBe('—')
  })

  /**
   * Contract 51: a deployment that has booked counts its sessions without figures on its booked row,
   * and the viewer prints them after the row as the backend's console does — no row of our own.
   */
  it('counts the sessions without figures after the booked row, as the console prints them', () => {
    const wrapper = mountPicker([deployment({ sessions: 3, sessions_without_figures: 2, sessions_failed: 1 })])
    expect(rows(wrapper)).toHaveLength(1)
    expect(rows(wrapper)[0]!.text()).toContain('+2 without figures (1 failed)')
    expect(rows(wrapper)[0]!.find('.figure-cell').text()).toBe('3')
    expect(cardRows(wrapper)['Without figures']).toBe('2 sessions · 1 failed')
  })

  it('says nothing of them where there are none', () => {
    const wrapper = mountPicker([deployment()])
    expect(rows(wrapper)[0]!.text()).not.toContain('without figures')
    expect(cardRows(wrapper)['Without figures']).toBeUndefined()
  })

  it('keeps the row of a deployment that booked nothing at all, its counts after it', () => {
    const wrapper = mountPicker([deployment({ ...notBooked, sessions: 2, sessions_without_figures: 2 })])
    expect(rows(wrapper)[0]!.text()).toContain('+2 without figures')
    expect(rows(wrapper)[0]!.text()).not.toContain('failed')
  })
})

describe('DeploymentPicker, what is running now', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  const run = (over: Partial<RunInfo>) => ({ run_id: 'run_live', recording: 'current', parent_kind: 'deployment', parent_id: BASE.deployment_id, ...over }) as RunInfo

  it('marks the deployment with a recording session, and names the session in the card', () => {
    useRunsStore().runs = [run({})]
    const wrapper = mountPicker([deployment()])
    expect(wrapper.findAll('.deployment-recording').map(mark => mark.text())).toEqual(['', 'recording'])
    expect(wrapper.find('.deployment-recording').find('[data-icon="status-recording"]').exists()).toBe(true)
    expect(cardRows(wrapper)['Now']).toBe('recording · run_live')
  })

  it.each([
    ['one that ended', { recording: 'ended' }],
    ['a recording run of another deployment', { parent_id: 'deploy_other' }],
    ['a recording run that is no deployment\'s', { parent_kind: 'sweep' }],
  ])('marks nothing for %s', (_name, over) => {
    useRunsStore().runs = [run(over)]
    expect(mountPicker([deployment()]).find('.deployment-recording').exists()).toBe(false)
  })
})
