import { useDockStore } from '@/stores/dock_store'
import { useDocsStore } from '@/stores/docs_store'
import type { WordPlace } from '@/types/word_types'

/**
 * A word's *More* in the docked app (viewer#26): the place is asked for first, then the documentation
 * comes to the front, opened where the reader had closed it — a click on a word is a command.
 */
export function readOnInDock(): (place: WordPlace) => void {
  const docs = useDocsStore()
  const dock = useDockStore()
  return place => {
    docs.want(place)
    dock.reveal('documentation', 'command')
  }
}
