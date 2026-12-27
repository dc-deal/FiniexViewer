import MarkdownIt from 'markdown-it'
import type { Token } from 'markdown-it'

/**
 * The served documentation as the panel draws it (viewer#26). Their prose is markdown and stays
 * theirs; what is decided here is only how its parts are marked, so the panel can style them and
 * follow their links.
 *
 * HTML in a source is escaped rather than drawn: their prose writes placeholders such as `<run_id>`
 * as plain text, and as text they have to show.
 */
const markdown = new MarkdownIt({ html: false })

// a table wider than the panel scrolls in a box of its own, never the panel
markdown.renderer.rules['table_open'] = () => '<div class="doc-table"><table>\n'
markdown.renderer.rules['table_close'] = () => '</table></div>\n'

/** Where a link leads inside the served set: a document, its index (`''`), or a heading of this one. */
const SERVED = /^\/api\/v1\/docs(?:\/([^/?#]+))?(?:#(.+))?$/

/**
 * What a followed link reads: `data-doc` names the document, empty for the index and absent for a
 * place in the same document; `data-slug` the heading. Null for an address outside the served set.
 */
function linkAttributes(href: string): [string, string][] | null {
  if (href.startsWith('#')) return [['data-slug', href.slice(1)]]
  const served = SERVED.exec(href)
  if (!served) return null
  const [, name = '', slug] = served
  return slug ? [['data-doc', name], ['data-slug', slug]] : [['data-doc', name]]
}

/** The words of an inline token, its code included and its markup left out. */
function wordsOf(inline: Token | undefined): string {
  return (inline?.children ?? [])
    .map(part => part.type === 'softbreak' || part.type === 'hardbreak' ? ' ' : part.content)
    .join('')
}

/** A heading's anchor as their own `#…` links write it: lower case, spaces as hyphens, no punctuation. */
export function slugOf(heading: string): string {
  return heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-')
}

/**
 * Turns the links of one inline token into places of the panel. They keep the anchor's tag, because
 * a button cannot break across two lines of prose, and lose its address, because opening it would
 * load the raw markdown. A link that leaves the served set stands as its words alone.
 */
function placeLinks(inline: Token): void {
  const kept: Token[] = []
  let dropped = false
  for (const part of inline.children ?? []) {
    if (part.type === 'link_open') {
      const attributes = linkAttributes(String(part.attrGet('href') ?? ''))
      dropped = attributes === null
      if (!attributes) continue
      part.attrs = [['class', 'doc-link'], ['role', 'link'], ['tabindex', '0'], ...attributes]
    }
    if (part.type === 'link_close' && dropped) {
      dropped = false
      continue
    }
    kept.push(part)
  }
  inline.children = kept
}

/**
 * One document as HTML. Its first heading is left out: it is the document's title, which the panel
 * says in its own line. Every other heading carries its anchor (`data-heading`) and the line it
 * stands on in the source (`data-line`), which is how a passage of the search names its place.
 */
export function renderDocument(source: string): string {
  const env = {}
  const tokens = markdown.parse(source, env)
  if (tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1') tokens.splice(0, 3)
  const taken = new Map<string, number>()
  tokens.forEach((token, place) => {
    if (token.type === 'inline') placeLinks(token)
    if (token.type !== 'heading_open') return
    const slug = slugOf(wordsOf(tokens[place + 1]))
    const before = taken.get(slug) ?? 0
    taken.set(slug, before + 1)
    token.attrSet('data-heading', before ? `${slug}-${before}` : slug)
    token.attrSet('data-line', String((token.map?.[0] ?? 0) + 1))
  })
  return markdown.renderer.render(tokens, markdown.options, env)
}

/** A stretch of their markdown as plain words, for a line of a list: no code marks, no link addresses. */
export function plainText(source: string): string {
  return wordsOf(markdown.parseInline(source, {})[0])
}

/** The rule under a table's heading row, which says nothing once the table stands on one line. */
const TABLE_RULE = /\|(?:\s*:?-{3,}:?\s*\|)+\s*/g

/**
 * A passage's snippet without the heading it opens with, which the list names above it. Its code marks
 * go before anything is read: a snippet cut inside a word of code opens on the closing mark, and every
 * mark after it would pair with the wrong one, gluing the words between them together.
 */
export function snippetText(snippet: string, heading: string): string {
  const text = plainText(snippet.replace(/^#+ /, '').replace(TABLE_RULE, '').replace(/`/g, ''))
  const title = plainText(heading)
  return text.startsWith(title) ? text.slice(title.length).trim() : text
}
