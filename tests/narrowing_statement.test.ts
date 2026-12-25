import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import NarrowingStatement from '@/components/NarrowingStatement.vue'
import { useContextStore } from '@/stores/context_store'
import { useRunReportsStore } from '@/stores/run_reports_store'
import { useSettingsStore } from '@/stores/settings_store'
import type { ScenarioDetailsReport } from '@/types/api/scenario_types'

function focusOn(unit: string): void {
  const context = useContextStore()
  context.selectRun('r1')
  context.toggleUnit(unit)
}

describe('NarrowingStatement', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  /** Where nothing is narrowed, the bar says nothing. */
  it('is empty while the whole run is shown', () => {
    expect(mount(NarrowingStatement).find('.narrowed-head').exists()).toBe(false)
  })

  /** The scenario in focus, named in the line — and in its title, for a panel too narrow to show it. */
  it('names the scenario in focus', () => {
    focusOn('EURUSD_a')
    const wrapper = mount(NarrowingStatement)
    expect(wrapper.text()).toContain('Only EURUSD_a')
    expect(wrapper.find('.narrowed-text').attributes('title')).toBe('Only EURUSD_a')
  })

  /** Claimed only where the roster arrived — its absence says nothing about a name. */
  it('says the name is not in this run, once the roster has arrived', () => {
    focusOn('gone')
    expect(mount(NarrowingStatement).text()).not.toContain('not in this run')

    useRunReportsStore().scenarios = { units: [{ name: 'EURUSD_a' }] } as unknown as ScenarioDetailsReport
    expect(mount(NarrowingStatement).text()).toContain('Only gone — not in this run')
  })

  /**
   * The run's window of time (viewer#64), said once where nothing is in focus: a run of many
   * scenarios opens on one, and the lists then hold a part of the run.
   */
  it('names the run\'s window where nothing is in focus, and shows the whole run again', async () => {
    useContextStore().selectRun('r1')
    useSettingsStore().setScenarioThreshold(1)
    useRunReportsStore().scenarios = { units: [
      { name: 'oct', first_tick_time: '2025-10-10T06:00:00+00:00', last_tick_time: '2025-10-10T07:00:00+00:00' },
      { name: 'feb', first_tick_time: '2026-02-10T10:00:00+00:00', last_tick_time: '2026-02-11T04:00:00+00:00' },
    ] } as unknown as ScenarioDetailsReport
    const wrapper = mount(NarrowingStatement)
    expect(wrapper.find('[data-narrowing="window"]').text()).toContain('Window')
    expect(wrapper.text()).toContain('1 of 2')

    await wrapper.find('[data-action="window-whole"]').trigger('click')
    expect(useContextStore().main.run.window).toBe('whole')
    expect(wrapper.find('.narrowed-head').exists()).toBe(false)
  })

  it('shows the whole run again', async () => {
    focusOn('EURUSD_a')
    const wrapper = mount(NarrowingStatement)
    await wrapper.find('button').trigger('click')
    expect(useContextStore().main.run.units).toEqual([])
  })
})
