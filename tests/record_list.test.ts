import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import RecordList from '@/components/base/RecordList.vue'
import HoverCard from '@/components/base/HoverCard.vue'
import type { ListBand, ListColumn, ListGroup } from '@/types/list_types'
import { cardOf } from './word_card_helpers'

interface Row {
  id: string
  unit: string
  net: number
}

const COLUMNS: ListColumn[] = [
  { label: 'Unit', width: 'minmax(0, 1fr)' },
  { label: 'Net', width: 'auto', figure: true },
]

const ROWS: Row[] = [
  { id: 'a', unit: 'alpha', net: 1 },
  { id: 'b', unit: 'beta', net: -2 },
  { id: 'c', unit: 'alpha', net: 3 },
]

/**
 * `RecordList` is a GENERIC single-file component: its row type is inferred where it is used in a
 * template. Through `mount` there is no template to infer from, so every slot scope arrives as
 * `unknown` and the type parameter is lost. These two narrow it once, here, rather than at each of
 * the six slots that would otherwise need it — the alternative is a host `.vue`, which
 * `tsconfig.tests.json` does not compile.
 */
function rowOf(scope: unknown): Row {
  return (scope as { row: Row }).row
}

function asRow(value: unknown): Row {
  return value as Row
}

function groupOf(scope: unknown): ListGroup<Row> {
  return (scope as { group: ListGroup<Row> }).group
}

function markerOf(scope: unknown): string {
  return (scope as { marker: string }).marker
}

interface ListProps {
  hideHead?: boolean
  inert?: boolean
  rowCard?: (row: unknown) => { title: string, details: { label: string, value: string }[] } | null
  groupCard?: (group: ListGroup<unknown>) => { title: string, details: { label: string, value: string }[] } | null
  isPicked?: (row: unknown) => boolean
  hasDetail?: (row: unknown) => boolean
  groupBy?: (row: unknown) => string
  isOpen?: (key: string) => boolean
  showsGroupHead?: (key: string) => boolean
  measureClosed?: boolean
  showsChildren?: (row: unknown) => boolean
  rowClass?: (row: unknown) => string | undefined
  bands?: ListBand[]
  columns?: ListColumn[]
  headOf?: (group: ListGroup<unknown>) => unknown
  foldColumn?: string
}

function mountList(props: ListProps = {}, slots: Record<string, unknown> = {}) {
  return mount(RecordList, {
    props: { rows: ROWS, columns: COLUMNS, rowKey: (row: unknown) => asRow(row).id, ...props },
    slots: {
      default: (scope: unknown) => [
        h('span', rowOf(scope).unit),
        h('span', String(rowOf(scope).net)),
      ],
      ...slots,
    },
  })
}

