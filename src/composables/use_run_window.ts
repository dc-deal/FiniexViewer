import { inject, provide } from 'vue'
import type { InjectionKey } from 'vue'
import type { WindowPreset } from '@/components/runs/booking_period_window'
import type { TimeWindow } from '@/types/timeline_types'

/**
 * The run's window of time as a control sees it (viewer#64): whether one applies, what it is called,
 * how many scenarios it holds of how many, and the ways to move it. The run window store satisfies it;
 * a panel reads it through this channel, never through the store, as it reads its other context.
 */
export interface RunWindowChannel {
  /** Whether the run has enough scenarios, and is long enough, for a window at all. */
  readonly applies: boolean
  /** The window in force, on the run's market clock; null for the whole run. */
  readonly window: TimeWindow | null
  /** The scenarios in the window in force; null for the whole run. */
  readonly inWindow: string[] | null
  /** Every scenario of the run, with or without a stretch. */
  readonly scenarios: readonly { name: string }[]
  readonly presets: WindowPreset[]
  readonly preset: WindowPreset | null
  readonly name: string
  /** Sets the window: a frame dragged on the booking period timeline, or the whole run. */
  set: (window: TimeWindow | 'whole') => void
  step: (direction: -1 | 1) => void
  canStep: (direction: -1 | 1) => boolean
  choose: (preset: WindowPreset) => void
  clear: () => void
}

const RUN_WINDOW: InjectionKey<RunWindowChannel> = Symbol('run-window')

/** The host supplies the run's window for everything it renders. */
export function provideRunWindow(channel: RunWindowChannel): void {
  provide(RUN_WINDOW, channel)
}

const NO_WINDOW: RunWindowChannel = {
  applies: false,
  window: null,
  inWindow: null,
  scenarios: [],
  presets: [],
  preset: null,
  name: '',
  set: () => {},
  step: () => {},
  canStep: () => false,
  choose: () => {},
  clear: () => {},
}

/**
 * The run's window, or none where no host supplied one — a panel mounted on its own offers no window.
 * The host hands a reactive store, so what a template reads from it follows the window.
 */
export function useRunWindow(): RunWindowChannel {
  return inject(RUN_WINDOW, NO_WINDOW)
}
