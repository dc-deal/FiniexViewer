<script setup lang="ts">
import { computed } from 'vue'
import FacetBar from '@/components/base/FacetBar.vue'
import JumpLink from '@/components/base/JumpLink.vue'
import RecordList from '@/components/base/RecordList.vue'
import { applyFacets, sortRows } from '@/components/base/facet_filter'
import AppIcon from '@/components/base/AppIcon.vue'
import RunWindowBar from '@/components/runs/RunWindowBar.vue'
import { useFacetState } from '@/composables/use_facet_state'
import { useFillsPanel } from '@/composables/use_fills_panel'
import { usePositionLink } from '@/composables/use_position_link'
import { useScenarioSelection } from '@/composables/use_scenario_selection'
import {
  SPREAD_NOT_RECORDED, amount, figure, magnitude, marketSpan, modelledSpreadFigures, numberOrNa, percentFigure,
  percentOrNa, signClass, spreadFigure, utcInstant,
} from '@/components/runs/report_format'
import type { FacetDefinition, SortDefinition } from '@/types/facet_types'
import type { ListColumn } from '@/types/list_types'
import type { Figure, FigureCard } from '@/types/figure_types'
import type { ScenarioRosterView, ScenarioRow } from '@/types/api/scenario_types'
import type { PortfolioUnitRow } from '@/types/api/report_types'
import { t } from '@/translate'

/**
 * Every scenario the run declared — the ones that produced nothing included, each marked failed;
 * the reason stands once, in Warnings & errors, where the backend serves the same sentence.
 *
 * This is the only complete list: `portfolio`, `broker` and `run-summary` each answer a narrower
 * question, and comparing them is how a reader would otherwise discover that two scenarios are
 * missing. Settled with the backend 2026-09-25.
 *
 * A plain list under a facet bar rather than anything cleverer — the arrangement that carries a
 * tracker of thousands of rows, and the one the operator asked for.
 */
const props = defineProps<{
  model: ScenarioRosterView
}>()

const roster = computed(() => props.model.scenarios)

/**
 * What each scenario EARNED, by unit name — the documented foreign key, not a guess.
 *
 * A scenario with no portfolio row is not a scenario that earned nothing: the portfolio is the
 * shorter list by construction (declared · attempted · produced · counted), so an absent row means
 * the unit produced no result at all, and the roster shows nothing rather than a zero.
 */
const earnings = computed(() => {
  const byUnit = new Map<string, PortfolioUnitRow>()
  for (const unit of props.model.portfolio?.units ?? []) byUnit.set(unit.name, unit)
  return byUnit
})

/**
 * Which scenarios reported an error. The response declares `keys.errors: ["name"]` — ONE row per
 * unit — so this is a MARK, never a count: "2 errors" could not occur and would be an invention.
 */
const failedUnits = computed(() =>
  new Set((props.model.warningsErrors?.errors ?? []).map(row => row.name))
)

/**
 * Warnings scoped to a UNIT. A warning whose scope is `run` belongs to the whole run and is shown
 * in its own panel, not against a row here — attaching it to every scenario would multiply one
 * notice into forty.
 */
const warnedUnits = computed(() => {
  const counts = new Map<string, number>()
  for (const row of props.model.warningsErrors?.warnings ?? []) {
    if (row.scope === 'run') continue
    counts.set(row.scope, (counts.get(row.scope) ?? 0) + 1)
  }
  return counts
})

/**
 * A different run is a different roster, so a narrowing made for the old one means nothing — the
 * scope drops it, both when this panel mounts on another run and when the run changes under it.
 *
 * Scoped by the run's OWN id, never by `props.model` — the lesson `TradeHistoryPanel` learned
 * first. The model is composed from three sections that arrive one by one, so its identity changes
 * as the portfolio and the warnings land, and watching it cleared a reader's narrowing under them
 * on a run that had not changed at all.
 */
const { selection, search, sort } = useFacetState('scenario-roster', 'name', {
  scope: () => props.model.scenarios.run_id,
})

