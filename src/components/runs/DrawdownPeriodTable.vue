<script setup lang="ts">
import RecordList from '@/components/base/RecordList.vue'
import { recovered, toTrough } from '@/components/runs/drawdown_period_format'
import { amount, magnitude, orDash, percentFigure } from '@/components/runs/report_format'
import { rowKey } from '@/api/list_key'
import type { DrawdownPeriod } from '@/types/api/report_types'
import type { ListColumn } from '@/types/list_types'
import { t } from '@/translate'

/**
 * An account's deepest drawdown periods as served (viewer#65, their `portfolio` document): deepest
 * first by their share of the peak, one row a period, every figure a field. One table for the run
 * report's section and a deployment's header; the columns say it in their words — peak, depth,
 * trough, recovered.
 */
defineProps<{
  periods: DrawdownPeriod[]
  /** The account's currency, which the amounts carry. */
  currency: string
  keyFields: string[]
}>()

/*
 * The two stretches take most of the width: a period over days reads
 * `2026-02-02 08:10:48Z → 2026-02-03 18:17:50Z (34.1 h)`, and cut, it loses its length first. Measured
 * 2026-12-25 on the deployment fixture at 922 px, where the old shares cut both. The peak gives way
 * first, then the amount, so the stretches keep their room at every rung.
 */
const columns: ListColumn[] = [
  // spelled out rather than '#': the booking periods beside it carry a number of their own
  { label: t('Rank'), width: 'minmax(3rem, 3fr)', figure: true, rank: 1 },
  { label: t('Depth'), word: 'drawdown_period', width: 'minmax(4rem, 6fr)', figure: true, rank: 1 },
  { label: t('Amount'), width: 'minmax(0, 10fr)', figure: true, rank: 3 },
  { label: t('From peak'), width: 'minmax(0, 12fr)', figure: true, rank: 4 },
  { label: t('Start → trough'), width: 'minmax(8rem, 44fr)', rank: 2 },
  { label: t('Recovered'), width: 'minmax(6rem, 25fr)', rank: 1 },
]
</script>

<template>
  <RecordList
    class="drawdown-period-list"
    :rows="periods"
    :columns="columns"
    :row-key="period => rowKey(period, keyFields)"
    inert
  >
    <template #default="{ row: period }">
      <span :data-rank="1" class="figure-cell">{{ period.rank }}</span>
      <span :data-rank="1" class="figure-cell">{{ orDash(period.depth_pct, percentFigure) }}</span>
      <span :data-rank="3" class="figure-cell">{{ magnitude(period.depth, currency) }}</span>
      <span :data-rank="4" class="figure-cell">{{ amount(period.peak, currency) }}</span>
      <span :data-rank="2" class="text-cell">{{ toTrough(period) }}</span>
      <span :data-rank="1" class="text-cell">{{ recovered(period) }}</span>
    </template>
  </RecordList>
</template>

<style scoped>
/* a figure cell stands under its right-aligned heading; the cells are this component's */
.drawdown-period-list :deep(.figure-cell) {
  text-align: right;
}

.drawdown-period-list :deep(.record-row) > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
