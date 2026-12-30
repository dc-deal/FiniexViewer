import type { PortfolioReport, WarningsErrorsReport } from '@/types/api/report_types'

/**
 * What a scenario's ticks recorded WITHOUT A QUOTE were given in place of one (contract 33): bid and
 * ask half the spread estimated for the previous day below and above the traded price.
 */
export interface ModelledSpreadDetail {
  factor: number                    // the share of the estimated spread applied; 0 models nothing
  estimator_version: number
  ticks_without_quote: number
  // of those, the ones given a quote — the rest had no usable estimate before their day and kept bid = ask
  ticks_modelled: number
  median_spread_bps: number | null  // the median full spread given, in bps of the price; null where none was
  // identifies what was charged: two runs with the same digest priced their fills from the same day estimates
  day_digest: string
}

/**
 * `GET /api/v1/reports/runs/{run_id}/scenario-details` — the ROSTER of a run.
 *
 * Settled with the backend 2026-09-25: this is the authority for "which scenarios does this run
 * have". It is the one section built from the batch ITSELF rather than from results, so a scenario
 * that produced nothing is still a row, carrying the reason it produced nothing. Every other
 * per-unit list is shorter, because each answers a different question — declared, attempted,
 * produced, counted.
 *
 * **Backtests only, by construction.** A session has no scenario grid: a session IS one unit, and
 * the equivalent one level up is a deployment's session list. The route answers
 * `404 artifact_not_produced` for an AutoTrader session, which the client turns into an absence.
 */
export interface ScenarioRow {
  name: string
  symbol: string
  /**
   * The broker whose tick archive this unit read — the glossary calls it the `data broker`, and
   * the row carries no second field for it by the backend's decision.
   *
   * Named `data_source` until contract 14, where that word was split: a report's `data_source`
   * was a BROKER, while a stress configuration's is whichever INPUT an outage hits.
   */
  data_broker_type: string
  /**
   * `crypto` | `forex` — added in contract 5 and NOT back-filled, so a run recorded before that
   * reads `''`. Empty means not stated, never "no market".
   */
  market_type: string
  account_currency: string
  /** False where the currency was inherited rather than named by the scenario. */
  account_currency_explicit: boolean
  /**
   * `success` | `failed` today. Typed as a plain string rather than a closed union: the vocabulary
   * is the backend's and a third value would arrive as itself, where a union would have made the
   * mirror silently wrong instead of merely unfamiliar.
   */
  status: string
  /**
   * Plural fields that hold a COMMA-JOINED list rather than an array — measured over 370 rows, two
   * of them read `'production,unknown'`. Reported to the backend 2026-09-27; until they are arrays
   * these are rendered as they arrive and never split, because splitting invents a list.
   */
  data_origin_classes: string
  data_origin_evidence_grades: string
  price_bases: string
  data_format_versions: string
  // null where the scenario read no tick without a quote
  modelled_spread: ModelledSpreadDetail | null
  execution_time_ms: number
  ticks_processed: number
  first_tick_time: string
  last_tick_time: string
  tick_timespan_seconds: number
  /**
   * The four decision counters. `null` means NOTHING COUNTED THEM — the decision tracker sits on
   * the hot path and is off by default in the simulation — and 0 means counted and none. They read
   * 0 on an artifact written before contract 9, which is the not-back-filled case rather than a
   * measurement. Nothing is rendered or sorted from them: a zero nobody reported is not a figure.
   */
  buy_signals: number | null
  sell_signals: number | null
  flat_signals: number | null
  trades_requested: number | null
  /**
   * The decisions that asked to buy or sell, the buy and the sell signals together, and it and
   * `trades_requested` in percent (contract 52): 0.0 over no pass, null where the decisions were not
   * counted — null exactly where the four counters above are. Per PASS since contract 57, algo and
   * heartbeat passes together; on a backtest recorded before, each pass was one tick, so it reads as before.
   */
  non_flat_signals: number | null
  non_flat_signal_pct: number | null
  trades_requested_pct: number | null
  /**
   * How often the algo computed, and how often a heartbeat logic's decision ran between ticks
   * (contract 57). A backtest computes once for the ticks of one millisecond, so `algo_passes` falls
   * below `ticks_processed`, which still counts ticks. Null on a backtest recorded before 57.
   */
  algo_passes: number | null
  ghost_passes: number | null
  /** How many workers the scenario DECLARES — read from its configuration, so a refused one has it too. */
  worker_count: number
  /** Both empty on a scenario that ran; both set on one that did not. */
  error_type: string
  error_message: string
}

/** One data broker the run drew on, and which scenarios used it. */
export interface ScenarioDataBroker {
  data_broker_type: string
  market_type: string
  scenario_count: number
  symbols: string[]
  price_bases: string
  // whose data that broker's scenarios read, de-duplicated over them and comma-joined (contract 60)
  data_origin_classes: string
}

/** What makes one row of each list unique, one entry per list — contract 9. */
/**
 * What the scenario roster renders: the complete list of a run's scenarios, joined with what each
 * one actually produced.
 *
 * Composed by the host rather than served as one response, and the join is legitimate rather than
 * invented: the unit is ONE identity under several field names — `scenario_details.units[].name`,
 * `portfolio.units[].name`, `warnings_errors.errors[].name`, `warnings[].scope` — confirmed in the
 * backend's code and stated in their architecture document as a foreign key. Nothing here derives
 * a figure; every number shown comes from a field, and a unit with no matching row simply shows no
 * number rather than a zero it never reported.
 *
 * The three parts answer three different questions, which is why they belong side by side: the
 * roster says WHAT WAS DECLARED, the portfolio what it EARNED, the warnings what WENT WRONG. A
 * reader scanning forty scenarios needs all three at once, and no single response carries them.
 */
export interface ScenarioRosterView {
  scenarios: ScenarioDetailsReport
  /** Null where the run carries no portfolio — then the roster shows no figures, not zeros. */
  portfolio: PortfolioReport | null
  /** Null where the run carries no warnings/errors section. */
  warningsErrors: WarningsErrorsReport | null
}

export interface ScenarioDetailsKeys {
  units: string[]
  data_brokers: string[]
}

export interface ScenarioDetailsReport {
  run_id: string
  units: ScenarioRow[]
  data_brokers: ScenarioDataBroker[]
  keys: ScenarioDetailsKeys
  /**
   * The rows counted (contract 52): every scenario that ran, a failed one included — unlike the run
   * summary's `unit_count`, which counts the units that produced figures — and those whose status is
   * other than `success`.
   */
  scenario_count: number
  completed_scenario_count: number
  failed_scenario_count: number
}
