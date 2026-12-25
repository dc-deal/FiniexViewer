import { test, expect } from './cdp_fixture'
import type { Page } from '@playwright/test'
import { mockApi, FIXTURE_RUN } from './api_mock'
import { openWith } from './arrangement_seed'
import { COUNT, name, serveManyScenarios } from './many_scenarios'

/**
 * A run of many scenarios read a window of time at a time (viewer#64). What only a browser shows: the
 * scenario list, the booking periods, the trade history and the menu bar moving together, the frame on
 * the timeline following the bar, and a reload keeping the window.
 */

async function openRun(page: Page, units: string[] = []): Promise<void> {
  await mockApi(page)
  await serveManyScenarios(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  await openWith(page, '/', { run: FIXTURE_RUN, units })
  for (const section of ['Scenarios', 'Booking periods']) {
    const trigger = page.locator('.panel-trigger', { hasText: section })
    await trigger.waitFor()
    if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
  }
}

const bar = (page: Page) => page.locator('.run-window')
const rosterNames = (page: Page) => page.locator('[data-panel="scenario-roster"] .record-row:not(.record-unseen) .roster-name')
const statement = (page: Page) => page.locator('[data-narrowing="window"]')
const detailScale = (page: Page) => page.locator('[data-panel="booking-periods"] [data-detail] .axis-spacer')

test('opens on its first month, and the lists and the menu bar hold that month', async ({ page }) => {
  await openRun(page)
  await expect(bar(page).locator('.run-window-name')).toHaveText('Jan 2026')
  await expect(bar(page).locator('.run-window-count')).toHaveText('27 of 96 in the window')
  await expect(rosterNames(page)).toHaveCount(27)
  await expect(statement(page)).toContainText('Window Jan 2026 · 27 of 96')
  // the frame on the timeline is the same window, and the table beneath holds its periods
  await expect(detailScale(page)).toHaveText('Jan 2026')
  await expect(page.locator('[data-panel="booking-periods"] .period-table')).toContainText('27 booking periods')
})

test('steps on, and the list and the frame on the timeline move with it', async ({ page }) => {
  await openRun(page)
  await expect(rosterNames(page)).toHaveCount(27)
  await bar(page).locator('[data-action="window-forward"]').click()
  await expect(bar(page).locator('.run-window-name')).toHaveText('Feb 2026')
  await expect(rosterNames(page)).toHaveCount(28)
  await expect(rosterNames(page).first()).toHaveText(name(27))
  await expect(detailScale(page)).toHaveText('Feb 2026')
  await expect(statement(page)).toContainText('Window Feb 2026 · 28 of 96')
})

/** A scenario in focus and no window, as a link names them: the run opens on the month that holds it, not on its first. */
test('opens on the month that holds a scenario in focus named before any window', async ({ page }) => {
  await openRun(page, [name(27)])
  await expect(bar(page).locator('.run-window-name')).toHaveText('Feb 2026')
  await expect(rosterNames(page)).toHaveCount(28)
  await expect(rosterNames(page).first()).toHaveText(name(27))
  await expect(detailScale(page)).toHaveText('Feb 2026')
})

/** viewer#67: ninety-six days one after another are one row of the overview, a lane each only beneath it. */
test('packs the overview into one row, and draws a lane per scenario only beneath it', async ({ page }) => {
  await openRun(page)
  const timeline = page.locator('[data-panel="booking-periods"] .booking-timeline')
  const overview = timeline.locator('.timeline:not([data-detail])')
  await expect(overview.locator('.lane-label')).toHaveText([`${COUNT} scenarios`])
  await expect(timeline.locator('[data-detail] .lane-label')).toHaveCount(27)
  // one row: the overview no taller than a few of the detail's lanes, where it was ninety-six of them
  const height = (await overview.boundingBox())!.height
  expect(height).toBeLessThan(150)
})

/** A focus outside the new window is let go (decision 2 of viewer#64): nobody could see or undo it there. */
test('lets go of a scenario in focus that the new window leaves out', async ({ page }) => {
  await openRun(page)
  await rosterNames(page).nth(3).click()
  await expect(page.locator('.narrowed-head')).toContainText(`Only ${name(3)}`)
  await bar(page).locator('[data-action="window-forward"]').click()
  await expect(statement(page)).toContainText('Window Feb 2026')
  await expect(page.locator('.narrowed-head')).not.toContainText('Only')
})

test('keeps the window across a reload, and shows the whole run once asked', async ({ page }) => {
  await openRun(page)
  await bar(page).locator('[data-action="window-forward"]').click()
  await expect(bar(page).locator('.run-window-name')).toHaveText('Feb 2026')
  await page.reload()
  await expect(bar(page).locator('.run-window-name')).toHaveText('Feb 2026')

  await bar(page).locator('[data-action="window-whole"]').click()
  await expect(bar(page)).toHaveAttribute('data-window', 'whole')
  await expect(bar(page).locator('.run-window-count')).toHaveText('the whole run · 96')
  await expect(rosterNames(page)).toHaveCount(COUNT)
  await expect(statement(page)).toHaveCount(0)
})
