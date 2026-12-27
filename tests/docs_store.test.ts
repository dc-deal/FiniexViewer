import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import * as apiClient from '@/api/api_client'
import { useDocsStore } from '@/stores/docs_store'
import type { DocsIndex, DocsSearch } from '@/types/api/docs_types'
import indexFixture from './fixtures/docs_index.json'
import searchFixture from './fixtures/docs_search.json'

vi.mock('@/api/api_client', () => ({
  getDocsIndex: vi.fn(),
  getDocument: vi.fn(),
  searchDocs: vi.fn(),
}))

const INDEX: DocsIndex = indexFixture
const ANSWER: DocsSearch = searchFixture

/** The typing at rest: past the pause, and every answer that is ready taken in. */
async function rest(): Promise<void> {
  await vi.advanceTimersByTimeAsync(300)
}

describe('useDocsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  /** It changes only with the backend's code, so it is asked for once — and again after a failure. */
  it('reads the index once, and again only where it failed', async () => {
    vi.mocked(apiClient.getDocsIndex).mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue(INDEX)
    const docs = useDocsStore()
    await docs.loadIndex()
    expect(docs.index).toBeNull()
    expect(docs.indexError).toBe('Network Error')
    await docs.loadIndex()
    await docs.loadIndex()
    expect(docs.index).toEqual(INDEX)
    expect(docs.indexError).toBeNull()
    expect(apiClient.getDocsIndex).toHaveBeenCalledTimes(2)
  })

  it('reads a document once, and keeps why one could not be read until it can', async () => {
    vi.mocked(apiClient.getDocument).mockRejectedValueOnce(new Error("No document 'nulls' on this server")).mockResolvedValue('# Nulls')
    const docs = useDocsStore()
    await docs.read('nulls')
    expect(docs.texts.has('nulls')).toBe(false)
    expect(docs.textErrors.get('nulls')).toBe("No document 'nulls' on this server")
    // asked twice at once: one request
    await Promise.all([docs.read('nulls'), docs.read('nulls')])
    await docs.read('nulls')
    expect(docs.texts.get('nulls')).toBe('# Nulls')
    expect(docs.textErrors.has('nulls')).toBe(false)
    expect(apiClient.getDocument).toHaveBeenCalledTimes(2)
  })

  it('asks once the typing rests, with the words trimmed', async () => {
    vi.mocked(apiClient.searchDocs).mockResolvedValue(ANSWER)
    const docs = useDocsStore()
    docs.search('expec')
    await vi.advanceTimersByTimeAsync(100)
    docs.search(' expectancy ')
    expect(docs.searching).toBe(true)
    await rest()
    expect(vi.mocked(apiClient.searchDocs).mock.calls).toEqual([['expectancy']])
    expect(docs.answer).toEqual(ANSWER)
    expect(docs.searching).toBe(false)
  })

  /** An answer that arrives after a newer question was asked would show the wrong words' passages. */
  it('drops the answer to an older question', async () => {
    let late: (value: DocsSearch) => void = () => {}
    vi.mocked(apiClient.searchDocs)
      .mockImplementationOnce(() => new Promise(resolve => { late = resolve }))
      .mockResolvedValueOnce({ ...ANSWER, query: 'nulls', hits: [] })
    const docs = useDocsStore()
    docs.search('expectancy')
    await rest()
    docs.search('nulls')
    await rest()
    late(ANSWER)
    await rest()
    expect(docs.answer?.query).toBe('nulls')
    expect(docs.searching).toBe(false)
  })

  /** An empty question is refused by the server, so it is never asked: it is the index again. */
  it('asks nothing for an empty question, and lets the last answer go', async () => {
    vi.mocked(apiClient.searchDocs).mockResolvedValue(ANSWER)
    const docs = useDocsStore()
    docs.search('expectancy')
    await rest()
    docs.search('   ')
    await rest()
    expect(apiClient.searchDocs).toHaveBeenCalledTimes(1)
    expect(docs.answer).toBeNull()
    expect(docs.searching).toBe(false)
  })

  it('keeps the server\'s sentence where the search was refused', async () => {
    vi.mocked(apiClient.searchDocs).mockRejectedValue(new Error("'q' is longer than a query may be"))
    const docs = useDocsStore()
    docs.search('a very long question')
    await rest()
    expect(docs.searchError).toBe("'q' is longer than a query may be")
    expect(docs.answer).toBeNull()
    expect(docs.searching).toBe(false)
  })
})
