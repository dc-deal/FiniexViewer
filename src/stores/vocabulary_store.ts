import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { getDocTerms, getFieldCatalog } from '@/api/api_client'
import type { DocTerm } from '@/types/api/docs_types'
import type { FieldRow } from '@/types/api/field_catalog_types'
import type { WordCard } from '@/types/word_types'
import { wordSource } from '@/word_register'
import type { Word } from '@/word_register'

/** One sentence of their markdown as plain words: a card draws no code and follows no link. */
function plain(sentence: string): string {
  return sentence
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*([^*`]+)\*/g, '$1')
    .replace(/`/g, '')
}

/**
 * The words FiniexTestingIDE explains (viewer#26): its field catalogue and its glossary, each read
 * ONCE for the life of the page, because they change only with the server. The two are asked apart —
 * the catalogue is open, the glossary needs the documentation's grant — so one refused leaves the
 * other's cards standing. A failure is silent: a word without a card is the word as it always was.
 */
export const useVocabularyStore = defineStore('vocabulary', () => {
  const fields = shallowRef(new Map<string, FieldRow>())
  const terms = shallowRef(new Map<string, DocTerm>())

  async function load(): Promise<void> {
    await Promise.all([
      getFieldCatalog().then(
        catalog => { fields.value = new Map(catalog.fields.map(row => [row.field_key, row])) },
        () => {},
      ),
      getDocTerms().then(
        glossary => { terms.value = new Map(glossary.terms.map(term => [term.term_id, term])) },
        () => {},
      ),
    ])
  }

  /** What a word means, in their words; null where neither list explains it. */
  function explain(word: Word): WordCard | null {
    const source = wordSource(word)
    const row = source.field === undefined ? undefined : fields.value.get(source.field)
    if (row) return { name: row.label, sentence: plain(row.hint), place: { document: row.document, heading: row.heading } }
    const term = source.term === undefined ? undefined : terms.value.get(source.term)
    if (!term) return null
    return {
      name: term.term_names[0] ?? term.term_id,
      sentence: plain(term.definition),
      place: { document: term.document, heading: term.heading },
    }
  }

  return { load, explain }
})
