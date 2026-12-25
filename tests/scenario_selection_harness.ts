import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import { provideScenarioSelection } from '@/composables/use_scenario_selection'
import { toggledFocus } from '@/stores/context_store'

/**
 * A scenario narrowing for a test host, behaving the way `RunsView` does.
 *
 * Shared rather than rebuilt in each panel test: four suites mount a panel under a host that
 * carries the narrowing, and four copies of the toggle logic would drift the moment the channel
 * changes — which it already did once, from one name to a list.
 *
 * Call inside a host component's `setup`, then assert against the returned ref.
 */
export function provideTestSelection(initial: string[] = [], inWindow: string[] | null = null): Ref<string[]> {
  const units = ref<string[]>([...initial])
  provideScenarioSelection({
    units,
    // the focus where there is one, else the window's scenarios — as the run report's channels have it
    shown: computed(() => units.value.length ? units.value : inWindow),
    inWindow: computed(() => inWindow),
    toggle: (unit: string) => { units.value = toggledFocus(units.value, unit) },
  })
  return units
}
