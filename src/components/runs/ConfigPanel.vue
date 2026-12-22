<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/base/AppButton.vue'
import JsonTree from '@/components/base/JsonTree.vue'
import PathLabel from '@/components/base/PathLabel.vue'
import RecordList from '@/components/base/RecordList.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import {
  configChanges, scenarioCount, scenarioOverrides, strategyOf, stressVariantBase, workersOf,
} from '@/components/runs/config_shape'
import type { ConfigChange } from '@/components/runs/config_shape'
import { useConfigComparison } from '@/composables/use_config_comparison'
import type { ListColumn } from '@/types/list_types'
import type { RunConfigReport } from '@/types/api/report_types'
import { plural, t } from '@/translate'

const props = defineProps<{
  model: RunConfigReport
}>()

const strategy = computed(() => strategyOf(props.model.config))
// a stress variant names its base, whose strategy and scenarios stand below (contract 73)
const variantOf = computed(() => stressVariantBase(props.model.config))
const workers = computed(() => (strategy.value ? workersOf(strategy.value) : []))
const parameters = computed(() => Object.entries(strategy.value?.decision_logic_config ?? {}))
/**
 * Three columns, and no ranks: measured over the stored configurations a worker is 8–14 characters
 * of type and 19–37 of parameters, so all three fit at any width this panel is given. A rank that
 * never engages is a breakpoint that changes nothing.
 *
 * The one value that can outgrow its column is the TYPE — a worker type is a path, and one measured
 * 56 characters. `PathLabel` keeps the whole of it in a title, which is the accepted pattern here
 * for a value longer than the column it sits in.
 */
const workerColumns: ListColumn[] = [
  { label: t('Instance'), width: 'minmax(0, 10fr)' },
  { label: t('Type'), width: 'minmax(0, 16fr)' },
  { label: t('Parameters'), width: 'minmax(0, 20fr)' },
]

const overrides = computed(() => scenarioOverrides(props.model.config))
const scenarios = computed(() => scenarioCount(props.model.config))

/**
 * A worker's parameters on one line. ONE level of nesting is spelled out — `periods: {"M30":20}`
 * reads as `periods M30 20` — because that one level is where these actually live and raw JSON
 * makes a reader parse punctuation. Anything deeper, longer or holding a list stays JSON: it is
 * better to look unfriendly than to flatten a structure into something it is not.
 */
function inline(parameters: Record<string, unknown>): string {
  // the timeframes a worker is served first: where a narrow panel cuts the line with …, they are what
  // a reader looks for and what stood cut off (operator, on screen 2026-11-14)
  const entries = Object.entries(parameters)
    .sort(([a], [b]) => Number(b === 'periods') - Number(a === 'periods'))
  if (!entries.length) return '—'
  return entries.map(([key, value]) => {
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      const inner = Object.entries(value as Record<string, unknown>)
      const flat = inner.length > 0 && inner.length <= 4
        && inner.every(([, entry]) => entry === null || typeof entry !== 'object')
      if (flat) return `${key} ${inner.map(([name, entry]) => `${name} ${entry}`).join(' ')}`
    }
    return `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`
  }).join(' · ')
}

/** A scalar for the parameter table; anything structured is left to the tree below. */
function scalar(value: unknown): string {
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)
}

/*
 * COMPARED with the session across a deployment's change mark, where the mark's link asked for it:
 * every value that differs, oldest side first, and the decision-logic values marked where they
 * stand. The comparison is of the two FILES, as their config document instructs; a default or a
 * start option that changed is in neither, and the panel says so.
 */
const comparison = useConfigComparison()
const compared = computed(() => comparison.compared())
const changes = computed<ConfigChange[]>(() => {
  const other = compared.value?.body
  if (!other) return []
  return compared.value!.side === 'before'
    ? configChanges(other.config, props.model.config)
    : configChanges(props.model.config, other.config)
})
const changeByPath = computed(() => new Map(changes.value.map(change => [change.path, change])))

/** The value on the other side of the mark, where this decision-logic value differs from it. */
function otherSide(key: string): string | null {
  const change = changeByPath.value.get(`strategy_config.decision_logic_config.${key}`)
    ?? changeByPath.value.get(`global.strategy_config.decision_logic_config.${key}`)
  if (!change || !compared.value) return null
  return shown(compared.value.side === 'before' ? change.before : change.after)
}

/** A compared value as the panel prints it; a side that does not hold the key says so. */
function shown(value: unknown): string {
  return value === undefined ? t('not set') : scalar(value)
}
</script>

