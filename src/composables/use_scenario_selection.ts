import { computed, inject, provide } from 'vue'
import type { ComputedRef, InjectionKey, Ref } from 'vue'

/** The scenarios a reader has narrowed to, and the only ways to change that. */
export interface ScenarioSelection {
  /** The scenarios in focus — what the reader CHOSE. EMPTY means none chosen, never "nothing". */
  units: Ref<string[]> | ComputedRef<string[]>
  /**
   * The scenarios ON SHOW (viewer#64): the focus where there is one, else those of the run's window of
   * time. Null is the whole run; an EMPTY list is a window holding none. A list FILTERS by this, so a
   * window narrows it without reading as a choice — the scenario list picks by `units` alone.
   */
  shown: Ref<string[] | null> | ComputedRef<string[] | null>
  /** The scenarios of the run's window of time alone, the focus aside; null where no window is in force. */
  inWindow: Ref<string[] | null> | ComputedRef<string[] | null>
  /** Adds a scenario to the narrowing, or takes it out again. */
  toggle: (unit: string) => void
}

const SCENARIO_SELECTION: InjectionKey<ScenarioSelection> = Symbol('scenario-selection')

/**
 * The host supplies the narrowing for everything it renders.
 *
 * Ambient rather than a prop, for the same reason the display preferences are: it applies to every
 * panel, only some act on it, and a prop on `<component :is>` would hang a stray attribute on the
 * ones that do not declare it. A panel still receives its MODEL as a prop — that half of the
 * contract is what keeps one component usable for a stored run and for a streamed frame later.
 *
 * The channel carries the WRITERS too, because the roster changes the selection. Routed back as an
 * event, the generic panel shell would have to forward a run-specific emit, which is the domain
 * leaking into the part that must not know it.
 */
export function provideScenarioSelection(selection: ScenarioSelection): void {
  provide(SCENARIO_SELECTION, selection)
}

const WHOLE_RUN: ScenarioSelection = {
  units: computed(() => []),
  shown: computed(() => null),
  inWindow: computed(() => null),
  toggle: () => {},
}

/**
 * The narrowing in force, or the whole run where no host supplied one — so a panel mounted on its
 * own behaves exactly as it did before a selection existed.
 */
export function useScenarioSelection(): ScenarioSelection {
  return inject(SCENARIO_SELECTION, WHOLE_RUN)
}

/**
 * Does this row belong to what is on show? Null — the whole run — admits everything, so the one
 * predicate serves both states without a branch at every call site; an empty list, a window holding
 * no scenario, admits nothing.
 */
export function isShown(shown: string[] | null, name: string): boolean {
  return shown === null || shown.includes(name)
}