describe('RecordList — the flat list', () => {
  it('draws one row per record, under one set of headings', () => {
    const wrapper = mountList()
    expect(wrapper.findAll('.record-head')).toHaveLength(1)
    expect(wrapper.findAll('.record-row')).toHaveLength(3)
    expect(wrapper.findAll('.record-group')).toHaveLength(0)
  })

  /**
   * A heading wider than its column is CLIPPED, so its title is how it can still be read in full.
   * Where a column declares a `hint` the meaning follows the label rather than replacing it — a
   * field whose own name misleads needs both, and the clipping affordance must survive.
   */
  /**
   * One class the caller puts on a row, for a distinction only it can see. The list keeps its own
   * states beside it rather than handing the class list over.
   */
  it('lets the caller mark a row without losing the list`s own states', () => {
    const wrapper = mountList({ rowClass: (row: unknown) => asRow(row).net > 0 ? 'up' : undefined })
    const rows = wrapper.findAll('.record-row')
    expect(rows[0]!.classes()).toContain('up')
    expect(rows[1]!.classes()).not.toContain('up')
    // the list's own class is still there
    expect(rows[0]!.classes()).toContain('record-row')
  })

  describe('what a heading says on hover', () => {
    it('is the label alone where the column declares no hint', () => {
      const heads = mountList().findAll('.record-head > span')
      expect(heads[0]!.attributes('title')).toBe('Unit')
    })

    /** Two cards over one word would cover each other, so the browser's own title gives way. */
    it('is a help card where the column declares a hint, and the label stays for the rest', async () => {
      const wrapper = mountList({
        columns: [
          { label: 'Order id', hint: 'the id of the POSITION, not of the order', width: 'auto' },
          { label: 'Net', width: 'auto', figure: true },
        ],
      })
      const heads = wrapper.findAll('.record-head > span')
      expect(heads[0]!.attributes('title')).toBeUndefined()
      const card = await cardOf(heads[0]!)
      expect(card?.querySelector('.help-name')?.textContent).toBe('Order id')
      expect(card?.querySelector('[data-word-note]')?.textContent).toBe('the id of the POSITION, not of the order')
      wrapper.unmount()
      expect(heads[1]!.attributes('title')).toBe('Net')
    })
  })

  /**
   * The tracks are declared ONCE on the list and adopted by every row through `subgrid`. Measured
   * 2026-09-29: with a grid on each row instead, the figures drifted 99 px across fourteen rows.
   * So the tracks belonging to the list, and not to a row, is the load-bearing part.
   */
  it('owns the grid tracks itself', () => {
    const wrapper = mountList()
    expect(wrapper.find('.record-list').attributes('style'))
      .toContain('--list-tracks: minmax(0, 1fr) auto')
  })

  /**
   * A row that CAN be chosen is a toggle, and a reader who cannot see the marked edge needs the
   * state said out loud. Absent where the caller has no notion of choosing, so an ordinary list of
   * records does not announce itself as a row of buttons that remember something.
   */
  it('announces a chosen row as chosen, and only where rows can be chosen', () => {
    const picking = mountList({ isPicked: (row: unknown) => asRow(row).id === 'b' })
    const rows = picking.findAll('.record-row')
    expect(rows[0]!.attributes('aria-pressed')).toBe('false')
    expect(rows[1]!.attributes('aria-pressed')).toBe('true')

    expect(mountList().find('.record-row').attributes('aria-pressed')).toBeUndefined()
  })

  it('reports which row was clicked', async () => {
    const wrapper = mountList()
    await wrapper.findAll('.record-row')[1]!.trigger('click')
    expect(wrapper.emitted('pick')?.[0]?.[0]).toMatchObject({ id: 'b' })
  })

  it('draws a spanning detail line only where the caller says there is one', () => {
    const wrapper = mountList(
      { hasDetail: (row: unknown) => asRow(row).net < 0 },
      { detail: (scope: unknown) => h('span', `failed: ${rowOf(scope).id}`) },
    )
    const details = wrapper.findAll('.record-detail')
    expect(details).toHaveLength(1)
    expect(details[0]!.text()).toBe('failed: b')
  })
})

describe('RecordList — the card beside a row', () => {
  /**
   * The LIST wraps the row, not the caller: reka-ui's trigger takes a single element and that
   * element is the row button, which this component owns so the four states and the focus ring live
   * in one place. The caller only has eight sibling cells to offer.
   */
  it('wraps a row whose caller has more to say than the columns hold', () => {
    const wrapper = mountList({
      rowCard: (row: unknown) => ({
        title: asRow(row).unit,
        details: [{ label: 'Net', value: String(asRow(row).net) }],
      }),
    })
    expect(wrapper.findAllComponents(HoverCard)).toHaveLength(3)
  })

  /**
   * Not merely tidiness: wrapping unconditionally would mount a tooltip context per row — five
   * hundred of them on a long trade list, for a list that offers no card at all.
   */
  it('mounts no card machinery at all where no card was offered', () => {
    expect(mountList().findAllComponents(HoverCard)).toHaveLength(0)
  })

  it('offers no card for a row the caller answers null for', () => {
    const wrapper = mountList({
      rowCard: (row: unknown) => asRow(row).net < 0
        ? { title: 'loss', details: [] }
        : null,
    })
    expect(wrapper.findAllComponents(HoverCard)).toHaveLength(1)
  })

  /**
   * A read-only row can hold more than its columns too — the booking periods' rows. It stays no
   * control, and it can be focused, so its card is not the pointer's alone.
   */
  it('gives a read-only row its card without making it a control', () => {
    const wrapper = mountList({
      inert: true,
      rowCard: (row: unknown) => ({ title: asRow(row).unit, details: [] }),
    })
    expect(wrapper.findAllComponents(HoverCard)).toHaveLength(3)
    const rows = wrapper.findAll('.record-row')
    expect(rows.every(row => row.element.tagName !== 'BUTTON')).toBe(true)
    expect(rows.every(row => row.attributes('tabindex') === '0' && row.classes('readable'))).toBe(true)
  })

  it('leaves a read-only row without a card out of the keyboard order', () => {
    const rows = mountList({ inert: true }).findAll('.record-row')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.some(row => row.attributes('tabindex') !== undefined)).toBe(false)
  })
})

