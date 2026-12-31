import { inject, provide } from 'vue'
import type { InjectionKey } from 'vue'
import type { WordCard, WordPlace } from '@/types/word_types'
import type { Word } from '@/word_register'

/** What a word on screen means, and the way to where the whole of it is explained. */
export interface WordCards {
  explain: (word: Word) => WordCard | null
  /** Puts the reader in front of the document that explains it, at its heading. */
  readOn: (place: WordPlace) => void
}

const WORD_CARDS: InjectionKey<WordCards> = Symbol('word-cards')

/** The host hands the vocabulary to every panel; none of them reads the store or knows the dock. */
export function provideWordCards(cards: WordCards): void {
  provide(WORD_CARDS, cards)
}

/** The vocabulary in force, or one that explains nothing where no host supplied it. */
export function useWordCards(): WordCards {
  return inject(WORD_CARDS, { explain: () => null, readOn: () => {} })
}
