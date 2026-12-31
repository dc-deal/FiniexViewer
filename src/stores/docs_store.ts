import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { getDocsIndex, getDocument, searchDocs } from '@/api/api_client'
import type { DocsIndex, DocsSearch } from '@/types/api/docs_types'
import type { WordPlace } from '@/types/word_types'

/** How long the typing has to rest before the server is asked. */
const SEARCH_PAUSE_MS = 250

function sentenceOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * The documentation the server carries (viewer#26): its index and each document read ONCE, because
 * they change only with the backend's code, and its search asked as the reader types. Kept for the
 * life of the page, which a switch of the server ends.
 *
 * The errors are held as the bare sentence; the panel says what failed around it.
 */
export const useDocsStore = defineStore('docs', () => {
  const index = shallowRef<DocsIndex | null>(null)
  const indexError = ref<string | null>(null)
  /** Each document read so far, by name. */
  const texts = shallowRef(new Map<string, string>())
  /** Why a document could not be read, by name; asked for again, it is no longer here. */
  const textErrors = shallowRef(new Map<string, string>())
  /** The last answer. It stands while the next one is on its way, so the list does not blink. */
  const answer = shallowRef<DocsSearch | null>(null)
  const searchError = ref<string | null>(null)
  const searching = ref(false)
  /** A place another panel asked to be read at; the documentation panel goes there and takes it away. */
  const wanted = shallowRef<WordPlace | null>(null)

  let askedIndex = false
  const reading = new Set<string>()
  let pause: ReturnType<typeof setTimeout> | undefined
  let latest = 0

  async function loadIndex(): Promise<void> {
    if (askedIndex) return
    askedIndex = true
    try {
      index.value = await getDocsIndex()
      indexError.value = null
    } catch (error) {
      // asked again by the next panel that opens
      askedIndex = false
      indexError.value = sentenceOf(error)
    }
  }

  async function read(name: string): Promise<void> {
    if (texts.value.has(name) || reading.has(name)) return
    reading.add(name)
    try {
      const text = await getDocument(name)
      texts.value = new Map(texts.value).set(name, text)
      const errors = new Map(textErrors.value)
      if (errors.delete(name)) textErrors.value = errors
    } catch (error) {
      textErrors.value = new Map(textErrors.value).set(name, sentenceOf(error))
    } finally {
      reading.delete(name)
    }
  }

  /** Asks once the typing rests. A newer question drops the answer to an older one; an empty one is none. */
  function search(query: string): void {
    clearTimeout(pause)
    const own = ++latest
    const question = query.trim()
    if (!question) {
      answer.value = null
      searchError.value = null
      searching.value = false
      return
    }
    searching.value = true
    pause = setTimeout(() => void ask(question, own), SEARCH_PAUSE_MS)
  }

  async function ask(question: string, own: number): Promise<void> {
    try {
      const found = await searchDocs(question)
      if (own !== latest) return
      answer.value = found
      searchError.value = null
    } catch (error) {
      if (own !== latest) return
      answer.value = null
      searchError.value = sentenceOf(error)
    }
    searching.value = false
  }

  /** Asks for a place in a document; the panel may not be open yet, so the wish waits for it. */
  function want(place: WordPlace | null): void {
    wanted.value = place
  }

  return { wanted, want, index, indexError, texts, textErrors, answer, searchError, searching, loadIndex, read, search }
})
