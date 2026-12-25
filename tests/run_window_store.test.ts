import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { useContextStore } from '@/stores/context_store'
import { useRunReportsStore } from '@/stores/run_reports_store'
import { useRunWindowStore } from '@/stores/run_window_store'
import { useSettingsStore } from '@/stores/settings_store'
import type { ScenarioDetailsReport } from '@/types/api/scenario_types'

const DAY = 24 * 60 * 60 * 1000

/** Monday 2026-02-02 plus whole weeks: a scenario a week, each one trading day long. */
function mondays(count: number): { name: string, first_tick_time: string, last_tick_time: string }[] {
  return Array.from({ length: count }, (_, index) => {
    const from = Date.UTC(2026, 1, 2) + index * 7 * DAY
    return {
      name: `day_${index}`,
      first_tick_time: new Date(from).toISOString(),
      last_tick_time: new Date(from + 23 * 60 * 60 * 1000).toISOString(),
    }
  })
}

/** Ten weekly scenarios from 2026-02-02 to 2026-04-06, and one that never ran: no ticks, no stretch. */
function serveRun(units = [...mondays(10), { name: 'never_ran', first_tick_time: '', last_tick_time: '' }]): void {
  useContextStore().selectRun('r1')
  useRunReportsStore().scenarios = { units } as unknown as ScenarioDetailsReport
}

describe('useRunWindowStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  /** Six scenarios are what the trade history summarises at: a run of six reads as a whole. */
  it('applies only above the scenario threshold', () => {
    serveRun(mondays(6))
    const runWindow = useRunWindowStore()
    expect(runWindow.applies).toBe(false)
    expect(runWindow.window).toBeNull()
    expect(runWindow.inWindow).toBeNull()

    useSettingsStore().setScenarioThreshold(5)
    expect(runWindow.applies).toBe(true)
  })

  /** A run of many scenarios opens on its first month, and the lists hold that month's scenarios. */
  it('opens on the first month, holding the scenarios that reach into it', () => {
    serveRun()
    const runWindow = useRunWindowStore()
    expect(runWindow.presets).toEqual(['month', 'week'])
    expect(runWindow.window).toEqual({ from: Date.UTC(2026, 1, 2), to: Date.UTC(2026, 2, 1) })
    expect(runWindow.preset).toBe('month')
    expect(runWindow.name).toBe('Feb 2026')
    // a scenario without a stretch stands in every window — none can place it outside
    expect(runWindow.inWindow).toEqual(['day_0', 'day_1', 'day_2', 'day_3', 'never_ran'])
  })

  it('steps a calendar window to its neighbour, and not past the run', () => {
    serveRun()
    const runWindow = useRunWindowStore()
    expect(runWindow.canStep(-1)).toBe(false)

    runWindow.step(1)
    expect(runWindow.name).toBe('Mar 2026')
    expect(runWindow.inWindow).toEqual(['day_4', 'day_5', 'day_6', 'day_7', 'day_8', 'never_ran'])

    runWindow.step(1)
    expect(runWindow.name).toBe('Apr 2026')
    expect(runWindow.canStep(1)).toBe(false)
    const atEnd = runWindow.window
    runWindow.step(1)
    expect(runWindow.window).toEqual(atEnd)
  })

  /** A window dragged free steps by its own length and slides back at the run's edge rather than shrinking. */
  it('steps a free window by its length, kept inside the run', () => {
    serveRun()
    const runWindow = useRunWindowStore()
    runWindow.set({ from: Date.UTC(2026, 1, 10), to: Date.UTC(2026, 1, 20) })
    expect(runWindow.preset).toBeNull()

    runWindow.step(1)
    expect(runWindow.window).toEqual({ from: Date.UTC(2026, 1, 20), to: Date.UTC(2026, 2, 2) })

    runWindow.set({ from: Date.UTC(2026, 3, 1), to: Date.UTC(2026, 3, 5) })
    runWindow.step(1)
    const end = runWindow.scale!.to
    expect(runWindow.window).toEqual({ from: end - 4 * DAY, to: end })
  })

  it('keeps a stored window inside the run', () => {
    serveRun()
    useContextStore().setWindow({ from: Date.UTC(2027, 0, 1), to: Date.UTC(2027, 0, 8) })
    const runWindow = useRunWindowStore()
    const end = runWindow.scale!.to
    expect(runWindow.window).toEqual({ from: end - 7 * DAY, to: end })
  })

  it('chooses a preset around the middle of the window in force', () => {
    serveRun()
    const runWindow = useRunWindowStore()
    // the middle of February is Sunday the 15th: its week began on Monday the 9th
    runWindow.choose('week')
    expect(runWindow.window).toEqual({ from: Date.UTC(2026, 1, 9), to: Date.UTC(2026, 1, 16) })
    expect(runWindow.preset).toBe('week')
    expect(runWindow.inWindow).toEqual(['day_1', 'never_ran'])
  })

  /** The whole run, as asked for: the opening month does not come back for this run. */
  it('shows the whole run once asked, and the opening window again for another run', () => {
    serveRun()
    const runWindow = useRunWindowStore()
    runWindow.clear()
    expect(useContextStore().main.run.window).toBe('whole')
    expect(runWindow.window).toBeNull()
    expect(runWindow.inWindow).toBeNull()

    serveRun()
    expect(runWindow.name).toBe('Feb 2026')
  })

  /** Decision 2 of viewer#64: a scenario in focus outside the new window is let go, one inside it stays. */
  it('lets go of a focus the new window leaves out, and keeps one it holds', () => {
    serveRun()
    const context = useContextStore()
    const runWindow = useRunWindowStore()

    runWindow.step(1)
    context.toggleUnit('day_5')
    runWindow.set({ from: Date.UTC(2026, 2, 1), to: Date.UTC(2026, 2, 15) })
    expect(context.main.run.units).toEqual(['day_5'])

    runWindow.step(-1)
    expect(context.main.run.units).toEqual([])
  })

  /** A copied link names a focus and no window: the run opens on the stretch that holds the focus. */
  it('opens on the stretch that holds a focus named before any window was asked for', async () => {
    serveRun()
    const context = useContextStore()
    const runWindow = useRunWindowStore()
    // a focus the opening month holds leaves the window as it opened
    context.setUnits(['day_1'])
    await nextTick()
    expect(context.main.run.window).toBeNull()
    expect(runWindow.name).toBe('Feb 2026')

    serveRun()
    context.setUnits(['day_5'])
    await nextTick()
    expect(context.main.run.window).toEqual({ from: Date.UTC(2026, 2, 1), to: Date.UTC(2026, 3, 1) })
    expect(runWindow.name).toBe('Mar 2026')
    expect(runWindow.inWindow).toContain('day_5')

    // written as asked: letting the focus go moves nothing
    context.clearUnits()
    await nextTick()
    expect(runWindow.name).toBe('Mar 2026')
  })
})
