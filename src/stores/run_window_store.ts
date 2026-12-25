import { defineStore } from 'pinia'
import { computed, watch } from 'vue'
import {
  clampWindow, offeredPresets, presetIn, presetOf, windowName, type WindowPreset,
} from '@/components/runs/booking_period_window'
import { useContextStore } from '@/stores/context_store'
import { useRunReportsStore } from '@/stores/run_reports_store'
import { useSettingsStore } from '@/stores/settings_store'
import type { TimeWindow } from '@/types/timeline_types'

/** One scenario's stretch on the run's market clock, from its served first and last tick; null where it has none. */
interface ScenarioStretch {
  name: string
  stretch: TimeWindow | null
}

/** The preset a run of many scenarios opens on: a month where the run is longer, else the shortest offered. */
const OPENING_PRESET: WindowPreset = 'month'

/**
 * The window of time a run of many scenarios is read in (viewer#64): a stretch of the run's market
 * clock that the scenario list, the booking periods, the trade history, the orders and the run chart's
 * unit menu follow. Arrangement over served instants — the scenarios' first and last ticks — never a
 * figure. Held in the run's link (`window`); this store says what it means for the run on show.
 */
export const useRunWindowStore = defineStore('runWindow', () => {
  const context = useContextStore()
  const reports = useRunReportsStore()
  const settings = useSettingsStore()

  const scenarios = computed<ScenarioStretch[]>(() => (reports.scenarios?.units ?? []).map(unit => {
    const from = Date.parse(unit.first_tick_time)
    const to = Date.parse(unit.last_tick_time)
    // a scenario that never ran has no ticks, so no stretch to place it by
    return { name: unit.name, stretch: Number.isFinite(from) && Number.isFinite(to) ? { from, to } : null }
  }))

  /** The run's stretch: its earliest first tick to its latest last tick. Null where no scenario has one. */
  const scale = computed<TimeWindow | null>(() => {
    const stretches = scenarios.value.flatMap(entry => entry.stretch ?? [])
    if (!stretches.length) return null
    return { from: Math.min(...stretches.map(s => s.from)), to: Math.max(...stretches.map(s => s.to)) }
  })

  const presets = computed<WindowPreset[]>(() => scale.value ? offeredPresets(scale.value) : [])

  /**
   * Whether a window applies: more scenarios than the trade history summarises at (the setting), and a
   * run longer than the shortest preset — a window as long as the run would show the run again.
   */
  const applies = computed(() => scenarios.value.length > settings.settings.scenarioThreshold && presets.value.length > 0)

  /** The preset this run opens on. Null where none is offered. */
  const openingPreset = computed<WindowPreset | null>(() =>
    presets.value.includes(OPENING_PRESET) ? OPENING_PRESET : presets.value[presets.value.length - 1] ?? null)

  /** The window in force: the one asked for, kept inside the run; none for the whole run; the opening stretch where nothing was asked. */
  const window = computed<TimeWindow | null>(() => {
    const at = scale.value
    if (!applies.value || !at || !openingPreset.value) return null
    const asked = context.main.run.window
    if (asked === 'whole') return null
    if (asked) return clampWindow(asked, at)
    return presetIn(openingPreset.value, at.from, at)
  })

  /**
   * The scenarios on show in the window: those whose stretch reaches into it, and every one without a
   * stretch, which no window can place outside. Null where no window is in force — the whole run.
   */
  const inWindow = computed<string[] | null>(() => {
    const at = window.value
    if (!at) return null
    return scenarios.value
      .filter(entry => !entry.stretch || (entry.stretch.from < at.to && entry.stretch.to > at.from))
      .map(entry => entry.name)
  })

  /**
   * A focus named before any window was asked for — a copied link's, or one kept with the run — that the
   * opening stretch would hide: the scenario list would leave it out while every other panel showed it.
   * The window opens on the stretch holding the focus instead, written as asked, so that letting the focus
   * go afterwards moves nothing. With several scenarios in focus, the stretch of the earliest.
   */
  watch([applies, scale, () => context.main.run.window, () => context.main.run.units], () => {
    const at = scale.value
    const opening = window.value
    if (!applies.value || !at || !opening || !openingPreset.value || context.main.run.window !== null) return
    const focused = scenarios.value.flatMap(entry =>
      entry.stretch && context.main.run.units.includes(entry.name) ? [entry.stretch] : [])
    if (focused.every(stretch => stretch.from < opening.to && stretch.to > opening.from)) return
    context.setWindow(presetIn(openingPreset.value, Math.min(...focused.map(stretch => stretch.from)), at))
  }, { immediate: true })

  /** The offered preset the window is exactly, or null for one moved free. */
  const preset = computed(() => window.value && scale.value ? presetOf(window.value, scale.value) : null)

  /** The window's name, as the booking period timeline titles its frame. */
  const name = computed(() => window.value ? windowName(window.value, preset.value) : '')

  /** Sets the window; a scenario in focus outside it is let go, since nobody could see or undo it there. */
  function set(next: TimeWindow | 'whole'): void {
    context.setWindow(next)
    const shown = inWindow.value
    if (shown && context.main.run.units.some(unit => !shown.includes(unit))) context.clearUnits()
  }

  /** The next or the previous stretch: a calendar preset steps to its neighbour, a free window by its own length. */
  function step(direction: -1 | 1): void {
    const at = window.value
    const run = scale.value
    // at the run's edge a calendar neighbour would be a stretch that ends before it starts
    if (!at || !run || !canStep(direction)) return
    const named = preset.value
    if (named) {
      set(presetIn(named, direction > 0 ? at.to : at.from - 1, run))
      return
    }
    const length = at.to - at.from
    set(clampWindow({ from: at.from + direction * length, to: at.to + direction * length }, run))
  }

  /** A preset around the middle of the window in force, or from the run's start. */
  function choose(next: WindowPreset): void {
    const run = scale.value
    if (!run) return
    const at = window.value
    set(presetIn(next, at ? (at.from + at.to) / 2 : run.from, run))
  }

  /** The whole run, as asked for — the opening stretch does not come back for this run. */
  function clear(): void {
    set('whole')
  }

  /** Whether the window can step further that way, or stands at the run's edge. */
  function canStep(direction: -1 | 1): boolean {
    const at = window.value
    const run = scale.value
    if (!at || !run) return false
    return direction < 0 ? at.from > run.from : at.to < run.to
  }

  return { scenarios, scale, presets, applies, window, inWindow, preset, name, set, step, choose, clear, canStep }
})
