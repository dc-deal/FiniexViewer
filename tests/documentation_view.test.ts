import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import * as apiClient from '@/api/api_client'
import { providePanelView } from '@/composables/use_panel_view'
import { useArrangementStore } from '@/stores/arrangement_store'
import { useDocsStore } from '@/stores/docs_store'
import type { DocsIndex, DocsSearch } from '@/types/api/docs_types'
import DocumentationView from '@/views/DocumentationView.vue'
import nulls from './fixtures/doc_nulls.md?raw'
import runSummary from './fixtures/doc_run_summary.md?raw'
import indexFixture from './fixtures/docs_index.json'
import searchFixture from './fixtures/docs_search.json'

vi.mock('@/api/api_client', () => ({
  getDocsIndex: vi.fn(),
  getDocument: vi.fn(),
  searchDocs: vi.fn(),
}))

const INDEX: DocsIndex = indexFixture
const ANSWER: DocsSearch = searchFixture
const TEXTS: Record<string, string> = { 'run-summary': runSummary, nulls }

/** The panel under the dock's host, which is what keeps its document. */
const Hosted = defineComponent({
  setup() {
    providePanelView('documentation')
    return () => h(DocumentationView)
  },
})

let mounted: VueWrapper | null = null

async function open(): Promise<VueWrapper> {
  mounted = mount(Hosted, { attachTo: document.body })
  await flushPromises()
  return mounted
}

async function ask(wrapper: VueWrapper, words: string): Promise<void> {
  await wrapper.find('.doc-search').setValue(words)
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
}

const titles = (wrapper: VueWrapper): string[] => wrapper.findAll('.doc-title').map(entry => entry.text())
const line = (wrapper: VueWrapper): string => wrapper.find('.doc-heading').text()
const button = (wrapper: VueWrapper, action: string) => wrapper.find<HTMLButtonElement>(`[data-action="${action}"]`)

