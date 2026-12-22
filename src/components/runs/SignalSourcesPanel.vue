<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/base/AppIcon.vue'
import FigureBlock from '@/components/base/FigureBlock.vue'
import RecordList from '@/components/base/RecordList.vue'
import RuleHeading from '@/components/base/RuleHeading.vue'
import { duration, percent, utcDay } from '@/components/runs/report_format'
import { useScenarioSelection, showsUnit } from '@/composables/use_scenario_selection'
import type { Figure } from '@/types/figure_types'
import type { ListColumn } from '@/types/list_types'
import type { SignalReport, SignalSource, SignalUsage } from '@/types/api/signal_types'
import { t } from '@/translate'

/**
 * The signal sources a run read (viewer#66, their `signal` document): per source what the series
 * could offer, and per scenario what the strategy did read. The two planes stand apart because they
 * may disagree — a gap shorter than the run's staleness threshold costs no stale tick. Every figure is
 * a served field; nothing is summed. A run that read no source has no such section: the sections
 * store answers null for an empty list.
 */
const props = defineProps<{
  model: SignalReport
}>()

const narrowing = useScenarioSelection()

/** The sources with the usages the scenarios in focus made of them; a source none of them read leaves. */
const shown = computed(() => props.model.units
  .map(source => ({ source, usages: source.usages.filter(usage => showsUnit(narrowing.units.value, usage.scenario)) }))
  .filter(entry => entry.usages.length > 0))

// `mixed` spans a change of the producer: scores either side of it are not comparable
const MIXED = 'mixed'

/** A count map as served, in its own order: `short 7 · large 6`. */
function counts(map: Record<string, number>): string {
  return Object.entries(map).map(([key, count]) => `${key} ${count.toLocaleString()}`).join(' · ')
}

/** What the series could offer: provenance, extent, continuity, why each pass ran. */
function sourceFigures(source: SignalSource): Figure[] {
  const figures: Figure[] = [
    { label: t('Series'), value: `${utcDay(source.archive_start)} → ${utcDay(source.archive_end)}` },
    { label: t('Snapshots'), value: source.snapshot_count.toLocaleString() },
    { label: t('Cadence'), value: duration(source.cadence_seconds / 3600) },
  ]
  // a sentence for a reader, never parsed; empty where no verdict was stated
  if (source.sequence) figures.push({ label: t('Sequence'), value: source.sequence })
  // `{}` is not measured — on a feed, not measurable — and never "no gaps"
  figures.push({ label: t('Gaps'), value: Object.keys(source.gap_counts).length ? counts(source.gap_counts) : t('not measured') })
  figures.push({ label: t('Triggers'), value: counts(source.trigger_reasons) })
  if (source.trigger_unknown > 0) figures.push({ label: t('Without a reason'), value: source.trigger_unknown.toLocaleString() })
  figures.push(stamp(t('Data origin'), source.data_origin))
  figures.push(stamp(t('Config fingerprint'), source.config_fingerprint))
  // empty on an archive row, where it is unanswerable rather than unchanged: said only where stamped
  if (source.prompt_version) figures.push(stamp(t('Prompt version'), source.prompt_version))
  return figures
}

/** A producer's stamp as served; empty where it did not stamp it, never "constant". */
function stamp(label: string, value: string): Figure {
  return { label, value: value || t('not stamped') }
}

/**
 * The stamps that read `mixed`: the series spans a change of the producer. Said as a warning of its
 * own, with its glyph and in words that may wrap — a figure's value is cut to its column, and a
 * colour alone would carry it to no one who cannot tell it apart.
 */
function mixedStamps(source: SignalSource): string[] {
  const stamps: Array<[string, string]> = [
    [t('Data origin'), source.data_origin],
    [t('Config fingerprint'), source.config_fingerprint],
    [t('Prompt version'), source.prompt_version],
  ]
  return stamps.filter(([, value]) => value === MIXED).map(([label]) => label)
}

/** The usage's window, by day; an empty end is a scenario that stopped on a tick cap rather than a date. */
function window(usage: SignalUsage): string {
  return `${utcDay(usage.window_start)} → ${usage.window_end ? utcDay(usage.window_end) : t('tick cap')}`
}

