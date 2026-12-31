/**
 * What the API says about its own fields (`GET /fields`): one row per served key. Mirrored from their
 * document *What a field is called, and what it means* (`/api/v1/docs/fields`). The catalogue grows
 * without a contract raise, so a key without a row is an ordinary answer.
 */

/** One value of a field that holds one of a fixed set, with the words to show for it. */
export interface FieldValueLabel {
  value: string
  label: string
}

export interface FieldRow {
  /** The key as it is served, without the block it stands in: `channel` for `origin.channel`. */
  field_key: string
  /** The words to show for the field. */
  label: string
  /** One sentence saying what it holds, short enough for a tooltip; markdown. */
  hint: string
  /** Where it is explained in full: the served document and the heading in it. */
  document: string
  heading: string
  /** A value the field can hold, in the type it is served in. */
  example: unknown
  value_labels: FieldValueLabel[]
  /** What null means for the field, as a clause; null where no response serves it as null. */
  null_text: string | null
  /** The id of the glossary term behind the field, or null where it has none. */
  glossary_term: string | null
}

export interface FieldCatalog {
  key: string[]
  fields: FieldRow[]
}
