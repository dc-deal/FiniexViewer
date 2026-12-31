import { test, expect } from './cdp_fixture'
import type { Locator, Page } from '@playwright/test'
import { fixture, FIXTURE_RUN, mockApi } from './api_mock'
import { openWith } from './arrangement_seed'

/**
 * The documentation panel in a real browser (viewer#26): a passage opened at its heading and a way
 * back to the same place are scroll positions, and a table kept inside the panel is geometry —
 * jsdom has neither.
 */

const ANSWER = fixture('docs_search.json') as { hits: { document: string, heading: string }[] }

test.beforeEach(async ({ page }) => {
  await mockApi(page)
  await page.setViewportSize({ width: 1600, height: 900 })
})

async function openPanel(page: Page): Promise<Locator> {
  await page.goto('/')
  await page.locator('.menu-bar-trigger', { hasText: 'Panels' }).click()
  await page.locator('.menu-item[data-kind="documentation"]').click()
  await page.keyboard.press('Escape')
  const panel = page.locator('.documentation-view')
  await expect(panel.locator('.doc-row').first()).toBeVisible()
  return panel
}

/** How far a heading stands below the top of the area it scrolls in. */
function below(panel: Locator, selector: string): Promise<number> {
  return panel.evaluate((node, wanted) => {
    const area = node.querySelector('.doc-area')!.getBoundingClientRect()
    return node.querySelector(wanted)!.getBoundingClientRect().top - area.top
  }, selector)
}

test('a passage opens at its heading, and Back returns to the answer', async ({ page }) => {
  const panel = await openPanel(page)
  await panel.locator('.doc-search').fill('expectancy')
  await expect(panel.locator('.doc-title').first()).toHaveText(ANSWER.hits[0]!.heading)
  await panel.locator('.doc-row').first().click()
  await expect(panel.locator('.doc-landed')).toHaveText(ANSWER.hits[0]!.heading)
  // at the top, with room for the whole mark around it
  const top = await below(panel, '.doc-landed')
  expect(top).toBeGreaterThan(2)
  expect(top).toBeLessThan(40)
  await panel.locator('[data-action="back"]').click()
  await expect(panel.locator('.doc-title').first()).toHaveText(ANSWER.hits[0]!.heading)
})

test('a link leads to another document, and Back to the place it was read at', async ({ page }) => {
  const panel = await openPanel(page)
  await panel.locator('[data-document="run-summary"]').click()
  const link = panel.locator('.doc-link[data-doc="nulls"]').last()
  await link.scrollIntoViewIfNeeded()
  const top = await panel.locator('.doc-area').evaluate(node => node.scrollTop)
  expect(top).toBeGreaterThan(0)
  await link.click()
  await expect(panel.locator('.doc-heading')).not.toHaveText('Run summary')
  await expect.poll(() => panel.locator('.doc-area').evaluate(node => node.scrollTop)).toBe(0)
  await panel.locator('[data-action="back"]').click()
  await expect(panel.locator('.doc-heading')).toHaveText('Run summary')
  await expect.poll(() => panel.locator('.doc-area').evaluate(node => node.scrollTop)).toBe(top)
})

test('the document on show is still open after a reload', async ({ page }) => {
  const panel = await openPanel(page)
  await panel.locator('[data-document="nulls"]').click()
  await expect(panel.locator('.doc-body h2').first()).toBeVisible()
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('arrangement.v1') ?? '{}').panelViews?.documentation?.document)).toBe('nulls')
  await page.reload()
  await expect(page.locator('.documentation-view .doc-body h2').first()).toBeVisible()
})

/** A table wider than the panel scrolls in its own box; the panel never moves sideways. */
test('a narrow window scrolls a table and never the panel', async ({ page }) => {
  const panel = await openPanel(page)
  await panel.locator('[data-document="deployments"]').click()
  await expect(panel.locator('.doc-table').first()).toBeAttached()
  await page.setViewportSize({ width: 420, height: 800 })
  await expect.poll(() => panel.locator('.doc-area').evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0)
  const wide = await panel.locator('.doc-table').evaluateAll(tables => tables.some(node => node.scrollWidth > node.clientWidth))
  expect(wide).toBe(true)
})

/** The pointer has to cross from the figure into the card, which only a real one can show. */
test('a figure says what it means, and More opens the document at its heading', async ({ page }) => {
  await openWith(page, '/', { run: FIXTURE_RUN })
  const figure = page.locator('[data-panel="executive"] .figure', { hasText: 'Max account drawdown' }).first()
  // on the value: a reader unsure about a number points at the number
  await figure.locator('dd').hover()
  const card = page.locator('[data-word-card="account_max_drawdown"]')
  await expect(card).toBeVisible()
  const { fields } = fixture('fields.json') as { fields: { field_key: string, heading: string }[] }
  await card.locator('[data-action="word-more"]').hover()
  await card.locator('[data-action="word-more"]').click()
  const panel = page.locator('.documentation-view')
  await expect(panel.locator('.doc-landed')).toHaveText(fields.find(row => row.field_key === 'account_max_drawdown')!.heading)
  await expect(card).toHaveCount(0)
})
