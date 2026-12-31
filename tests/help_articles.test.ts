import { describe, expect, it } from 'vitest'
import { renderDocument } from '@/components/docs/doc_markdown'
import type { DocsIndex, DocTerms } from '@/types/api/docs_types'
import deployments from './fixtures/doc_deployments.md?raw'
import nulls from './fixtures/doc_nulls.md?raw'
import runSummary from './fixtures/doc_run_summary.md?raw'
import indexFixture from './fixtures/docs_index.json'
import termsFixture from './fixtures/docs_terms.json'

/**
 * The viewer's own articles in `help/` (viewer#26), written for a reader of the app. FiniexTestingIDE
 * serves them beside its own documentation, from a copy it takes at a tag of ours, and its build
 * refuses a header it does not know or a link that leads nowhere — so both are found here first.
 */
const FILES = import.meta.glob<string>('../help/*', { query: '?raw', import: 'default', eager: true })
const INDEX: DocsIndex = indexFixture
const TERMS: DocTerms = termsFixture

interface Article {
  file: string
  header: Record<string, string>
  body: string
}

/** The header as their build reads it: `key: value`, a list of `- entry`, or a folded `>-` text. */
function headerOf(source: string): Record<string, string> {
  const header: Record<string, string> = {}
  let key = ''
  for (const line of source.split('\n')) {
    const pair = /^([a-z_]+):(.*)$/.exec(line)
    if (pair) {
      key = pair[1]!
      header[key] = pair[2]!.trim().replace(/^>-$/, '')
    } else {
      header[key] = `${header[key]} ${line.trim().replace(/^- /, '')}`.trim()
    }
  }
  return header
}

const ARTICLES: Article[] = Object.entries(FILES).map(([path, source]) => {
  const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source.replace(/\r\n/g, '\n'))
  return { file: path.split('/').at(-1)!, header: headerOf(parts?.[1] ?? ''), body: parts?.[2] ?? '' }
})

/** Each failing article by its file, so a red test says which one to open. */
function wrong(fails: (article: Article) => boolean): string[] {
  return ARTICLES.filter(fails).map(article => article.file)
}

const anchorsOf = (source: string): Set<string> =>
  new Set([...renderDocument(source).matchAll(/data-heading="([^"]*)"/g)].map(match => match[1]!))

/** The headings of the documents at hand: every article of ours, and theirs that are captured here. */
const ANCHORS = new Map<string, Set<string>>([
  ...ARTICLES.map(article => [article.header['id']!, anchorsOf(article.body)] as const),
  ['deployments', anchorsOf(deployments)],
  ['nulls', anchorsOf(nulls)],
  ['run-summary', anchorsOf(runSummary)],
])

const KNOWN = ['id', 'article_kind', 'title', 'qualifier', 'audience', 'short_text']

describe('the help articles', () => {
  it('are Markdown files and nothing else', () => {
    expect(ARTICLES.length).toBeGreaterThan(0)
    expect(wrong(article => !article.file.endsWith('.md') || !article.body.trim())).toEqual([])
  })

  it('carry the header their build reads, and no key it does not know', () => {
    expect(wrong(({ header }) => Object.keys(header).some(key => !KNOWN.includes(key)))).toEqual([])
    expect(wrong(({ header }) => KNOWN.some(key => key !== 'qualifier' && !header[key]))).toEqual([])
    expect(wrong(({ header }) => !['document', 'term'].includes(header['article_kind']!))).toEqual([])
    expect(wrong(({ header }) => header['audience'] !== 'viewer')).toEqual([])
    // a value with a comment sign or an opening backtick in it is misread unless it is quoted
    expect(wrong(({ header }) => Object.values(header).some(value => / #|^`/.test(value)))).toEqual([])
  })

  it('are named like their id, which says whose they are, and headed by their title', () => {
    expect(wrong(({ file, header }) => file !== `${header['id']}.md` || !header['id']!.startsWith('viewer-'))).toEqual([])
    expect(wrong(({ header, body }) => !body.trim().startsWith(`# ${header['title']}\n`))).toEqual([])
    expect(wrong(({ header }) => /viewer-/.test(header['title']!))).toEqual([])
  })

  it('say in one whole sentence what they are about', () => {
    expect(wrong(({ header }) => !/^[A-Z][^.!?]*\.$/.test(header['short_text']!))).toEqual([])
  })

  /** A reader of the app can open neither a file of this repository nor one of its issues. */
  it('name no path, no issue and no markup of the app', () => {
    expect(wrong(({ body }) => /<[a-z]|!\[/i.test(body))).toEqual([])
    // the words only: where a link leads is the next test's, and a served address holds `docs/` itself
    const words = (body: string): string => body.replace(/\]\([^)]*\)/g, ']')
    expect(wrong(({ body }) => /\b(src|docs|tests|e2e)\/|\.(vue|ts|md)\b|(^|\s|\w)#\d+/.test(words(body)))).toEqual([])
  })

  it('link only to what is served: their documents and terms, and one another', () => {
    const documents = new Set(INDEX.documents.map(entry => entry.name))
    const terms = new Set(TERMS.terms.map(term => term.term_id))
    for (const { header } of ARTICLES) (header['article_kind'] === 'term' ? terms : documents).add(header['id']!)
    const dead = ARTICLES.flatMap(({ file, body }) => [...body.matchAll(/\]\(([^)]*)\)/g)].map(match => match[1]!).filter(target => {
      const place = /^\/api\/v1\/docs\/(terms\/)?([a-z0-9-]+)(?:#(.+))?$/.exec(target)
      if (!place) return true
      const [, term, name, slug] = place
      if (!(term ? terms : documents).has(name!)) return true
      // a heading of a document that is not captured here is theirs to check
      const anchors = ANCHORS.get(name!)
      return slug !== undefined && anchors !== undefined && !anchors.has(slug)
    }).map(target => `${file}: ${target}`))
    expect(dead).toEqual([])
  })
})