describe('RecordList — the card beside a group heading', () => {
  const groupBy = (row: unknown) => asRow(row).unit
  const groupSlot = { group: (scope: unknown) => h('span', groupOf(scope).key) }

  it('wraps a heading the caller has a card for, and no other', () => {
    const wrapper = mountList({
      groupBy,
      isOpen: () => true,
      groupCard: group => group.key === 'alpha' ? { title: 'alpha · EUR', details: [] } : null,
    }, groupSlot)
    const cards = wrapper.findAllComponents(HoverCard)
    expect(cards).toHaveLength(1)
    expect(cards[0]!.props('title')).toBe('alpha · EUR')
    // the wrapped heading is still the heading: both stay buttons that open and close their group
    expect(wrapper.findAll('button.record-group')).toHaveLength(2)
  })

  // a plain heading cannot be focused, so a card on it would exist for a pointer alone
  it('offers no card on a heading that is not a control', () => {
    const wrapper = mountList({
      groupBy,
      groupCard: () => ({ title: 'any', details: [] }),
    }, groupSlot)
    expect(wrapper.findAll('.record-group')).not.toHaveLength(0)
    expect(wrapper.findAllComponents(HoverCard)).toHaveLength(0)
  })
})

describe('RecordList — groups', () => {
  const groupBy = (row: unknown) => asRow(row).unit
  /** Mirrors a panel: the list decides the glyph and its state, the caller places it in a cell. */
  const groupSlot = {
    group: (scope: unknown) => h('span', [
      markerOf(scope) ? h('span', { class: 'record-marker' }, markerOf(scope)) : null,
      groupOf(scope).key,
    ]),
  }

  /**
   * Groups appear in the order their FIRST row does, so the sort the reader chose above the list
   * decides their order too. A group order of the component's own would silently override it.
   */
  it('partitions in the order the rows arrive, not alphabetically', () => {
    const wrapper = mountList({ groupBy }, groupSlot)
    const keys = wrapper.findAll('.record-group').map(button => button.text())
    expect(keys).toEqual(['alpha', 'beta'])
    expect(wrapper.findAll('.record-row')).toHaveLength(3)
  })

  it('draws the heading of a closed group but none of its rows', () => {
    const wrapper = mountList(
      { groupBy, isOpen: (key: string) => key !== 'alpha' },
      groupSlot,
    )
    expect(wrapper.findAll('.record-group')).toHaveLength(2)
    expect(wrapper.findAll('.record-row')).toHaveLength(1)
  })

  /**
   * A closed group's rows widen no `auto` track unless they are in the grid: a list that asks for it
   * draws them anyway — with no height, unseen and out of reach — so opening the group moves no
   * column. Only the closed group's rows, and only where asked.
   */
  it('measures the rows of a closed group where asked, unseen and out of reach', () => {
    const closed = { groupBy, isOpen: (key: string) => key !== 'alpha' }
    const measured = mountList({ ...closed, measureClosed: true }, groupSlot)
    const unseen = measured.findAll('.record-unseen')
    expect(unseen.map(row => row.text())).toEqual(['alpha1', 'alpha3'])
    for (const row of unseen) {
      expect(row.element.parentElement!.getAttribute('aria-hidden')).toBe('true')
      expect(row.element.parentElement!.hasAttribute('inert')).toBe(true)
    }
    // the open group's row is drawn once, as the row it is
    expect(measured.findAll('.record-row:not(.record-unseen)')).toHaveLength(1)

    expect(mountList(closed, groupSlot).findAll('.record-unseen')).toHaveLength(0)
    expect(mountList({ groupBy, isOpen: () => true, measureClosed: true }, groupSlot).findAll('.record-unseen')).toHaveLength(0)
  })

  it('reports the clicked heading by its key, holding no state of its own', async () => {
    const wrapper = mountList({ groupBy, isOpen: () => true }, groupSlot)
    await wrapper.findAll('.record-group')[1]!.trigger('click')
    expect(wrapper.emitted('toggle')?.[0]?.[0]).toBe('beta')
  })

  /**
   * And a heading is a control ONLY where the caller tracks the open state. Without `isOpen` a
   * click emits into nothing, and the heading still wore the pointer, the hover and the press — a
   * control that looks like one and does nothing, which is the defect class this project has paid
   * for most. Found on screen 2026-10-09 in the order step list: *"warum kann man das klicken?"*
   */
  it('draws a plain heading where the caller cannot act on it', async () => {
    const wrapper = mountList({ groupBy }, groupSlot)
    const heading = wrapper.find('.record-group')
    expect(heading.element.tagName).toBe('DIV')
    expect(heading.classes()).toContain('quiet')
    await heading.trigger('click')
    expect(wrapper.emitted('toggle')).toBeUndefined()
  })

  /**
   * The heading is a NATIVE button, and that is the whole reason the panel above no longer carries
   * a `tabindex` with hand-written enter and space handlers: activation belongs to the platform.
   * This assertion is what the deleted panel test was protecting, moved to where the behaviour now
   * lives — and `aria-expanded` is coverage the old `<tr>` never had at all.
   */
  it('makes the heading a control the platform already knows how to operate', () => {
    const heading = mountList({ groupBy, isOpen: () => true }, groupSlot).find('.record-group')
    expect(heading.element.tagName).toBe('BUTTON')
    expect(heading.attributes('aria-expanded')).toBe('true')
  })

  it('tells a screen reader that a closed group is closed', () => {
    const wrapper = mountList({ groupBy, isOpen: () => false }, groupSlot)
    expect(wrapper.find('.record-group').attributes('aria-expanded')).toBe('false')
  })

  /**
   * ONE glyph, drawn by the LIST. Two panels wrote their own and a third had none, and the
   * half-measure then cost its own defect: the list drew a heading's glyph as well, so a position
   * heading carried TWO triangles — measured 2026-10-09, and invisible in a test that read the
   * first of them.
   */
  it('draws exactly one disclosure glyph on a heading that opens something', () => {
    const wrapper = mountList({ groupBy, isOpen: () => true }, groupSlot)
    expect(wrapper.find('.record-group').findAll('.record-marker')).toHaveLength(1)
  })

  it('draws no glyph on a heading that opens nothing', () => {
    const wrapper = mountList({ groupBy }, groupSlot)
    expect(wrapper.find('.record-group').findAll('.record-marker')).toHaveLength(0)
  })

  /**
   * **A group may state nothing at all.** The run list is the case: grouping folds 85 lines into
   * 42, but 28 of those groups hold ONE row, and a heading over one row is a line, a glyph and a
   * click to disclose what is already on screen.
   */
  it('draws no heading for a group the caller does not name', () => {
    const wrapper = mountList(
      { groupBy, isOpen: () => true, showsGroupHead: (key: string) => key === 'alpha' },
      groupSlot,
    )
    const headings = wrapper.findAll('.record-group')
    expect(headings).toHaveLength(1)
    expect(headings[0]!.text()).toContain('alpha')
    // every row is still drawn, the silent group's included
    expect(wrapper.findAll('.record-row')).toHaveLength(3)
  })

  /**
   * And it cannot be closed. Nothing can open it again, so a caller answering false for the
   * heading AND false for the open state would leave rows nobody can reach.
   */
  it('keeps a group with no heading open whatever the caller says about its state', () => {
    const wrapper = mountList(
      { groupBy, isOpen: () => false, showsGroupHead: (key: string) => key === 'alpha' },
      groupSlot,
    )
    // `alpha` has a heading and is closed, so only the rows of the silent group are drawn
    expect(wrapper.findAll('.record-group')).toHaveLength(1)
    expect(wrapper.findAll('.record-row')).toHaveLength(1)
  })

  /**
   * Indenting the ROW would move every column out of the alignment this component exists to
   * produce, so only the first cell moves.
   */
  it('indents a grouped row by its first cell, never by the row', () => {
    const wrapper = mountList({ groupBy }, groupSlot)
    expect(wrapper.find('.record-row').classes()).toContain('grouped')
  })

  /**
   * The step means UNDER A HEADING, not "the list groups". A group that states nothing leaves its
   * rows at the heading level — otherwise every row is indented by one step, which is no ladder at
   * all. Reported on screen 2026-10-10: *"die unterebenen sind nicht eingerückt"*.
   */
  it('indents only the rows that sit under a heading', () => {
    const wrapper = mountList(
      { groupBy, isOpen: () => true, showsGroupHead: (key: string) => key === 'alpha' },
      groupSlot,
    )
    const stepped = wrapper.findAll('.record-row').map(row => row.classes().includes('grouped'))
    // two rows under `alpha`'s heading, one standing alone under a group that states nothing
    expect(stepped).toEqual([true, true, false])
  })

  it('stays flat, with no heading at all, where no grouping was asked for', () => {
    expect(mountList().findAll('.record-group')).toHaveLength(0)
  })
})

