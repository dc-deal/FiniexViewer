<script setup lang="ts">
import { computed } from 'vue'
import RuleHeading from '@/components/base/RuleHeading.vue'
import DrawdownPeriodTable from '@/components/runs/DrawdownPeriodTable.vue'
import { useScenarioSelection, isShown } from '@/composables/use_scenario_selection'
import type { PortfolioReport } from '@/types/api/report_types'
import { t } from '@/translate'

/**
 * The deepest drawdown periods of each account (viewer#65, their `portfolio` document): a block per
 * unit, headed by its name and currency, its periods beneath. One figure cannot tell an account that
 * fell 12 % once from one that fell 11 % five times; this section can. A unit that never fell below
 * its peak lists none and leaves no block, and a run where no unit lists any — one recorded before
 * contract 66 among them — has no such section: the sections store answers null for it.
 */
const props = defineProps<{
  model: PortfolioReport
}>()

const narrowing = useScenarioSelection()

/** The units on show that fell below their peak: the scenarios in focus, else the window's, else every one. */
const shown = computed(() => props.model.units
  .filter(unit => unit.account_drawdown_periods.length > 0 && isShown(narrowing.shown.value, unit.name)))
</script>

<template>
  <div class="drawdown-periods">
    <p v-if="!shown.length" class="hint">{{ t('The scenarios on show never fell below their peak') }}</p>
    <section v-for="unit in shown" :key="unit.name" class="drawdown-unit" :data-unit="unit.name">
      <RuleHeading>{{ unit.name }} · {{ unit.currency }}</RuleHeading>
      <DrawdownPeriodTable
        :periods="unit.account_drawdown_periods"
        :currency="unit.currency"
        :key-fields="unit.account_drawdown_periods_key"
      />
    </section>
  </div>
</template>

<style scoped>
.drawdown-periods {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

.drawdown-unit {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.hint {
  margin: 0;
  color: var(--color-text-secondary);
  font-family: monospace;
  font-size: var(--font-size-sm);
}
</style>
