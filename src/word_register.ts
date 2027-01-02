import type { WordSource } from '@/types/word_types'

/**
 * Every word on screen that is explained where it stands (viewer#26), and whose explanation it is:
 * a field of FiniexTestingIDE's catalogue (`/fields`), a term of its glossary (`/docs/terms`), or
 * both, the field asked first. It holds NO prose: a sentence copied here would be stale the day they
 * reword theirs, with nothing saying so.
 *
 * A field may stand here before their catalogue describes it. Its word has no card until then, and
 * gets one with the server's update.
 *
 * `max_equity` and `account_max_drawdown` explain the ACCOUNT's figure. On a booking period and its totals
 * `max_equity` is the highest value inside the period (their `fields` document), so no word stands there.
 */
const WORDS = {
  // the result of a run, and of whatever part of it is on show
  net_pnl: { field: 'net_pnl' },
  profit_factor: { field: 'profit_factor' },
  win_rate: { field: 'win_rate', term: 'winning-trade' },
  expectancy: { field: 'expectancy' },
  avg_win_r: { field: 'avg_win_r' },
  avg_loss_r: { field: 'avg_loss_r' },
  total_trades: { field: 'total_trades', term: 'trade' },
  max_consecutive_wins: { field: 'max_consecutive_wins' },
  max_consecutive_losses: { field: 'max_consecutive_losses' },
  r_trade_count: { field: 'r_trade_count' },
  unit_count: { field: 'unit_count', term: 'run-unit' },
  avg_trade_duration_s: { field: 'avg_trade_duration_s' },
  gross_profit: { field: 'gross_profit' },
  gross_loss: { field: 'gross_loss' },
  total_fees: { field: 'total_fees', term: 'fees-charged' },
  fees_charged: { field: 'fees_charged', term: 'fees-charged' },
  largest_mae: { field: 'largest_mae' },
  largest_mfe: { field: 'largest_mfe' },
  excursion: { term: 'excursion' },

  // the account
  total_initial_balance: { field: 'total_initial_balance' },
  drawdown: { term: 'drawdown' },
  account_max_drawdown: { field: 'account_max_drawdown', term: 'drawdown' },
  max_drawdown: { field: 'max_drawdown', term: 'drawdown' },
  max_equity: { field: 'max_equity' },
  drawdown_period: { term: 'drawdown-period' },
  final_equity: { field: 'final_equity' },
  total_final_equity: { field: 'total_final_equity', term: 'total-final-equity' },
  account_max_drawdown_unit: { field: 'account_max_drawdown_unit' },
  open_position_count: { field: 'open_position_count' },
  unrealized_pnl: { field: 'unrealized_pnl' },
  opening_equity: { field: 'opening_equity', term: 'opening-equity' },
  currency: { field: 'currency' },

  // how orders were answered
  orders_submitted: { field: 'orders_submitted' },
  orders_adopted: { field: 'orders_adopted', term: 'adopted' },
  orders_executed: { field: 'orders_executed' },
  orders_denied: { field: 'orders_denied', term: 'denied' },
  orders_rejected: { field: 'orders_rejected' },
  orders_cancelled: { field: 'orders_cancelled' },
  orders_expired: { field: 'orders_expired' },
  orders_undelivered: { field: 'orders_undelivered', term: 'undelivered' },
  orders_unaccounted: { field: 'orders_unaccounted', term: 'unaccounted' },
  sl_tp_triggered: { field: 'sl_tp_triggered' },
  execution_rate_pct: { field: 'execution_rate_pct' },

  // one order or trade
  order_id: { field: 'order_id', term: 'order-id' },
  position_id: { field: 'position_id' },
  order_action: { field: 'action' },
  order_type: { field: 'order_type', term: 'order-type' },
  direction: { field: 'direction' },
  lots: { field: 'lots' },
  event_time: { field: 'event_time', term: 'event-time' },
  modelled_spread: { term: 'modelled-spread' },

  // what a run covers
  scenario: { term: 'scenario' },
  run_unit: { term: 'run-unit' },
  units_declared: { field: 'units_declared' },
  units_disabled: { field: 'units_disabled' },
  units_absent: { field: 'units_absent' },
  tick_timespan_seconds: { field: 'tick_timespan_seconds', term: 'tick-timespan' },
  tick_timespan_total_seconds: { field: 'tick_timespan_total_seconds', term: 'tick-timespan' },
  execution_time_ms: { field: 'execution_time_ms', term: 'execution-time' },
  symbol: { field: 'symbol' },
  market_type: { field: 'market_type' },
  data_broker_type: { field: 'data_broker_type', term: 'data-broker' },

  // the run itself
  run_id: { field: 'run_id', term: 'run' },
  start_time: { field: 'start_time' },
  run_type: { field: 'run_type', term: 'run-type' },
  run_name: { field: 'run_name' },
  run_outcome: { field: 'run_outcome', term: 'run-outcome' },
  parent: { field: 'parent_kind', term: 'parent' },
  app_version: { field: 'app_version' },
  config_snapshot: { field: 'config_snapshot', term: 'config-snapshot' },
  features_beyond_venue: { field: 'features_beyond_venue', term: 'features-beyond-venue' },
  origin_channel: { field: 'channel', term: 'origin' },
  origin_client: { field: 'client', term: 'origin' },
  origin_principal: { field: 'principal', term: 'principal' },
  origin_host: { field: 'host', term: 'host-id' },
  allow_dirty: { field: 'allow_dirty' },
  accept_composite_change: { field: 'accept_composite_change', term: 'accept-composite-change' },
  first_start: { field: 'first_start', term: 'first-start' },

  // a deployment and its sessions
  deployment: { term: 'deployment' },
  sweep: { term: 'sweep' },
  bot: { field: 'bot' },
  ran_hours: { field: 'ran_hours' },
  gap_hours: { field: 'gap_hours' },
  longest_gap_hours: { field: 'longest_gap_hours' },
} as const satisfies Record<string, WordSource>

/** A word this app explains. A panel names one, so a word without an entry does not compile. */
export type Word = keyof typeof WORDS

/** Whose explanation a word is given by. */
export function wordSource(word: Word): WordSource {
  return WORDS[word]
}

/** Every word of the register, for checking it against the panels and against their catalogue. */
export function registeredWords(): Word[] {
  return Object.keys(WORDS) as Word[]
}