/**
 * A group whose heading IS one of its rows — the run list's newest run of a set (operator,
 * 2026-11-13). The row is chosen like any other, and the group's other rows fold behind a button of
 * their own beside it.
 */
describe('RecordList — a row as the heading', () => {
  const groupBy = (row: unknown) => asRow(row).unit
  // the group's LAST row, so the head is not simply its first row under another name
  const headOf = (group: ListGroup<unknown>) => (group.rows.length > 1 ? group.rows[group.rows.length - 1]! : null)
  const slots = {
    group: (scope: unknown) => h('span', groupOf(scope).key),
    fold: (scope: unknown) => `${markerOf(scope)} ${(scope as { count: number }).count} earlier`,
  }

  it('draws the head row where the heading stood, the others folded behind a button', () => {
    const wrapper = mountList({ groupBy, isOpen: () => false, headOf }, slots)
    expect(wrapper.findAll('.record-headed .record-row').map(row => row.text())).toEqual(['alpha3'])
    // a group the caller names no head row for keeps a heading of its own
    expect(wrapper.findAll('.record-group').map(heading => heading.text())).toEqual(['beta'])
    expect(wrapper.findAll('.record-row').map(row => row.text())).toEqual(['alpha3'])
    const fold = wrapper.find('[data-action="fold"]')
    expect(fold.text()).toBe('status-collapsed 1 earlier')
    expect(fold.attributes('aria-expanded')).toBe('false')
  })

  it('reports the head row as a pick and its button as the toggle of its group', async () => {
    const wrapper = mountList({ groupBy, isOpen: () => false, headOf }, slots)
    await wrapper.find('.record-headed .record-row').trigger('click')
    expect(wrapper.emitted('pick')?.[0]?.[0]).toEqual(ROWS[2])
    expect(wrapper.emitted('toggle')).toBeUndefined()
    await wrapper.find('[data-action="fold"]').trigger('click')
    expect(wrapper.emitted('toggle')?.[0]?.[0]).toBe('alpha')
  })

  it('draws the other rows beneath the head once open, and the head once', () => {
    const wrapper = mountList({ groupBy, isOpen: () => true, headOf }, slots)
    const rows = wrapper.findAll('.record-row')
    expect(rows.map(row => row.text())).toEqual(['alpha3', 'alpha1', 'beta-2'])
    // the head stands on its own; the rows beneath it are indented as under any heading
    expect(rows[0]!.classes()).not.toContain('grouped')
    expect(rows[1]!.classes()).toContain('grouped')
    expect(wrapper.find('[data-action="fold"]').attributes('aria-expanded')).toBe('true')
  })

  it('places the button in the column the caller names, and names that column on its track', () => {
    const columns: ListColumn[] = [{ label: 'Unit', width: 'minmax(0, 1fr)', name: 'unit' }, COLUMNS[1]!]
    const wrapper = mountList({ groupBy, isOpen: () => false, headOf, foldColumn: 'unit', columns }, slots)
    expect(wrapper.find('.record-list').attributes('style'))
      .toContain('--list-tracks: [unit-start] minmax(0, 1fr) [unit-end] auto')
    expect(wrapper.find('[data-action="fold"]').attributes('style')).toContain('grid-column: unit')
    // a fold column standing first hands the step under a heading to the second cell
    expect(wrapper.find('.record-list').classes()).toContain('fold-first')
    expect(mountList({ groupBy, headOf }, slots).find('.record-list').classes()).not.toContain('fold-first')
  })

  it('measures the rows beneath a closed head, and never the head a second time', () => {
    const wrapper = mountList({ groupBy, isOpen: () => false, headOf, measureClosed: true }, slots)
    expect(wrapper.findAll('.record-unseen').map(row => row.text())).toEqual(['alpha1', 'beta-2'])
  })
})

