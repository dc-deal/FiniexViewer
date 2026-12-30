import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import type { Page } from '@playwright/test'

/** The stored state of one facet bar — any part left out falls back to the bar's own default. */
interface SeedBar {
  selection?: Record<string, string[]>
  search?: string
  sort?: string
  scope?: string | null
}

/** What a spec may preset: the part of the stored arrangement a reader's last visit leaves. */
export interface Seed {
  run?: string
  units?: string[]
  position?: { scenario: string, position: string }
  deployment?: string
  bars?: Record<string, SeedBar>
}

/**
 * The marker a tab carries once it has been seeded. `cdp_fixture` reads it too, so clearing a
 * shared context and seeding a page come out the same in either order — Playwright leaves the
 * order of context and page init scripts undefined.
 */
export const SEEDED = 'e2e-seeded'

/**
 * The run list showing the fixtures, which it hides by default. The run every capture was taken
 * from is itself a fixture, so a spec that clicks it asks for them — the way a reader would, by
 * picking the value.
 */
export const FIXTURES_SHOWN: Seed = { bars: { runs: { selection: { purpose: ['fixture'] } } } }

/**
 * Opens `path` on a stored arrangement — what a reader finds who comes back to the app. The
 * selection is not in the URL, so a spec that needs a run open stores it, as the app would have.
 *
 * Written ONCE per tab: an init script runs on every navigation, and seeding again on a reload
 * would overwrite what the page stored meanwhile — the very thing a reload test asserts on. The
 * marker lives in `sessionStorage`, which a reload of the same tab keeps.
 */
export async function openWith(page: Page, path: string, seed: Seed = {}): Promise<void> {
  const arrangement = {
    version: 1,
    links: {
      A: {
        run: { id: seed.run ?? null, units: seed.units ?? [], position: seed.position ?? null },
        deployment: { id: seed.deployment ?? null },
        market: { broker: null, symbol: null },
      },
    },
    bars: seed.bars ?? {},
    chart: { timeframe: null },
  }
  await page.addInitScript(([stored, marker]) => {
    if (sessionStorage.getItem(marker!)) return
    localStorage.setItem('arrangement.v1', stored!)
    sessionStorage.setItem(marker!, '1')
  }, [JSON.stringify(arrangement), SEEDED])
  await page.goto(path)
}

/** The README's arrangement, stored with the size it was arranged at — the operator's own. */
export const README_ARRANGEMENT = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'readme_arrangement.json'), 'utf-8'))

/** A node of the dock's stored grid: a size along its parent, and its children or its panels. */
export interface GridNode { size?: number, data: GridNode[] | object }

/** The grid with every size multiplied by `factor` — the dock gives a gain to its last panels alone. */
export function scaled(node: GridNode, factor: number): GridNode {
  const data = Array.isArray(node.data) ? node.data.map(child => scaled(child, factor)) : node.data
  return node.size === undefined ? { ...node, data } : { ...node, data, size: node.size * factor }
}

/** The grid with its columns at `widths`, in the arrangement's own units. */
export function withColumns(root: GridNode, widths: number[]): GridNode {
  return { ...root, data: (root.data as GridNode[]).map((column, i) => ({ ...column, size: widths[i] })) }
}

/** The main link as the app stored it — what a reload would find. */
export async function storedLink(page: Page): Promise<{
  run: { id: string | null, units: string[], position: { scenario: string, position: string } | null }
  deployment: { id: string | null }
} | null> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('arrangement.v1') ?? '{}').links?.A ?? null)
}

/** One bar's stored state, or undefined while nobody has touched it. */
export async function storedBar(page: Page, bar: string): Promise<SeedBar | undefined> {
  return page.evaluate(id => JSON.parse(localStorage.getItem('arrangement.v1') ?? '{}').bars?.[id], bar)
}

/** Brings a docked panel to the front the way a reader does: by its tab. */
export async function showPanel(page: Page, title: string): Promise<void> {
  await page.locator('.dv-tab', { hasText: title }).click()
}

/** Opens every topic of the candles' pane in the Layers panel: two of them stand folded from the start. */
export async function openTopics(page: Page): Promise<void> {
  const folded = page.locator('[data-panel-kind="layers"] [data-action="fold-topic"][aria-expanded="false"]')
  await page.locator('[data-panel-kind="layers"] [data-action="fold-topic"]').first().waitFor()
  while (await folded.count()) await folded.first().click()
}

/**
 * Opens the Panels menu's submenu of the run report — the panel its column stands in, its sections
 * each with where they are — the way a reader does: the menu, then the entry.
 */
export async function openSectionMenu(page: Page): Promise<void> {
  await page.locator('.menu-bar-trigger', { hasText: 'Panels' }).click()
  await page.locator('.menu-sub-trigger[data-area="runs"]').click()
  await page.locator('.menu-toggle[data-section]').first().waitFor()
}
