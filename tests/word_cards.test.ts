import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import * as apiClient from '@/api/api_client'
import FigureBlock from '@/components/base/FigureBlock.vue'
import ExecutivePanel from '@/components/runs/ExecutivePanel.vue'
import { provideWordCards } from '@/composables/use_word_cards'
import { useVocabularyStore } from '@/stores/vocabulary_store'
import type { DocTerms } from '@/types/api/docs_types'
import type { FieldCatalog } from '@/types/api/field_catalog_types'
import type { RunSummary } from '@/types/api/report_types'
import type { Figure } from '@/types/figure_types'
import type { WordCard, WordPlace } from '@/types/word_types'
import { registeredWords, wordSource } from '@/word_register'
import type { Word } from '@/word_register'
import termsFixture from './fixtures/docs_terms.json'
import fieldsFixture from './fixtures/fields.json'
import runSummaryFixture from './fixtures/run_summary.json'
import { cardOf } from './word_card_helpers'

vi.mock('@/api/api_client', () => ({
  getFieldCatalog: vi.fn(),
  getDocTerms: vi.fn(),
}))

const FIELDS: FieldCatalog = fieldsFixture
const TERMS: DocTerms = termsFixture
const SUMMARY = runSummaryFixture as unknown as RunSummary

const SOURCES = import.meta.glob<string>('../src/**/*.{vue,ts}', { query: '?raw', import: 'default', eager: true })

/** Every word a panel names: on a figure or a column, on a template's row, or in the orders' table. */
function wordsOnScreen(): Set<string> {
  const named = [/\bword: '(\w+)'/g, /\bword="(\w+)"/g, /summary\.\w+, '(\w+)'\]/g]
  return new Set(Object.values(SOURCES).flatMap(source =>
    named.flatMap(pattern => [...source.matchAll(pattern)].map(match => match[1]!))))
}

/** A panel under a host that explains words, and what was asked to be read on. */
function hosted(render: () => ReturnType<typeof h>, explain: (word: Word) => WordCard | null) {
  const readOn = vi.fn<(place: WordPlace) => void>()
  const Host = defineComponent({
    setup() {
      provideWordCards({ explain, readOn })
      return render
    },
  })
  return { wrapper: mount(Host, { attachTo: document.body }), readOn }
}

const CARD: WordCard = {
  name: 'Net P&L',
  sentence: 'The realised profit or loss after fees.',
  place: { document: 'runs', heading: 'What the run did' },
}

describe('the register of words', () => {
  /** A word that outlived the thing it explained, or one a panel names in a form this cannot read. */
  it('holds no word that no screen uses', () => {
    const used = wordsOnScreen()
    expect(used.size).toBeGreaterThan(0)
    expect(registeredWords().filter(word => !used.has(word))).toEqual([])
  })

  it('names a source for every word a screen uses', () => {
    const registered = new Set<string>(registeredWords())
    expect([...wordsOnScreen()].filter(word => !registered.has(word))).toEqual([])
    expect(registeredWords().filter(word => !wordSource(word).field && !wordSource(word).term)).toEqual([])
  })

  /** A renamed field or term would leave its word without a card, and nothing on screen would say so. */
  it('points only at what the server names: a term it serves, a field it describes or answers with', () => {
    const terms = new Set(TERMS.terms.map(term => term.term_id))
    const known = new Set([
      ...FIELDS.fields.map(row => row.field_key),
      ...Object.keys(SUMMARY),
      ...Object.keys(SUMMARY.currencies[0]!),
    ])
    const dead = registeredWords().filter(word => {
      const { field, term } = wordSource(word)
      return (field !== undefined && !known.has(field)) || (term !== undefined && !terms.has(term))
    })
    expect(dead).toEqual([])
  })

  /** The densest panel and the newest reader: every figure of it can be asked for. */
  it('explains every figure of the executive summary', () => {
    const row = { ...SUMMARY.currencies[0]!, unit_count: 2, open_position_count: 1, fees_charged: 1, total_fees: 2 }
    const model = { ...SUMMARY, currencies: [row, { ...row, currency: 'EUR', final_equity: 1 }] }
    const { wrapper } = hosted(() => h(ExecutivePanel, { model }), () => CARD)
    const plain = wrapper.findAll('.figure:not(.word-explained) dt').map(entry => entry.text())
    expect(wrapper.findAll('.figure.word-explained').length).toBeGreaterThan(0)
    expect(plain).toEqual([])
    wrapper.unmount()
  })
})