describe('RecordList — nested and read-only', () => {
  /** A heading over every two fills labels what the cells already label inline. */
  it('draws no headings where the caller hid them', () => {
    expect(mountList({ hideHead: true }).findAll('.record-head')).toHaveLength(0)
  })

  /**
   * A row that looks like a control and does nothing is the same defect as a control that looks
   * disabled and works — so an inert row is not a button at all, rather than a button that ignores
   * its click.
   */
  it('draws a read-only row as no control at all', () => {
    const wrapper = mountList({ inert: true })
    expect(wrapper.find('.record-row').element.tagName).toBe('DIV')
    expect(wrapper.findAll('button')).toHaveLength(0)
  })
})

describe('RecordList — child records', () => {
  /**
   * A child is a record of ANOTHER kind that a row owns — a trade's fills — not a partition of the
   * same kind. It gets its own box rather than the list's tracks, because its columns are different
   * ones.
   */
  it('draws a row\'s children only where the caller says to draw them now', () => {
    const wrapper = mountList(
      { showsChildren: (row: unknown) => asRow(row).id === 'c' },
      { children: (scope: unknown) => h('span', `fills of ${rowOf(scope).id}`) },
    )
    const children = wrapper.findAll('.record-children')
    expect(children).toHaveLength(1)
    expect(children[0]!.text()).toBe('fills of c')
  })

  it('draws none at all where the caller offers no such notion', () => {
    expect(mountList().findAll('.record-children')).toHaveLength(0)
  })
})

