import type { Page } from '@playwright/test'
import { fixture, FIXTURE_RUN } from './api_mock'

/**
 * A run of many scenarios (viewer#64), built from the fixture run: a day-long scenario a day, each
 * with one booking period and the trades of one of the captured scenarios — the 94-scenario
 * backtest's shape, from captured rows so every field stays one the backend serves.
 */

const DAY = 86_400_000
/** Monday 5 January 2026: ninety-six days from it reach 10 April — 27 in January, 28 in February. */
const FIRST = Date.UTC(2026, 0, 5)
export const COUNT = 96

export const name = (index: number) => `day_${String(index).padStart(2, '0')}`
const at = (index: number, hours: number) => new Date(FIRST + index * DAY + hours * 3_600_000).toISOString()

interface Rows { units?: Record<string, unknown>[], periods?: Record<string, unknown>[], trades?: Record<string, unknown>[], scenario_totals?: Record<string, unknown>[] }

/** The fixture run's roster, booking periods and trade history, multiplied. */
function manyScenarios(): Record<'roster' | 'periods' | 'trades', Record<string, unknown>> {
  const roster = fixture('scenario_details.json') as Rows & Record<string, unknown>
  const template = roster.units!.find(unit => unit['status'] === 'success')!
  const units = Array.from({ length: COUNT }, (_, index) => ({
    ...template, name: name(index), first_tick_time: at(index, 1), last_tick_time: at(index, 22),
  }))

  const booked = fixture('run_booking_periods.json') as Rows & Record<string, unknown>
  const period = booked.periods![0]!
  const periods = Array.from({ length: COUNT }, (_, index) => ({
    ...period, unit_name: name(index), period_no: 1, opened_at: at(index, 1), closed_at: at(index, 22),
  }))

  const history = fixture('trade_history.json') as Rows & Record<string, unknown>
  const scenarios = [...new Set(history.trades!.map(row => row['scenario_name'] as string))]
  const trades = Array.from({ length: COUNT }, (_, index) => history.trades!
    .filter(row => row['scenario_name'] === scenarios[index % scenarios.length])
    .map(row => ({ ...row, scenario_name: name(index), position_id: `${row['position_id'] as string}_${index}` })))
    .flat()
  const totals = Array.from({ length: COUNT }, (_, index) => history.scenario_totals!
    .filter(row => row['scenario_name'] === scenarios[index % scenarios.length])
    .map(row => ({ ...row, scenario_name: name(index) })))
    .flat()

  return {
    roster: { ...roster, units, scenario_count: COUNT, failed_scenario_count: 0, completed_scenario_count: COUNT },
    periods: { ...booked, periods, unit_totals: [], period_count: COUNT, period_unit_count: COUNT },
    trades: { ...history, trades, count: trades.length, scenario_totals: totals },
  }
}

/** Serves the multiplied run in place of the fixture run's roster, booking periods and trade history. */
export async function serveManyScenarios(page: Page): Promise<void> {
  const { roster, periods, trades } = manyScenarios()
  // registered after the mock, so they answer first: Playwright tries the newest route first
  await page.route(`**/api/v1/reports/runs/${FIXTURE_RUN}/scenario-details`, route => route.fulfill({ json: roster }))
  await page.route(`**/api/v1/reports/runs/${FIXTURE_RUN}/booking-periods`, route => route.fulfill({ json: periods }))
  await page.route(`**/api/v1/reports/runs/${FIXTURE_RUN}/trade-history`, route => route.fulfill({ json: trades }))
}
