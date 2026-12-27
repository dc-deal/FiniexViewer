import { describe, it, expect } from 'vitest'
import { plainText, renderDocument, slugOf, snippetText } from '@/components/docs/doc_markdown'
import type { DocsIndex, DocsSearch } from '@/types/api/docs_types'
import deployments from './fixtures/doc_deployments.md?raw'
import runSummary from './fixtures/doc_run_summary.md?raw'
import indexFixture from './fixtures/docs_index.json'
import searchFixture from './fixtures/docs_search.json'

/**
 * The served documents as the panel draws them (viewer#26): which heading a passage names, where a
 * link leads, and that nothing of a source is drawn as markup of its own.
 */

function drawn(source: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = renderDocument(source)
  return host
}

describe('doc_markdown', () => {
  /** The title is the document's, which the panel says in its own line. */
  it('leaves the title out and keeps every other heading', () => {
    const host = drawn(runSummary)
    expect(host.querySelector('h1')).toBeNull()
    expect(host.querySelectorAll('h2').length).toBe(runSummary.split('\n').filter(line => line.startsWith('## ')).length)
    // a document that opens on anything else keeps it
    expect(drawn('Plain words\n\n# Late').querySelector('h1')?.textContent).toBe('Late')
  })

  /** A passage names the line its heading stands on: the line of the source, the title counted. */
  it('gives each heading the line it stands on, which is what a passage names', () => {
    const hits = (searchFixture as DocsSearch).hits.filter(hit => hit.document === 'run-summary')
    expect(hits.length).toBeGreaterThan(0)
    const host = drawn(runSummary)
    for (const hit of hits) {
      expect(host.querySelector(`[data-line="${hit.line}"]`)?.textContent, hit.heading).toBe(plainText(hit.heading))
    }
  })

  /** Their own `#…` links are written the way their anchors read. */
  it('gives each heading the anchor the links of its document name', () => {
    const host = drawn(deployments)
    const inside = [...host.querySelectorAll<HTMLElement>('.doc-link:not([data-doc])')]
    expect(inside.length).toBeGreaterThan(0)
    for (const link of inside) {
      expect(host.querySelector(`[data-heading="${link.dataset['slug']}"]`), link.dataset['slug']).not.toBeNull()
    }
    expect(slugOf('What `null` means, in short')).toBe('what-null-means-in-short')
    // the same words twice, told apart as their renderer tells them
    const twice = drawn('## Errors\n\n## Errors')
    expect([...twice.querySelectorAll('h2')].map(entry => entry.dataset['heading'])).toEqual(['errors', 'errors-1'])
  })

  it('makes a link a place of the panel, without an address to load', () => {
    const host = drawn('[one](/api/v1/docs/nulls) [two](/api/v1/docs/nulls#the-three-causes) [all](/api/v1/docs) [here](#below)')
    const links = [...host.querySelectorAll<HTMLElement>('.doc-link')]
    expect(links.map(link => [link.dataset['doc'], link.dataset['slug']])).toEqual([
      ['nulls', undefined], ['nulls', 'the-three-causes'], ['', undefined], [undefined, 'below'],
    ])
    expect(links.every(link => !link.hasAttribute('href') && link.getAttribute('role') === 'link' && link.tabIndex === 0)).toBe(true)
  })

  /** Every link of the captured documents leads to a document the index carries. */
  it('leads every link of a captured document inside the served set', () => {
    const known = new Set((indexFixture as DocsIndex).documents.map(entry => entry.name))
    const named = [runSummary, deployments].flatMap(source =>
      [...drawn(source).querySelectorAll<HTMLElement>('.doc-link[data-doc]')].map(link => link.dataset['doc']!))
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter(name => name !== '' && !known.has(name))).toEqual([])
  })

  /** Nowhere to go inside the panel, so the words stand and nothing asks to be clicked. */
  it('keeps the words of a link that leaves the served set', () => {
    const host = drawn('See [the site](https://example.com) and [a route](/api/v1/reports/runs) and [bad](javascript:alert(1)).')
    expect(host.querySelector('a')).toBeNull()
    expect(host.textContent).toContain('See the site and a route and')
  })

  /** Their prose writes placeholders in angle brackets: as text they have to show, and draw nothing. */
  it('shows markup in a source as text', () => {
    const host = drawn('Read <run_id> and <img src=x onerror=alert(1)>.')
    expect(host.querySelector('img')).toBeNull()
    expect(host.textContent).toContain('Read <run_id> and <img src=x onerror=alert(1)>.')
  })

  it('puts a table in a box of its own', () => {
    const host = drawn(runSummary)
    const tables = [...host.querySelectorAll('table')]
    expect(tables.length).toBeGreaterThan(0)
    expect(tables.every(table => table.parentElement?.className === 'doc-table')).toBe(true)
  })

  it('reads markdown as plain words for a line of the list', () => {
    expect(plainText('One `code`, **bold**\nand [a link](/api/v1/docs/nulls).')).toBe('One code, bold and a link.')
  })

  /** The heading stands above the snippet already, and a table's rule says nothing on one line. */
  it('takes the heading and a table\'s rule out of a snippet', () => {
    expect(snippetText('## The R figures `expectancy` is the mean R', 'The R figures')).toBe('expectancy is the mean R')
    expect(snippetText('e `trade_count` it covers. | Field | Meaning | |---|---| | `expectancy` | mean R', 'The analytics'))
      .toBe('e trade_count it covers. | Field | Meaning | | expectancy | mean R')
    // cut inside a word of code: the marks left over must not pair up across the words between them
    expect(snippetText('e` for a stored artifact, `expectancy` null where no trade has an R', 'Versions'))
      .toBe('e for a stored artifact, expectancy null where no trade has an R')
  })
})