<template>
  <div class="config-panel">
    <p class="source">
      {{ model.config_snapshot }}
      <span class="config-id" :title="model.config_id">{{ model.config_id.slice(0, 8) }}…</span>
    </p>
    <!-- the strategy, the workers and the scenarios below are the base's: said once, so they are not
         read as the variant file's own -->
    <p v-if="variantOf" class="source variant">{{ t('Stress variant of') }} {{ variantOf }}</p>

    <!-- the change mark's question answered: framed as a manipulated region, the annotation role and
         dashed — a boundary, the thing changed here — and gone with Stop comparing -->
    <section v-if="compared" class="comparison">
      <p class="comparison-head">
        <span>{{ compared.side === 'before' ? t('Compared with the session before') : t('Compared with the session after') }}</span>
        <span class="comparison-run" :title="compared.runId">{{ compared.runId }}</span>
        <AppButton variant="quiet" class="comparison-stop" @click="comparison.stop()">{{ t('Stop comparing') }}</AppButton>
      </p>
      <p v-if="compared.loading" class="hint">{{ t('Reading the other configuration') }}</p>
      <p v-else-if="compared.missing" class="hint">{{ compared.missing }}</p>
      <template v-else-if="compared.body">
        <ul v-if="changes.length" class="changes">
          <li v-for="change in changes" :key="change.path" class="change">
            <span class="change-path" :title="change.path">{{ change.path }}</span>
            <span class="change-values">{{ shown(change.before) }} → {{ shown(change.after) }}</span>
          </li>
        </ul>
        <p v-else class="hint">{{ t('The two files hold the same values') }}</p>
      </template>
      <p class="comparison-caveat">
        {{ t('Compared in the files: a default or a start option that changed is in neither, so it is not shown here') }}
      </p>
    </section>

    <!-- Presence only. Which blocks a scenario carries is readable here; what an override RESOLVES
         to is the backend's cascade, and computing it would be a second implementation of a rule
         we do not own — one of whose three layers is not even in this document. -->
    <p v-if="overrides.length" class="notice moved">
      <span class="mark"><AppIcon name="status-warning" /></span>
      {{ overrides.length }} {{ t('of') }} {{ scenarios }}
      {{ t('scenarios carry their own configuration — the block below is the base they start from, not what those scenarios ran with') }}
    </p>
    <!-- Folded, and a native <details> rather than a custom toggle: the NOTICE above carries the
         finding — that some scenarios ran with something else — and the list is which ones. On a
         run of forty it pushed the configuration itself off the screen. `details` brings the
         keyboard and screen-reader semantics instead of us re-implementing them. -->
    <details v-if="overrides.length" class="overrides">
      <summary class="overrides-summary">
        {{ plural(overrides.length, t('scenario with its own configuration'),
                  t('scenarios with their own configuration')) }}
      </summary>
      <ul class="override-list">
        <!-- keyed by drawing position, because a scenario that names itself not at all has no
             identity to key on and two of them would collide. The list is derived whole from one
             immutable document and never reordered, so the position is stable. -->
        <li v-for="(entry, index) in overrides" :key="index">
          <span class="scenario">{{ entry.name ?? '—' }}</span>
          <span class="keys">{{ entry.keys.join(' · ') }}</span>
        </li>
      </ul>
    </details>

    <!-- two columns where the panel is wide enough for them, one where it is not. auto-fit
         rather than a media query, because a panel's width is the user's arrangement and not
         the viewport's -->
    <div v-if="strategy" class="strategy">
      <section>
        <h3 class="section">{{ t('Decision logic') }}</h3>
        <p class="logic-type">
          <PathLabel v-if="strategy.decision_logic_type" :value="strategy.decision_logic_type" />
          <span v-else>{{ t('not declared') }}</span>
        </p>
        <dl v-if="parameters.length" class="params">
          <div v-for="[key, value] in parameters" :key="key" class="param" :class="{ changed: otherSide(key) !== null }">
            <dt>{{ key }}</dt>
            <dd>
              {{ scalar(value) }}
              <span v-if="otherSide(key) !== null" class="param-other">
                {{ compared!.side === 'before' ? t('before') : t('after') }} {{ otherSide(key) }}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section class="workers">
      <h3 class="section">{{ t('Workers') }}</h3>
      <!-- the two maps joined: one says what an instance IS, the other how it was tuned, and a
           reader shown them apart has to do the join by hand. Read-only: a configuration is
           reference material, with nothing to choose and nothing to sort by. -->
      <RecordList
        v-if="workers.length"
        class="worker-list"
        :rows="workers"
        :columns="workerColumns"
        :row-key="worker => worker.instance"
        inert
      >
        <template #default="{ row: worker }">
          <span class="instance">{{ worker.instance }}</span>
          <span :title="worker.type">
            <PathLabel v-if="worker.type" :value="worker.type" />
            <template v-else>—</template>
          </span>
          <span class="parameters" :title="inline(worker.parameters)">
            {{ inline(worker.parameters) }}
          </span>
        </template>
      </RecordList>
      <p v-else class="hint">{{ t('This strategy declares no workers') }}</p>
      </section>
    </div>
    <p v-else class="hint">
      {{ t('No strategy block in this configuration — everything it holds is in the tree below') }}
    </p>

    <!-- the floor: whatever is not named above is still reachable, including a key added tomorrow -->
    <h3 class="section">{{ t('Everything in the configuration') }}</h3>
    <JsonTree :value="model.config" :open-to="0" />
  </div>