describe('DocumentationView', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    vi.mocked(apiClient.getDocsIndex).mockResolvedValue(INDEX)
    vi.mocked(apiClient.searchDocs).mockResolvedValue(ANSWER)
    vi.mocked(apiClient.getDocument).mockImplementation(name => TEXTS[name]
      ? Promise.resolve(TEXTS[name])
      : Promise.reject(new Error(`No document '${name}' on this server`)))
  })

  afterEach(() => {
    mounted?.unmount()
    mounted = null
    vi.useRealTimers()
  })

  it('opens on the index, every document with its own summary', async () => {
    const wrapper = await open()
    expect(titles(wrapper)).toEqual(INDEX.documents.map(entry => entry.title))
    expect(line(wrapper)).toBe(`${INDEX.documents.length} documents`)
    // nowhere to go back to, and the index is on show: both stand, neither offers anything
    expect(button(wrapper, 'back').element.disabled).toBe(true)
    expect(button(wrapper, 'index').element.disabled).toBe(true)
  })

  /** Best first is the server's order, and a passage says which document it stands in. */
  it('answers a question with the passages in the order served', async () => {
    const wrapper = await open()
    await ask(wrapper, 'expectancy')
    expect(titles(wrapper)).toEqual(ANSWER.hits.map(hit => hit.heading))
    expect(wrapper.find('.doc-source').text()).toContain('Run summary')
    expect(line(wrapper)).toBe(`${ANSWER.hits.length} passages`)
    expect(wrapper.find('[data-unmatched]').exists()).toBe(false)
  })

  it('opens a passage at its heading and marks it, and goes back to the answer', async () => {
    const wrapper = await open()
    await ask(wrapper, 'expectancy')
    await wrapper.find('.doc-row').trigger('click')
    await flushPromises()
    expect(line(wrapper)).toBe('Run summary')
    expect(wrapper.find('.doc-landed').text()).toBe(ANSWER.hits[0]!.heading)
    // the question stays in its field, and the answer to it is still there
    expect(wrapper.find<HTMLInputElement>('.doc-search').element.value).toBe('expectancy')
    await button(wrapper, 'back').trigger('click')
    expect(titles(wrapper)).toEqual(ANSWER.hits.map(hit => hit.heading))
    expect(apiClient.searchDocs).toHaveBeenCalledTimes(1)
  })

  it('follows a link to another document, by the pointer and by the keyboard, and back', async () => {
    const wrapper = await open()
    await wrapper.find('[data-document="run-summary"]').trigger('click')
    await flushPromises()
    await wrapper.find('.doc-link[data-doc="nulls"]').trigger('click')
    await flushPromises()
    expect(line(wrapper)).toBe(INDEX.documents.find(entry => entry.name === 'nulls')!.title)
    await button(wrapper, 'back').trigger('click')
    await flushPromises()
    expect(line(wrapper)).toBe('Run summary')
    await wrapper.find('.doc-link[data-doc="nulls"]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(line(wrapper)).not.toBe('Run summary')
    // each document asked for once
    expect(vi.mocked(apiClient.getDocument).mock.calls.map(call => call[0])).toEqual(['run-summary', 'nulls'])
  })

  /** Typed over a document, a question shows its answer; the document is one step back. */
  it('leaves a document for the answer to a question, and comes back to it', async () => {
    const wrapper = await open()
    await wrapper.find('[data-document="nulls"]').trigger('click')
    await flushPromises()
    await ask(wrapper, 'expectancy')
    expect(titles(wrapper)).toEqual(ANSWER.hits.map(hit => hit.heading))
    await button(wrapper, 'back').trigger('click')
    await flushPromises()
    expect(wrapper.find('.doc-body').exists()).toBe(true)
    expect(wrapper.find<HTMLInputElement>('.doc-search').element.value).toBe('')
  })

  it('shows every document again at Index, and clears the question', async () => {
    const wrapper = await open()
    await ask(wrapper, 'expectancy')
    await button(wrapper, 'index').trigger('click')
    await flushPromises()
    expect(titles(wrapper)).toEqual(INDEX.documents.map(entry => entry.title))
    expect(wrapper.find<HTMLInputElement>('.doc-search').element.value).toBe('')
  })

  /** Their field to read when an answer looks wrong: those words help no ranking, and nothing else says so. */
  it('names the words no document uses, and says where nothing matched how much was searched', async () => {
    vi.mocked(apiClient.searchDocs).mockResolvedValue({ ...ANSWER, hits: [], terms_not_matched: ['provenance'], passages_searched: 338 })
    const wrapper = await open()
    await ask(wrapper, 'provenance')
    expect(wrapper.find('[data-unmatched]').text()).toBe('No document uses: provenance')
    expect(wrapper.find('[data-nothing]').text()).toBe('Nothing matched in 338 passages')
  })

  /** Kept with the panel under the arrangement, and asked for again when it opens. */
  it('opens again on the document it was left on', async () => {
    const first = await open()
    await first.find('[data-document="nulls"]').trigger('click')
    await flushPromises()
    expect(useArrangementStore().panelViews['documentation']).toEqual({ document: 'nulls' })
    first.unmount()
    const again = await open()
    expect(again.find('.doc-body').exists()).toBe(true)
    // the way back was the last visit's; the index is always one step away
    expect(button(again, 'back').element.disabled).toBe(true)
    await button(again, 'index').trigger('click')
    expect(useArrangementStore().panelViews['documentation']).toBeUndefined()
  })

  /** A document gone from the server is said in the server's words, and the index is still there. */
  it('says why a document, the index or the search could not be read', async () => {
    useArrangementStore().setPanelView('documentation', { document: 'gone' })
    const wrapper = await open()
    expect(wrapper.find('.error-msg').text()).toBe("This document could not be read: No document 'gone' on this server")
    await button(wrapper, 'index').trigger('click')
    expect(titles(wrapper).length).toBeGreaterThan(0)
    vi.mocked(apiClient.searchDocs).mockRejectedValue(new Error("'q' is too long"))
    await ask(wrapper, 'x')
    expect(wrapper.find('.error-msg').text()).toBe("The search was refused: 'q' is too long")
  })

  /** A word's *More* in another panel: the wish may be older than the panel, which then opens on it. */
  it('goes to the heading a word is explained under, and Back leads out of it', async () => {
    const heading = 'Two timespans, and they answer different questions'
    useDocsStore().want({ document: 'run-summary', heading })
    const wrapper = await open()
    expect(wrapper.find('.doc-landed').text()).toBe(heading)
    expect(useDocsStore().wanted).toBeNull()
    await button(wrapper, 'back').trigger('click')
    expect(titles(wrapper)).toHaveLength(INDEX.documents.length)
    useDocsStore().want({ document: 'nulls', heading: 'no such heading' })
    await flushPromises()
    expect(line(wrapper)).toBe(INDEX.documents.find(entry => entry.name === 'nulls')!.title)
    expect(wrapper.find('.doc-landed').exists()).toBe(false)
  })
})
