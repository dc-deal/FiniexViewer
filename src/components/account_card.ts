import type { CallerIdentity } from '@/types/api/caller_types'
import type { Figure } from '@/types/figure_types'
import { t } from '@/translate'

function readAtLabel(at: Date): string {
  return new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(at)
}

/**
 * What a card says of the account this viewer works as — beside its name in the status bar, and on
 * its picture in the menu bar. One builder, so the two cannot come to say it differently.
 *
 * @param identity what `/caller` answered, or null before the first answer
 * @param ready whether that answer names an account
 * @param readAt when the server was last asked, or null
 */
export function accountDetails(identity: CallerIdentity | null, ready: boolean, readAt: Date | null): Figure[] {
  const rows: Figure[] = []
  if (ready && identity) {
    rows.push({ label: t('Account'), value: [identity.account, identity.account_kind].filter(Boolean).join(' · ') })
    rows.push({ label: t('Client'), value: identity.client ?? '' })
    rows.push({ label: t('Grants'), value: identity.grants?.join(' · ') || t('none') })
    if (identity.note) rows.push({ label: t('Token note'), value: identity.note })
  }
  // when the server was last asked: the identity is only ever as of that moment
  if (readAt) rows.push({ label: t('Last checked'), value: readAtLabel(readAt) })
  return rows
}