</template>

<style scoped>
.source {
  margin: 0 0 var(--space-sm);
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.config-id {
  margin-left: var(--space-sm);
  color: var(--color-text-secondary);
}

.section {
  margin: var(--space-md) 0 var(--space-xs);
  font-size: var(--font-size-sm);
  font-weight: normal;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.logic-type {
  margin: 0 0 var(--space-sm);
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.strategy {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(26rem, 1fr));
  gap: 0 var(--space-xl);
  align-items: start;
}

/**
 * The workers take the whole width, however many columns the grid made.
 *
 * Measured 2026-09-29: a worker type is a path — `user_algos/touch_and_turn/…_worker.py`, 56
 * characters — and three monospace columns beside the decision logic left it 140 px. It broke
 * mid-word and the parameters column was pushed off the edge behind a scrollbar.
 */
.workers { grid-column: 1 / -1; }

/* the parameters fill the width they are given rather than stacking down one edge: ten of them in
   a single column left nine tenths of the panel empty */
.params {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 0 var(--space-lg);
  margin: 0;
  font-family: monospace;
  font-size: var(--font-size-sm);
}

.param {
  display: flex;
  justify-content: space-between;
  gap: var(--space-md);
}

.param dt { color: var(--color-text-secondary); }
.param dd { margin: 0; color: var(--color-text-primary); }

/* a value the change mark moved: the annotation role, dashed, with the other side's value beside it */
.param.changed {
  margin-left: calc(-1 * var(--space-xs));
  padding-left: calc(var(--space-xs) - 1px);
  border-left: 1px dashed var(--color-annotation);
}

.param-other {
  margin-left: var(--space-xs);
  color: var(--color-annotation);
}

.comparison {
  margin: 0 0 var(--space-sm);
  padding: var(--space-xs) var(--space-sm);
  border: 1px dashed var(--color-annotation);
  border-radius: 4px;
  font-size: var(--font-size-sm);
}

.comparison-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-sm);
  margin: 0 0 var(--space-xs);
  color: var(--color-annotation);
}

.comparison-run {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: monospace;
  color: var(--color-text-secondary);
}

.comparison-stop {
  margin-left: auto;
}

.changes {
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: monospace;
}

.change {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 var(--space-md);
}

/* the path keeps its room and a long value moves to a line of its own: measured 2026-10-27, a
   start date beside the path left it three letters wide in a panel of 500 px */
.change-path {
  flex: 1 1 14rem;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text-secondary);
}

.change-values {
  margin-left: auto;
  overflow-wrap: anywhere;
  color: var(--color-text-primary);
}

.comparison-caveat {
  margin: var(--space-xs) 0 0;
  color: var(--color-text-secondary);
}

.notice {
  margin: 0 0 var(--space-xs);
  padding: var(--space-xs) var(--space-sm);
  border: 1px solid var(--color-border);
  border-left: 3px solid var(--color-text-secondary);
  border-radius: 4px;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.notice.moved {
  border-left-color: var(--color-warning);
  color: var(--color-warning);
}

.mark { margin-right: var(--space-xs); }

/* the same disclosure the booking-period table uses, so the two read as one idiom */
.overrides {
  margin-bottom: var(--space-sm);
}

.overrides-summary {
  cursor: pointer;
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.overrides-summary:hover {
  color: var(--color-text-primary);
}

.override-list {
  margin: var(--space-xs) 0 0;
  padding-left: var(--space-lg);
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.scenario { color: var(--color-text-primary); margin-right: var(--space-sm); }
.keys { color: var(--color-warning); }

/* Every cell here is one line, so the rows stay the same height and the columns stay comparable
   down the page — the shared list owns the tracks, the headings and the read-only row. A value
   longer than its column is cut and kept whole in its title, the pattern every other list uses. */
.worker-list :deep(.record-row) > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* the row's identity reads as the thing it names, not as secondary structure */
.instance { color: var(--color-text-primary); }

.parameters { color: var(--color-text-secondary); }

.hint {
  margin: 0;
  color: var(--color-text-secondary);
  font-family: monospace;
  font-size: var(--font-size-sm);
}
</style>
