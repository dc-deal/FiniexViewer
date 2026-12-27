/**
 * The documentation the server carries (contract 22): its index, one document as markdown, and a
 * search that answers in passages. Mirrored from their document *Reading the documentation from the
 * API* (`/api/v1/docs/docs`).
 */

/** One served document. `name` is what `GET /docs/{name}` takes. */
export interface DocEntry {
  name: string
  title: string
  /** Their opening paragraph, as markdown: a few carry code and links. */
  summary: string
  /** The routes it describes; empty for one that explains a rule rather than a route. */
  routes: string[]
}

export interface DocsIndex {
  /** The fields that tell one document from another. */
  key: string[]
  documents: DocEntry[]
}

/** The text under one heading of one document: their unit of an answer, deliberately not a *section*. */
export interface DocPassage {
  document: string
  heading: string
  /** The line of the served document the heading stands on, counted from 1. */
  line: number
  /** Comparable within one answer and meaningless between two, so it orders and is never shown. */
  score: number
  /** The stretch that matched, as markdown on one line, cut at either end. */
  snippet: string
}

export interface DocsSearch {
  key: string[]
  query: string
  /** How many passages the answer was looked for in: what makes empty `hits` readable. */
  passages_searched: number
  /** Best first. */
  hits: DocPassage[]
  /** The words of the query that appear in no document at all. */
  terms_not_matched: string[]
}