describe('useVocabularyStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(apiClient.getFieldCatalog).mockResolvedValue(FIELDS)
    vi.mocked(apiClient.getDocTerms).mockResolvedValue(TERMS)
  })

  it('explains a word by its field, in their label and their sentence', async () => {
    const vocabulary = useVocabularyStore()
    expect(vocabulary.explain('net_pnl')).toBeNull()
    await vocabulary.load()
    const row = FIELDS.fields.find(entry => entry.field_key === 'net_pnl')!
    expect(vocabulary.explain('net_pnl')).toEqual({
      name: row.label, sentence: row.hint, place: { document: row.document, heading: row.heading },
    })
    // a card draws words, never the marks of their markdown
    expect(FIELDS.fields.find(entry => entry.field_key === 'direction')!.hint).toContain('`')
    expect(vocabulary.explain('direction')!.sentence).not.toContain('`')
  })

  it('falls back on the glossary where the field is not described, and stays silent without either', async () => {
    const vocabulary = useVocabularyStore()
    vi.mocked(apiClient.getFieldCatalog).mockResolvedValue({ ...FIELDS, fields: [] })
    await vocabulary.load()
    expect(vocabulary.explain('orders_denied')!.name).toBe('denied')
    expect(vocabulary.explain('net_pnl')).toBeNull()
  })

  /** The trade list heads two columns with a bare abbreviation; its one card has to name them both. */
  it('says of MAE and of MFE what each of them stands for', async () => {
    const vocabulary = useVocabularyStore()
    await vocabulary.load()
    const { sentence } = vocabulary.explain('excursion')!
    expect(sentence).toContain('(MAE)')
    expect(sentence).toContain('(MFE)')
  })

  /** The glossary needs a grant and the catalogue none, so one can be refused on its own. */
  it('keeps the one list where the other is refused', async () => {
    const vocabulary = useVocabularyStore()
    vi.mocked(apiClient.getDocTerms).mockRejectedValue(new Error('Forbidden'))
    await vocabulary.load()
    expect(vocabulary.explain('net_pnl')).not.toBeNull()
    expect(vocabulary.explain('drawdown')).toBeNull()
  })
})

describe('the help card of a word', () => {
  let wrapper: VueWrapper | null = null

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
  })

  const FIGURES: Figure[] = [
    { label: 'Net P&L', value: '-50.60 USD', word: 'net_pnl', title: 'Closed trades only.' },
    { label: 'Leverage', value: '30' },
    { label: 'Fees', value: '9.17 USD', word: 'total_fees' },
  ]

  function block(explain: (word: Word) => WordCard | null = () => CARD) {
    const host = hosted(() => h(FigureBlock, { figures: FIGURES }), explain)
    wrapper = host.wrapper
    return { figures: wrapper.findAll<HTMLElement>('.figure'), readOn: host.readOn }
  }

  it('says their sentence, then our caveat, and leads on to their document', async () => {
    const { figures, readOn } = block()
    const card = await cardOf(figures[0]!)
    expect([...card!.querySelectorAll('.help-name, .help-sentence')].map(entry => entry.textContent))
      .toEqual([CARD.name, CARD.sentence, 'Closed trades only.'])
    card!.querySelector<HTMLElement>('[data-action="word-more"]')!.click()
    expect(readOn).toHaveBeenCalledExactlyOnceWith(CARD.place)
  })

  /** The word on screen is a short form of theirs in many a column, and theirs is the one to look up. */
  it('is headed by the word on screen, and by theirs too where they differ', async () => {
    const { figures } = block()
    expect((await cardOf(figures[2]!))!.querySelector('.help-name')!.textContent).toBe(`Fees · ${CARD.name}`)
  })

  it('stands alone with our caveat where their lists do not explain the word', async () => {
    const { figures } = block(() => null)
    const card = await cardOf(figures[0]!)
    expect(card!.querySelector('.help-name')!.textContent).toBe('Net P&L')
    expect(card!.querySelector('[data-action="word-more"]')).toBeNull()
    // neither explained nor with a caveat: the pair is drawn as it is, and nothing offers itself
    expect(figures[2]!.classes()).not.toContain('word-explained')
  })

  /** Forty figures must not be forty stops of the Tab key. */
  it('makes one block one stop: the arrows move inside it, and Enter reads on', async () => {
    const { figures, readOn } = block()
    expect(figures[1]!.attributes('tabindex')).toBeUndefined()
    // the group knows its members a tick after it is mounted
    await flushPromises()
    figures[0]!.element.focus()
    await figures[0]!.trigger('keydown', { key: 'ArrowDown' })
    await vi.waitFor(() => expect(document.activeElement).toBe(figures[2]!.element))
    expect(figures.filter(pair => pair.attributes('tabindex') === '0')).toHaveLength(1)
    await figures[2]!.trigger('keydown', { key: 'Enter' })
    expect(readOn).toHaveBeenCalledExactlyOnceWith(CARD.place)
  })
})