/**
 * The bands over the headings, and the half of them that has to move with the ranks.
 *
 * A band's declared span counts the columns at the WIDEST tier. Under ranks the grid has fewer
 * tracks than that, so a fixed span reaches past the end of it — measured 2026-09-30 on the
 * booking periods at a 28rem panel: four bands demanded fourteen tracks of a four-track grid, the
 * browser grew implicit columns to fit them, and every band stood over the wrong columns.
 *
 * jsdom evaluates no container queries, so what is assertable here is the DECLARATION — that each
 * band carries a span for every tier. Whether the browser then acts on it is `e2e/list_ranks`.
 */
describe('RecordList — the bands over the headings', () => {
  const RANKED: ListColumn[] = [
    { label: 'Unit', width: 'auto', rank: 1 },
    { label: 'No', width: 'auto', rank: 3 },
    { label: 'Opened', width: 'auto', rank: 1 },
    { label: 'Closed', width: 'auto', rank: 2 },
  ]

  /** Two bands over four ranked columns: identity (Unit, No) and period (Opened, Closed). */
  const BANDS: ListBand[] = [{ label: 'Identity', span: 2 }, { label: 'Period', span: 2 }]

  function bandStyles(props: ListProps) {
    return mount(RecordList, {
      props: { rows: ROWS, columns: COLUMNS, rowKey: (row: unknown) => asRow(row).id, ...props },
      slots: { default: (scope: unknown) => [h('span', rowOf(scope).unit)] },
    }).findAll('.record-bands > span').map(node => node.attributes('style') ?? '')
  }

  it('draws one band per declaration, above the headings', () => {
    const wrapper = mountList({ bands: BANDS, columns: RANKED })
    expect(wrapper.findAll('.record-bands > span')).toHaveLength(2)
    expect(wrapper.find('.record-bands').text()).toContain('Identity')
  })

  /**
   * Every tier, on the band itself. The container query picks one for all the bands at once, which
   * is what makes it expressible at all: the stem does not know how many bands a caller declares.
   */
  it('gives each band the span it keeps at every tier', () => {
    const styles = bandStyles({ bands: BANDS, columns: RANKED })
    // Identity: Unit survives everything, No goes at tier 2 — so 1, 1, 2, 2
    expect(styles[0]).toContain('--s1: 1')
    expect(styles[0]).toContain('--s2: 1')
    expect(styles[0]).toContain('--s3: 2')
    expect(styles[0]).toContain('--s4: 2')
    // Period: Opened survives everything, Closed goes at tier 1 — so 1, 2, 2, 2
    expect(styles[1]).toContain('--s1: 1')
    expect(styles[1]).toContain('--s2: 2')
  })

  /** An unranked list has one tier, and the declared span is it at every width. */
  it('keeps the declared span where no column is ranked', () => {
    const styles = bandStyles({ bands: [{ label: 'Both', span: 2 }] })
    for (const tier of [1, 2, 3, 4]) expect(styles[0]).toContain(`--s${tier}: 2`)
  })

  /**
   * A band off by one sits over the wrong column and nothing on screen says so, which is how the
   * table this replaced ended up nine columns wide in an eight-column layout. Drawing none is the
   * loud failure.
   */
  it('draws no bands at all where the spans do not cover the columns', () => {
    const wrapper = mountList({ bands: [{ label: 'Short', span: 1 }], columns: RANKED })
    expect(wrapper.findAll('.record-bands')).toHaveLength(0)
  })

  /**
   * A band that keeps NO column at a tier is given up at that tier, with its columns: `span 0` is not
   * a span, and a band left standing would sit over somebody else's column. Until 2026-11-26 one
   * such band withdrew every band of the list; the others stand now, and so does it where it keeps one.
   */
  it('gives a band up at the tiers where it keeps no column, and only there', () => {
    const styles = bandStyles({
      bands: [{ label: 'Goes when narrow', span: 2 }, { label: 'Stays', span: 2 }],
      columns: [
        { label: 'a', width: 'auto', rank: 4 },
        { label: 'b', width: 'auto', rank: 3 },
        { label: 'c', width: 'auto', rank: 1 },
        { label: 'd', width: 'auto', rank: 1 },
      ],
    })
    expect(styles).toHaveLength(2)
    expect(styles[0]).toContain('--d1: none')
    expect(styles[0]).toContain('--d2: none')
    expect(styles[0]).toContain('--d3: block')
    expect(styles[0]).toContain('--d4: block')
    for (const tier of [1, 2, 3, 4]) expect(styles[1]).toContain(`--d${tier}: block`)
  })
})
