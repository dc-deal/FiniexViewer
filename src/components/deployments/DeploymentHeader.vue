<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/base/AppButton.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import HelpTip from '@/components/base/HelpTip.vue'
import DrawdownPeriodTable from '@/components/runs/DrawdownPeriodTable.vue'
import {
  bookedAmount, drawdownFigure, duration, signClass, utcInstant, utcSpan,
} from '@/components/runs/report_format'
import { useViewExpanded } from '@/composables/use_panel_view'
import type { DeploymentRow } from '@/types/api/deployment_types'
import { plural, t } from '@/translate'

/**
 * The ledger's own figures for one deployment in one account currency. One line per currency,
 * because a P&L added over two currencies is not a number — and these are shown rather than
 * recomputed from the sessions, where `max_drawdown` is a maximum that must never be summed.
 *
 * Each figure once (operator, 2026-10-20): the sessions are counted in the line above, for the
 * whole deployment; the bot id is on the chosen line's card; and whether the configuration moved
 * is the advisory's to say, above the table.
 */
const props = defineProps<{
  /**
   * The ledger row of this currency. Null for the sessions without booked figures of a deployment
   * that has booked: since contract 51 the list counts them on its booked rows and serves no row of
   * their own, so their block has a heading and nothing more.
   */
  row: DeploymentRow | null
}>()

/**
 * The deployment's deepest drawdown periods in this currency (contract 67), folded under its max DD
 * (viewer#65). None where nothing recorded them, and none for a curve that never fell: where
 * everything is fine, nothing is printed.
 */
const periods = computed(() => props.row?.currency ? props.row.account_drawdown_periods ?? [] : [])

// whether the reader left them open — kept as the panel's own view, one fold for every currency
const periodsOpen = useViewExpanded('drawdown-periods')

/**
 * What the control opens, with where the curve began: the five are its newest recording session's,
 * whose curve may have started after the max DD beside them was measured — rank 1 can be shallower.
 */
const periodsLabel = computed(() => {
  const count = plural(periods.value.length, t('drawdown period'), t('drawdown periods'))
  const began = props.row?.drawdown_started_at ?? null
  return began ? `${count} ${t('since')} ${utcInstant(began)}` : count
})
</script>

<template>
  <div class="deployment-header">
    <p class="deployment-line">
      <!-- their word for it (contract 50): no currency and no figure, so no two dashes to puzzle over. It
           holds the sessions whose first seal has not come AND the ones that failed before they measured
           anything, which never will — so not *booked nothing yet* -->
      <span v-if="!row || row.currency === null" class="figure">{{ t('without booked figures') }}</span>
      <template v-else>
        <!-- the amount carries its currency, which is what tells two currency lines apart -->
        <span class="figure" :class="signClass(row.net_pnl)">
          {{ bookedAmount(row.net_pnl, row.currency) }}
        </span>
        <span>
          {{ t('max DD') }}
          <span class="figure">
            {{ drawdownFigure(row.max_drawdown, row.max_drawdown_pct, row.currency) }}
          </span>
        </span>
        <HelpTip v-if="periods.length" id="deployment-drawdown-periods">
          <AppButton
            variant="quiet"
            size="compact"
            :aria-expanded="periodsOpen"
            data-action="drawdown-periods"
            @click="periodsOpen = !periodsOpen"
          >
            <AppIcon :name="periodsOpen ? 'status-expanded' : 'status-collapsed'" />
            {{ periodsLabel }}
          </AppButton>
        </HelpTip>
      </template>
      <template v-if="row">
        <span>{{ utcSpan(row.first_started, row.last_started) }}</span>
        <span v-if="row.longest_gap_hours !== null">
          {{ t('longest idle') }} <span class="figure">{{ duration(row.longest_gap_hours) }}</span>
        </span>
      </template>
    </p>
    <DrawdownPeriodTable
      v-if="row?.currency && periods.length && periodsOpen"
      :periods="periods"
      :currency="row.currency"
      :key-fields="row.account_drawdown_periods_key"
    />
  </div>
</template>

<style scoped>
.deployment-header {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.deployment-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-xs) var(--space-md);
  margin: 0;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.figure {
  color: var(--color-text-primary);
}

.positive { color: var(--color-positive); }
.negative { color: var(--color-negative); }
</style>
