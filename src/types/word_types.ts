/** Where a word's explanation comes from: a served field, a glossary term, or both. */
export interface WordSource {
  /** Its key in the field catalogue. Asked first: a field's sentence is about the figure on screen. */
  field?: string
  /** Its id in the glossary, for a word that is no field or whose field is not described yet. */
  term?: string
}

/** One word explained: FiniexTestingIDE's name for it, its sentence, and where the whole of it stands. */
export interface WordCard {
  name: string
  sentence: string
  place: WordPlace
}

/** A heading of a served document, by its text. */
export interface WordPlace {
  document: string
  heading: string
}