/**
 * A value the row does not state is NOT offered as a facet value: `market_type` is empty on every
 * run recorded before contract 5, and an empty string in a dropdown reads as a category rather
 * than as an absence. The bar drops a facet that has nothing left to offer.
 */
function stated(value: string): string[] {
  return value ? [value] : []
}

/** What a unit earned, or null where the portfolio has no row for it. */
function earned(row: ScenarioRow): PortfolioUnitRow | null {
  return earnings.value.get(row.name) ?? null
}

/**
 * Why the `Fees` column can read less than the venue took, said only where it does.
 *
 * `total_fees` is attributed the way `net_pnl` is — the trades this unit CLOSED — and
 * `fees_charged` counts every order, so the two differ by what the still-open positions cost.
 * Empty where they agree: a hover that always fires explains nothing.
 */
function feesTitle(row: ScenarioRow): string {
  const unit = earned(row)
  if (!unit || unit.fees_charged === unit.total_fees) return ''
  return t('Charged in all: {amount} — the figure shown is what the CLOSED trades cost.')
    .replace('{amount}', amount(unit.fees_charged, unit.currency))
}

/**
 * The two facets that answer the questions an operator actually arrives with — *did anything
 * happen* and *did it go wrong* — rather than describing the configuration, which the five above
 * already do.
 *
 * Neither infers a category. "traded" is whether a stated count is zero, and profit / loss is the
 * SIGN of a stated figure — the same polarity this project already renders as a colour, here as a
 * filter instead. A unit with no portfolio row is claimed by neither value, which is the rule that
 * a row stating no value is never claimed by a facet.
 */
const facets: FacetDefinition<ScenarioRow>[] = [
  { id: 'symbol', label: 'Symbol', valuesOf: row => stated(row.symbol) },
  { id: 'market', label: 'Market', valuesOf: row => stated(row.market_type) },
  { id: 'currency', label: 'Currency', valuesOf: row => stated(row.account_currency) },
  { id: 'status', label: 'State', valuesOf: row => stated(row.status) },
  // the glossary's word for this value: 'kraken_spot' is a BROKER entry, not a data origin —
  // and 'data source' collides with the provenance complex, which is a different thing entirely
  { id: 'source', label: 'Data broker', valuesOf: row => stated(row.data_broker_type) },
  {
    id: 'activity',
    label: 'Activity',
    valuesOf: row => {
      const unit = earned(row)
      if (!unit) return []
      return [unit.total_trades > 0 ? 'traded' : 'no trades']
    },
  },
  {
    id: 'result',
    label: 'Result',
    valuesOf: row => {
      const unit = earned(row)
      if (!unit || unit.total_trades === 0) return []
      if (unit.net_profit > 0) return ['profit']
      if (unit.net_profit < 0) return ['loss']
      return ['flat']
    },
  },
  {
    id: 'trouble',
    label: 'Trouble',
    valuesOf: row => {
      const marks: string[] = []
      if (failedUnits.value.has(row.name)) marks.push('error')
      if (warnedUnits.value.has(row.name)) marks.push('warning')
      return marks
    },
  },
]

/**
 * A scenario with no portfolio row sorts LAST on every figure that comes from one, whichever
 * direction is chosen. It has no value rather than a low one, and letting it sort as zero would
 * put "produced nothing" above "lost money", which is a ranking nobody asked for.
 */
function byUnit(pick: (unit: PortfolioUnitRow) => number) {
  return (a: ScenarioRow, b: ScenarioRow): number => {
    const left = earned(a)
    const right = earned(b)
    if (!left && !right) return 0
    if (!left) return 1
    if (!right) return -1
    return pick(right) - pick(left)
  }
}

/**
 * Nothing sorts by `worker_count`, `trades_requested` or the signal counters: measured over 370
 * rows on 2026-09-27, all five read 0 on EVERY row, including the 18 that processed ticks and
 * closed positions. A sort over a field that is always zero is a control that does nothing.
 */
