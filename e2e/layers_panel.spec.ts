import { test, expect } from './cdp_fixture'
import { mockApi, FIXTURE_RUN } from './api_mock'
import { openTopics, openWith } from './arrangement_seed'
import { paneRows } from './pane_rows'

/**
 * The Layers panel, in a real browser: opened from the run chart's quick bar BESIDE the chart it
 * arranges, the chart still on show; its lever changing what the chart's own host is handed; and
 * what it set still in force after a reload.
 */

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('the Layers panel opens beside the chart from its quick bar, and a layer it hides stays hidden after a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN, units: ['EURGBP_refusals_01'] })
  const chartPanel = page.locator('[data-panel-kind="run-chart"]')
  const chart = chartPanel.locator('.candle-chart')
  await expect.poll(async () => await chart.getAttribute('data-drawings')).toMatch(/trades:[1-9]/)

  await page.locator('[data-quick-bar="run-chart"] [data-action="layers"]').click()
  const layers = page.locator('[data-panel-kind="layers"]')
  await expect(layers.locator('[data-layer="trades"]')).toBeVisible()

  // beside, not over: the chart it arranges stays on show, the panel to its right
  await expect(chart).toBeVisible()
  const chartBox = (await chartPanel.boundingBox())!
  const layersBox = (await layers.boundingBox())!
  expect(layersBox.x).toBeGreaterThanOrEqual(chartBox.x + chartBox.width - 2)

  // and inside its own group, once the layout has settled: narrowed under its quick bar, the group
  // scrolled to bring the focused ≡ Layers button into view, and the chart stood 171 px left of it,
  // over the report (2026-10-28). Read after ten frames, so a shift that comes late is not missed.
  await page.evaluate(() => new Promise<void>(done => {
    let frames = 0
    const tick = (): void => { if (++frames > 10) done(); else requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  }))
  const group = page.locator('.dv-groupview', { has: page.locator('.panel-tab[data-kind="run-chart"]') })
  const settled = (await chartPanel.boundingBox())!
  expect(Math.abs(settled.x - (await group.boundingBox())!.x)).toBeLessThanOrEqual(1)
  expect(await group.evaluate(element => element.scrollLeft)).toBe(0)

  // in that short header the unit gives way with …, and the timeframe stays whole: both were cut
  // mid-letter, `EURU` and `M1(` (operator, 2026-10-29)
  const selects = page.locator('[data-quick-bar="run-chart"] select')
  await expect(selects.first()).toHaveCSS('text-overflow', 'ellipsis')
  await expect(selects.nth(1)).toHaveCSS('flex-shrink', '0')

  // the trades switched off: the chart draws none of them — and rescales nothing, so the price axis
  // reads the same (operator, on screen 2026-10-27: without the marks the candles stretched)
  // the price axis is the one of the pane of the candles: the volume's own pane has an axis of its own
  const box = (await paneRows(chart).first().boundingBox())!
  const axis = { x: box.x + box.width - 50, y: box.y, width: 50, height: box.height }
  const painted = (): Promise<void> => page.evaluate(() => new Promise<void>(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await painted()
  const before = await page.screenshot({ clip: axis })
  await layers.locator('[data-layer="trades"] [data-action="show"]').click()
  await expect.poll(async () => await chart.getAttribute('data-drawings')).not.toMatch(/trades:/)
  await painted()
  expect((await page.screenshot({ clip: axis })).equals(before)).toBe(true)
  // the volume switched off gives its pane up: the candles take the whole height (operator, on
  // screen 2026-11-12) — in the pane of the candles it moves none, which chart_panes.spec holds
  await layers.locator('[data-layer="volume"] [data-action="show"]').click()
  await expect(layers.locator('[data-layer="volume"]')).toHaveAttribute('data-shown', 'false')
  await expect(chart).toHaveAttribute('data-panes', '1')

  await page.reload()
  await expect(page.locator('[data-panel-kind="layers"] [data-layer="trades"]')).toHaveAttribute('data-shown', 'false')
  await expect(page.locator('[data-panel-kind="layers"] [data-layer="volume"]')).toHaveAttribute('data-shown', 'false')
  await expect.poll(async () => await page.locator('[data-panel-kind="run-chart"] .candle-chart').getAttribute('data-drawings'))
    .toMatch(/levels:\d+ entry-exit:\d+$/)
})

/** Grouped by pane, the way TradingView's object tree is; a folded group stays folded after a reload. */
test('the layers stand in a group for each pane, folded and kept so across a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN, units: ['EURGBP_refusals_01'] })
  await page.locator('[data-quick-bar="run-chart"] [data-action="layers"]').click()
  const layers = page.locator('[data-panel-kind="layers"]')
  // the topics of the candles' pane: trading open, the others folded until a reader opens them
  await expect(layers.locator('[data-topic="trading"] [data-layer="trades"]')).toBeVisible()
  await expect(layers.locator('[data-layer="candles"]')).toHaveCount(0)
  await openTopics(page)
  await expect(layers.locator('[data-pane-group="price"] [data-layer="candles"]')).toBeVisible()
  await expect(layers.locator('[data-pane-group="volume"] [data-layer="volume"]')).toBeVisible()
  await layers.locator('[data-pane-group="price"] [data-action="fold-pane"]').click()
  await expect(layers.locator('[data-layer="trades"]')).toHaveCount(0)
  await page.reload()
  const again = page.locator('[data-panel-kind="layers"]')
  await expect(again.locator('[data-pane-group="price"] [data-action="fold-pane"]')).toHaveAttribute('aria-expanded', 'false')
  await expect(again.locator('[data-layer="volume"]')).toBeVisible()
})

/** Dragged by its grip (operator, 2026-10-28), and never behind the candles, the volume and the underwater curve. */
test('a layer is dragged in front of another by its grip, and never past the fixed ones', async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN, units: ['EURGBP_refusals_01'] })
  await page.locator('[data-quick-bar="run-chart"] [data-action="layers"]').click()
  const layers = page.locator('[data-panel-kind="layers"]')
  const order = (): Promise<string> => layers.locator('[data-layer]')
    .evaluateAll(rows => rows.map(row => row.getAttribute('data-layer')).join(','))
  await openTopics(page)
  // the front three and the three fixed at the back — what a drag moves, whatever stands between them;
  // the underwater curve is listed in its pane's group, after the volume's (viewer#65)
  await expect.poll(order).toMatch(/^trades,entry-exit,levels,.*,candles,volume,underwater$/)

  await layers.locator('[data-layer="levels"] .layer-grip')
    .dragTo(layers.locator('[data-layer="trades"] .layer-row'), { targetPosition: { x: 20, y: 2 } })
  await expect.poll(order).toMatch(/^levels,trades,entry-exit,.*,candles,volume,underwater$/)
  const dragged = await order()

  await layers.locator('[data-layer="trades"] .layer-grip')
    .dragTo(layers.locator('[data-layer="volume"] .layer-row'), { targetPosition: { x: 20, y: 20 } })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  expect(await order()).toBe(dragged)
})

/**
 * The trades' signs switched off keep their room: emptied, the text gave it up and the price axis
 * moved at the switch (operator, on screen 2026-10-28). Read pixel for pixel, as the lever's is.
 */
test('switching the signs off moves nothing on the price axis', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN, units: ['EURGBP_refusals_01'] })
  const chart = page.locator('[data-panel-kind="run-chart"] .candle-chart')
  await expect.poll(async () => await chart.getAttribute('data-drawings')).toMatch(/trades:[1-9]/)
  await page.locator('[data-quick-bar="run-chart"] [data-action="layers"]').click()
  const layers = page.locator('[data-panel-kind="layers"]')
  await layers.locator('[data-layer="trades"] [data-action="open"]').click()

  // the price axis is the one of the pane of the candles: the volume's own pane has an axis of its own
  const box = (await paneRows(chart).first().boundingBox())!
  const axis = { x: box.x + box.width - 50, y: box.y, width: 50, height: box.height }
  const painted = (): Promise<void> => page.evaluate(() => new Promise<void>(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await painted()
  const before = await page.screenshot({ clip: axis })
  await layers.locator('[data-layer="trades"] [data-action="option"]').click()
  await painted()
  expect((await page.screenshot({ clip: axis })).equals(before)).toBe(true)
})
