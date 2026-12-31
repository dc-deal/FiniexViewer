/**
 * A place in a served document: the line a passage names, the anchor a link names, the heading's own
 * text a word's explanation names, or how far the reader had scrolled. An empty one is the document's
 * start.
 */
export interface DocSpot {
  line?: number
  slug?: string
  heading?: string
  top?: number
}

/** One line of the documentation's list: a document of the index, or a passage of an answer. */
export interface DocRow {
  key: string
  document: string
  title: string
  /** The document a passage stands in; null for a document itself. */
  source: string | null
  text: string
  spot: DocSpot
}