const sorts: SortDefinition<ScenarioRow>[] = [
  { id: 'name', label: 'name', compare: (a, b) => a.name.localeCompare(b.name) },
  { id: 'pnl', label: 'net P&L', compare: byUnit(unit => unit.net_profit) },
  { id: 'trades', label: 'trades', compare: byUnit(unit => unit.total_trades) },
  {
    id: 'covered',
    label: 'tick timespan',
    compare: (a, b) => b.tick_timespan_seconds - a.tick_timespan_seconds,
  },
  { id: 'ticks', label: 'ticks', compare: (a, b) => b.ticks_processed - a.ticks_processed },
  {
    id: 'execution',
    label: 'execution time',
    compare: (a, b) => b.execution_time_ms - a.execution_time_ms,
  },
]

/**
 * Twelve columns, and the reason there are twelve rather than the four a name-and-meta line held:
 * a roster row answers *what was this scenario* and *what did it do*, and both halves were prose
 * before. Read down a column, forty scenarios compare; read across a sentence, they do not.
 *
 * Proportional tracks throughout — a `1fr` for the name and shares of the rest — because a content
 * sized track is measured from the cells that exist, and a narrowed list has different cells.
 *
 * The **tick timespan** is the market time a scenario actually processed, from its first to its
 * last tick; both words are the backend's. It is distinct from the *data window* it was declared
 * with, so a tick-limited scenario ends before the window it was given.
 */
const columns: ListColumn[] = [
  { label: t('Scenario'), word: 'scenario', width: 'minmax(9rem, 14fr)', rank: 1 },
  { label: t('Symbol'), word: 'symbol', width: 'minmax(0, 8fr)', rank: 3 },
  { label: t('Market'), word: 'market_type', width: 'minmax(0, 7fr)', rank: 5 },
  // 6fr, not 5: measured, the HEADING needs 68 px and 5fr gave it 60 at a 96rem panel
  { label: t('Currency'), word: 'currency', width: 'minmax(0, 6fr)', rank: 5 },
  // a broker name is an identity, not a figure: `kraken_sp…` names nothing
  { label: t('Data broker'), word: 'data_broker_type', width: 'minmax(0, 10fr)', rank: 5 },
  { label: t('Market time'), word: 'tick_timespan_seconds', width: 'minmax(0, 11fr)', figure: true, rank: 2 },
  { label: t('Ticks'), width: 'minmax(0, 9fr)', figure: true, rank: 3 },
  { label: t('Execution time'), word: 'execution_time_ms', width: 'minmax(0, 7fr)', figure: true, rank: 5 },
  { label: t('Trades'), word: 'total_trades', width: 'minmax(0, 10fr)', figure: true, rank: 2 },
  { label: t('Win rate'), word: 'win_rate', width: 'minmax(0, 7fr)', figure: true, rank: 4 },
  { label: t('Net P&L'), word: 'net_pnl', width: 'minmax(0, 10fr)', figure: true, rank: 1 },
  { label: t('PF'), word: 'profit_factor', width: 'minmax(0, 5fr)', figure: true, rank: 4 },
  // the three the portfolio panel carried and nothing else did — per UNIT, not per run
  { label: t('Max DD'), word: 'account_max_drawdown', width: 'minmax(0, 9fr)', figure: true, rank: 3 },
  { label: t('Fees'), word: 'total_fees', width: 'minmax(0, 8fr)', figure: true, rank: 4 },
  /*
   * A FLOOR on the state, alone among the twelve besides the name — and rank 1 with them.
   *
   * Measured at a 900 px window the state read `f…` and `s…`, and whether a scenario failed is the
   * one thing a reader opens this list for. `✓ success` needs 4.5rem.
   *
   * The ranks above follow the same measurement: `market`, `currency` and `broker` carried the
   * SAME value on all ten rows there, so they are the first to go. What a narrow list keeps is
   * WHICH scenario, what it earned, and whether it worked.
   *
   * Those three are rank 5 with `Execution time`, the machine's own figure — five rungs over fifteen fields,
   * 15 → 11 → 8 → 5 → 3. The fifth exists because measured 2026-09-30 at 69 rem this list gave
   * `Currency` 42 px for 68 px of heading, with three headings too tight at once, and 69 rem is the
   * ordinary width of a maximised window here rather than a narrow one.
   */
  { label: t('State'), width: 'minmax(4.5rem, 8fr)', rank: 1 },
]

