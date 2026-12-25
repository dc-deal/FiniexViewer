import { amount, duration, magnitude, orDash, percentFigure, utcAfter, utcInstant } from '@/components/runs/report_format'
import type { DrawdownPeriod } from '@/types/api/report_types'
import type { FigureCard } from '@/types/figure_types'
import { t } from '@/translate'

/**
 * A drawdown period in words (viewer#65, their `portfolio` document), for its row in the run report's
 * table and its card on the run chart alike: every figure a field, the two stretches said once here.
 */

/** A stretch stated in seconds, in parentheses after its instant; nothing where none was stated. */
function lasting(seconds: number | null): string {
  return seconds === null ? '' : ` (${duration(seconds / 3600)})`
}

/** From the first value below the peak to the deepest one, the date said once; a dash for an instant unknown. */
export function toTrough(period: DrawdownPeriod): string {
  const start = utcInstant(period.started_at) || '—'
  const trough = utcAfter(period.started_at, period.trough_at) || '—'
  return `${start} → ${trough}${lasting(period.to_trough_s)}`
}

/**
 * Back at the peak, and how long the period lasted. `open` while it still was when the unit ended:
 * its end is on no record, so it has no length either. A length is also null where an instant lies
 * before the start — a session replaying an earlier stretch after a restart — and is then left out.
 */
export function recovered(period: DrawdownPeriod): string {
  if (period.recovered_at === null) return t('open')
  return `${utcAfter(period.started_at, period.recovered_at)}${lasting(period.duration_s)}`
}

/** A period's card on the run chart: the row of the table, under its rank. */
export function drawdownCard(period: DrawdownPeriod, currency: string): FigureCard {
  return {
    title: `${t('Drawdown period')} ${period.rank}`,
    details: [
      { label: t('Depth'), value: orDash(period.depth_pct, percentFigure) },
      { label: t('Amount'), value: magnitude(period.depth, currency) },
      { label: t('From peak'), value: amount(period.peak, currency) },
      { label: t('Start → trough'), value: toTrough(period) },
      { label: t('Recovered'), value: recovered(period) },
    ],
  }
}