/** Null where there was nothing to measure against — a feed, or a window without an end. */
function covered(usage: SignalUsage): string {
  return usage.coverage_ratio === null ? '—' : percent(usage.coverage_ratio)
}

/** The usages whose reading needed a stamp refused: said only where it happened. */
function clamped(usages: SignalUsage[]): SignalUsage[] {
  return usages.filter(usage => usage.availability_clamps > 0)
}

const columns: ListColumn[] = [
  { label: t('Scenario'), width: 'minmax(8rem, 22fr)', rank: 1 },
  { label: t('Symbol'), width: 'minmax(0, 8fr)', rank: 3 },
  { label: t('Window'), width: 'minmax(0, 22fr)', rank: 2 },
  { label: t('Coverage'), width: 'minmax(0, 8fr)', figure: true, rank: 2 },
  { label: t('Fresh'), width: 'minmax(8rem, 12fr)', figure: true, rank: 1 },
  { label: t('Stale'), width: 'minmax(0, 8fr)', figure: true, rank: 1 },
  { label: t('Blind'), width: 'minmax(0, 8fr)', figure: true, rank: 2 },
]
</script>

<template>
  <div class="signal-sources">
    <p v-if="!shown.length" class="hint">{{ t('The scenario in focus read no signal source') }}</p>
    <section v-for="entry in shown" :key="entry.source.source" class="signal-source" :data-source="entry.source.source">
      <RuleHeading>{{ entry.source.source }} · {{ entry.source.series_kind }}</RuleHeading>
      <!-- wide pairs: a stretch, a sequence and the triggers are long values, and a figure's value is
           cut to its column rather than wrapped -->
      <FigureBlock :figures="sourceFigures(entry.source)" min-width="26rem" />
      <p v-for="label in mixedStamps(entry.source)" :key="label" class="notice mixed">
        <span class="mark"><AppIcon name="status-warning" /></span>
        <span>{{ label }} {{ t('mixed') }} — {{ t('scores either side of a change are not comparable') }}</span>
      </p>
      <!-- what the strategy did read: the decision basis, one row per scenario's use of the source -->
      <RecordList
        class="usage-list"
        :rows="entry.usages"
        :columns="columns"
        :row-key="usage => `${usage.scenario}|${usage.symbol}`"
        inert
      >
        <template #default="{ row: usage }">
          <span :data-rank="1" class="text-cell">{{ usage.scenario }}</span>
          <span :data-rank="3">{{ usage.symbol }}</span>
          <span :data-rank="2" class="text-cell">{{ window(usage) }}</span>
          <span :data-rank="2" class="figure-cell">{{ covered(usage) }}</span>
          <span :data-rank="1" class="figure-cell">{{ usage.fresh_ticks.toLocaleString() }} ({{ percent(usage.fresh_ratio) }})</span>
          <span :data-rank="1" class="figure-cell">{{ usage.stale_ticks.toLocaleString() }}</span>
          <span :data-rank="2" class="figure-cell">{{ usage.blind_ticks.toLocaleString() }}</span>
        </template>
      </RecordList>
      <p v-for="usage in clamped(entry.usages)" :key="usage.scenario + usage.symbol" class="hint clamps">
        {{ usage.scenario }}: {{ usage.availability_clamps.toLocaleString() }}
        {{ t('availability stamps moved backwards were refused, the largest by') }}
        {{ usage.max_clamp_correction_ms.toLocaleString() }} ms
      </p>
    </section>
  </div>
</template>

<style scoped>
.signal-sources {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

.signal-source {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

/* a figure cell stands under its right-aligned heading; the cells are this component's */
.usage-list :deep(.figure-cell) {
  text-align: right;
}

.usage-list :deep(.record-row) > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notice {
  display: flex;
  gap: var(--space-xs);
  margin: 0;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

/* the glyph carries the warning role, the words stay plain: a status colour never travels alone */
.notice .mark {
  color: var(--color-warning);
}

.hint {
  margin: 0;
  color: var(--color-text-secondary);
  font-family: monospace;
  font-size: var(--font-size-sm);
}
</style>