/**
 * What the row has no width for — the ACCOUNT half of a scenario, which is why the portfolio panel
 * existed and is now gone.
 *
 * The portfolio response carries FIFTY fields per unit and that panel printed seventeen of them.
 * The four worth a column are columns; the rest are here, because they answer *what happened to
 * this account* rather than *how do these scenarios compare* — and a card is where a question about
 * ONE row belongs.
 *
 * Nothing is derived. Every line names a served field, `open_positions` excepted: it is on the wire
 * and not mirrored, so the count is not claimed.
 */
function card(row: ScenarioRow): FigureCard | null {
  const unit = earned(row)
  if (!unit) return null
  const money = (value: number) => amount(value, unit.currency)
  const details: Figure[] = [
    { label: t('Initial balance'), value: money(unit.initial_balance) },
    {
      label: t('Balance'),
      value: money(unit.current_balance),
      title: t('Realised only. The equity below values what is still open as well.'),
    },
    {
      label: t('Final equity'),
      value: money(unit.final_equity),
      title: unit.final_equity_valued
        ? t('Marked at the close of the run.')
        : t('The valuation did not succeed — this is not the same as an equity of zero.'),
      tone: unit.final_equity_valued ? '' : 'warning',
    },
    { label: t('Unrealized P&L'), value: money(unit.unrealized_pnl), tone: signClass(unit.unrealized_pnl) },
    /*
     * What the venue CHARGED, where it differs from what the closed trades cost — the same figure
     * and the same condition the Executive Summary has carried since contract 18.
     *
     * Measured 2026-10-08: on a spot unit the `Fees` column read `0.00` while the venue had taken
     * 2.35 in taker fees, because `total_fees` is attributed like `net_pnl` — the trades the unit
     * CLOSED — while `fees_charged` counts every order. The gap is exactly what the still-open
     * positions cost, and a column reading `0.00` without it says the scenario was free.
     */
    ...(unit.fees_charged === unit.total_fees ? [] : [{
      label: t('Fees charged'),
      value: money(unit.fees_charged),
      title: t('What this scenario was charged in all, open positions included. The fees in the row are what its CLOSED trades cost; the difference is what is still open.'),
    }]),
    { label: t('Highest equity'), value: money(unit.max_equity) },
    {
      label: t('Max account drawdown'),
      value: `${magnitude(unit.account_max_drawdown, unit.currency)} `
        + `(${percentFigure(unit.account_max_dd_pct)})`,
    },
    { label: t('Long / short'), value: `${unit.total_long_trades} / ${unit.total_short_trades}` },
    {
      label: t('Spread cost'),
      value: spreadFigure(unit.total_spread_cost, money),
      ...(unit.total_spread_cost === null ? { title: SPREAD_NOT_RECORDED } : {}),
    },
    ...modelledSpreadFigures(unit.total_modelled_spread_cost, money),
    ...ticksModelled(row),
    { label: t('Commission'), value: money(unit.total_commission) },
    { label: t('Swap'), value: money(unit.total_swap) },
  ]
  // the maker/taker halves only where a fee of that kind was charged — two zeroes on every forex
  // row is noise, and on a spot row they are the whole cost
  if (unit.maker_fee || unit.taker_fee) {
    details.push({ label: t('Maker / taker'), value: `${money(unit.maker_fee)} / ${money(unit.taker_fee)}` })
  }
  // when the drawdown curve began, and whether it was inherited — a drawdown carried in from an
  // earlier session is not one this scenario produced. The start is an instant on the run's own
  // clock since contract 54 (their portfolio document): the replayed time in a backtest, the
  // market's time in a session — the clock of everything else in this card, so it names none. A
  // run recorded earlier keeps the wall-clock instant it was written with, and nothing in the
  // response tells the two apart. Labelled "Drawdown began" it read as when a decline set in
  // (2026-10-20).
  if (unit.drawdown_started_at) {
    details.push({ label: t('Drawdown curve began'), value: utcInstant(unit.drawdown_started_at) })
  }
  if (unit.drawdown_carried_from) {
    details.push({ label: t('Carried from'), value: unit.drawdown_carried_from })
  }
  if (unit.drawdown_restarts) {
    details.push({ label: t('Drawdown restarts'), value: String(unit.drawdown_restarts) })
  }
  return { title: `${row.name} · ${unit.currency}`, details }
}

/**
 * What the scenario's ticks recorded without a quote were given instead (contract 33) — said only
 * where it read any. The counts say how much of its data was priced that way; the factor, the
 * estimator and the digest identify WHAT was charged, so two runs compare by them, a hover away.
 */
function ticksModelled(row: ScenarioRow): Figure[] {
  const detail = row.modelled_spread
  if (!detail) return []
  const median = detail.median_spread_bps === null
    ? ''
    : ` · ${t('median')} ${figure(detail.median_spread_bps)} bps`
  return [{
    label: t('Ticks modelled'),
    value: `${detail.ticks_modelled.toLocaleString()} ${t('of')} `
      + `${detail.ticks_without_quote.toLocaleString()} ${t('without a quote')}${median}`,
    title: `${t('factor')} ${detail.factor} · ${t('estimator')} ${detail.estimator_version}`
      + ` · ${t('digest')} ${detail.day_digest}`,
  }]
}

/** Polarity of what a unit earned — the same role the figure carries everywhere else. */
function signOf(row: ScenarioRow): string {
  const unit = earned(row)
  if (!unit || unit.net_profit === 0) return ''
  return unit.net_profit > 0 ? 'positive' : 'negative'
}

/**
 * The **execution time**: how long the scenario took on the machine, which says nothing about how
 * much market time it processed. Held back until contract 13, where the field stopped carrying
 * seconds under a millisecond name — 1.98 for 13,584 ticks was 1.98 SECONDS, and sorting by a
 * figure whose unit is unknown ranks scenarios by a number nobody can read.
 */
function took(milliseconds: number): string {
  if (!milliseconds) return ''
  if (milliseconds < 1000) return `${milliseconds.toFixed(0)} ms`
  return `${(milliseconds / 1000).toFixed(1)} s`
}

/**
 * The roster is where a scenario is CHOSEN — it is the only complete list, so it is the only place
 * every scenario can be reached from, the ones that produced nothing included. A second click on a
 * marked row takes it out again, which makes the row its own way back out.
 */
const narrowing = useScenarioSelection()
const picked = computed(() => narrowing.units.value)

/**
 * The rows the run's window of time holds (viewer#64), before any facet: the window narrows the
 * list without picking a row, so the scenario in focus stays the one the reader chose.
 */
const windowed = computed(() => {
  const inWindow = narrowing.inWindow.value
  return inWindow === null ? roster.value.units : roster.value.units.filter(row => inWindow.includes(row.name))
})

const shown = computed(() => sortRows(
  applyFacets({
    rows: windowed.value,
    definitions: facets,
    selection: selection.value,
    search: search.value,
    searchOf: row => row.name,
  }),
  sorts,
  sort.value
))

// served since contract 52: the scenarios whose status is other than `success`, of every row
const failed = computed(() => roster.value.failed_scenario_count)

/** A panel of its own: the list takes the height that is left — in the bundle's column it keeps its cap. */
const fillsPanel = useFillsPanel()

/** Where the reason for a scenario that produced nothing stands, and the way there. */
const WARNINGS = 'warnings-errors'
const link = usePositionLink()

function isPicked(name: string): boolean {
  return picked.value.includes(name)
}
</script>

<template>
  <div class="scenario-roster" :class="{ filling: fillsPanel }">
    <!-- the count of what never ran belongs above the filter: it is a property of the RUN, and a
         narrowed list would otherwise hide the very rows a reader most needs to see. One quiet line:
         a bordered box pointing elsewhere outweighed what it said (operator, 2026-11-12) -->
    <p v-if="failed" class="roster-notice">
      <span class="mark"><AppIcon name="status-warning" /></span>
      <span>{{ failed }} {{ t('of') }} {{ roster.scenario_count }} {{ t('produced nothing') }} ·</span>
      <span>{{ t('why:') }}</span>
      <JumpLink v-if="link.canJumpTo(WARNINGS)" data-action="to-warnings" @click="link.showSection(WARNINGS)">
        {{ t('Warnings & errors') }}
      </JumpLink>
      <span v-else>{{ t('Warnings & errors') }}</span>
    </p>

    <RunWindowBar />

    <FacetBar
      v-model:selection="selection"
      v-model:search="search"
      v-model:sort="sort"
      :rows="windowed"
      :facets="facets"
      :sorts="sorts"
      :search-of="row => row.name"
      :search-placeholder="t('Search scenarios')"
    />

    <p v-if="!shown.length" class="hint">{{ t('No scenario matches') }}</p>

    <!-- What it WAS and what it DID, in one row of columns. The figures after the broker come from
         the portfolio row joined on the unit name; a scenario the portfolio has no row for shows
         none of them rather than zeros, because "produced nothing" and "earned nothing" are
         different statements.

         Still not printed: worker_count, trades_requested and the signal counters read 0 on every
         row measured. -->
    <RecordList
      v-else
      class="roster-list"
      :rows="shown"
      :columns="columns"
      :row-key="row => row.name"
      :is-picked="row => isPicked(row.name)"
      :row-card="card"
      @pick="row => narrowing.toggle(row.name)"
    >
      <template #default="{ row }">
        <span :data-rank="1" class="roster-name" :title="row.name">{{ row.name }}</span>
        <span :data-rank="3">{{ row.symbol }}</span>
        <span :data-rank="5">{{ row.market_type }}</span>
        <span :data-rank="5">{{ row.account_currency }}</span>
        <span :data-rank="5">{{ row.data_broker_type }}</span>
        <span :data-rank="2" class="figure-cell figure-covered">{{ marketSpan(row.tick_timespan_seconds) }}</span>
        <span :data-rank="3" class="figure-cell">{{ row.ticks_processed.toLocaleString() }}</span>
        <!-- the machine's own figure, told apart from the market's by its muted ink -->
        <span
          :data-rank="5"
          class="figure-cell figure-took"
          :title="t('Execution time: how long the scenario took on the machine, which says nothing about how much market time it processed')"
        >{{ took(row.execution_time_ms) }}</span>
        <span :data-rank="2" class="figure-cell">
          <template v-if="earned(row)">
            {{ earned(row)!.total_trades }}
            <template v-if="earned(row)!.total_trades">
              ({{ earned(row)!.winning_trades }}W/{{ earned(row)!.losing_trades }}L)
            </template>
          </template>
        </span>
        <span :data-rank="4" class="figure-cell">
          <template v-if="earned(row)">
            {{ percentOrNa(earned(row)!.win_rate, earned(row)!.total_trades) }}
          </template>
        </span>
        <span :data-rank="1" class="figure-cell" :class="signOf(row)">
          <template v-if="earned(row) && earned(row)!.total_trades">
            {{ amount(earned(row)!.net_profit, earned(row)!.currency) }}
          </template>
        </span>
        <span :data-rank="4" class="figure-cell">
          <template v-if="earned(row) && earned(row)!.total_trades">
            {{ numberOrNa(earned(row)!.profit_factor, earned(row)!.total_trades) }}
          </template>
        </span>
        <span :data-rank="3" class="figure-cell">
          <template v-if="earned(row)">
            {{ magnitude(earned(row)!.account_max_drawdown, earned(row)!.currency) }}
          </template>
        </span>
        <!-- the hover says what was CHARGED where that differs; the card behind the row shows it -->
        <span :data-rank="4" class="figure-cell" :title="feesTitle(row)">
          <template v-if="earned(row)">
            {{ amount(earned(row)!.total_fees, earned(row)!.currency) }}
          </template>
        </span>
        <span :data-rank="1" class="roster-state" :class="row.status">
          <AppIcon :name="row.status === 'failed' ? 'status-error' : 'status-success'" /> {{ row.status }}
          <!-- a warning scoped to THIS unit; a run-wide one belongs to its own panel -->
          <span
            v-if="warnedUnits.get(row.name)"
            class="roster-mark warned"
            :title="t('This scenario carries a warning of its own')"
          ><AppIcon name="status-warning" /> {{ warnedUnits.get(row.name) }}</span>
        </span>
      </template>

    </RecordList>
  </div>
</template>

<style scoped>
.roster-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-xs);
  margin: 0 0 var(--space-sm);
  color: var(--color-text-secondary);
  font-family: monospace;
  font-size: var(--font-size-sm);
}

/* the glyph carries the warning role, the words stay plain: a status colour never travels alone */
.roster-notice .mark {
  color: var(--color-warning);
}

/* only what the shared list does NOT own: it carries the tracks, the row states and the picked edge */
.roster-list {
  /* of the view that holds the panel, not of the browser window */
  max-height: 60cqh;
  overflow-y: auto;
}

/* as a panel of its own the list reaches the bottom of it: at its cap, the rest of the panel stood
   empty below a list that already scrolled (operator, on screen 2026-11-12) — as the booking
   periods' table did until 2026-10-19 */
.scenario-roster.filling {
  display: flex;
  flex-direction: column;
  /* the panel's room less the spacer its section keeps above the content (ReportSection.vue): at
     100 % the section ran over by that spacer and scrolled itself beside the list, two scrollbars
     where one scrolled anything (operator, on screen 2026-11-25) */
  height: calc(100% - var(--space-md));
}

.scenario-roster.filling > * {
  flex-shrink: 0;
}

.scenario-roster.filling > .roster-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
}

/* the interactive role, because the name IS the control — a row that looks like running text is a
   control nobody finds, which is exactly how this one went unnoticed */
/* A FIGURE CELL is right-aligned under its right-aligned heading. `figure: true` on a column aligns
   the HEADING; the cells are this component's, so the second half lives here. Measured 2026-09-30
   across every ranked list: three of four had figure cells sitting up to 172 px left of the heading
   they belong to. The geometry is asserted in `e2e/list_ranks.spec.ts` — no unit test can see it. */
.roster-list :deep(.figure-cell) {
  text-align: right;
}

.roster-name {
  color: var(--color-accent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* the chosen row wears the annotation role in its name as well as on its edge, so it is not told
   apart by one channel alone */
.roster-list :deep(.record-row.picked) .roster-name {
  color: var(--color-annotation);
}

.roster-list :deep(.record-row:hover) .roster-name {
  text-decoration: underline;
}

/* every cell is a short word or a figure, so none of them wraps: the row stays one line and the
   columns stay comparable down the page */
.roster-list :deep(.record-row) > span,
.roster-list :deep(.record-group) > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.roster-state {
  white-space: nowrap;
}

.roster-state.success { color: var(--color-positive); }
.roster-state.failed { color: var(--color-error); }

/* a warning travels with its glyph, never on colour alone. It rides in the STATE cell: a track of
   its own stood empty on every healthy row and pushed the state off the edge. */
.roster-mark.warned {
  margin-left: var(--space-xs);
  color: var(--color-warning);
}

/* the tick timespan — the figure that says how BIG the scenario was */
.figure-covered {
  color: var(--color-text-primary);
}

/* the machine's cost, not the market's: present, and plainly secondary to everything beside it */
.figure-took {
  color: var(--color-text-secondary);
}

.positive { color: var(--color-positive); }
.negative { color: var(--color-negative); }

.hint {
  color: var(--color-text-secondary);
  font-family: monospace;
  font-size: var(--font-size-sm);
}
</style>
