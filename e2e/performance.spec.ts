import { readFileSync } from 'node:fs'
import { test, expect } from './cdp_fixture'
import type { Page } from '@playwright/test'
import { fixture, mockApi, revealFixtureRun, FIXTURE_DEPLOYMENT, FIXTURE_RUN, LIVE_RUN, SERIES_RUN, STATE_FRAME_RUNS } from './api_mock'
import { openWith, showPanel, FIXTURES_SHOWN } from './arrangement_seed'
import { COUNT as MANY, serveManyScenarios } from './many_scenarios'

/**
 * How long the views take to become USABLE.
 *
 * The API is mocked, deliberately: this measures OUR rendering and nothing else. A slow answer
 * from the backend is a different finding with a different owner, and mixing the two produces a
 * number nobody can act on: whose slowness it is has to be named before it is reported.
 *
 * What is measured is not a paint but the moment a reader can DO the next thing: the first run row
 * present, the panels present, the narrowing applied. That is the only definition that degrades
 * honestly — a page that paints fast and is inert for two seconds is a slow page.
 *
 * The budgets are deliberately loose. They are a REGRESSION alarm, not a target: they exist to
 * catch the day something doubles, and a tight budget on a developer machine under load is a
 * flaky test, which is worse than none.
 */

type Timed = { label: string, ms: number }
const timings: Timed[] = []

async function timed(label: string, work: () => Promise<unknown>): Promise<number> {
  const started = Date.now()
  await work()
  const ms = Date.now() - started
  timings.push({ label, ms })
  return ms
}

test.afterAll(() => {
  // one table, read by a person or by an assistant — cheaper than any screenshot. It names WHICH
  // server it measured, because the same numbers mean different things: the dev server transforms
  // every module on demand and the preview build does not, so a figure quoted without that is a
  // claim about the product the run cannot support.
  const against = process.env['VIEWER_URL'] ?? 'http://localhost:5173 (dev server)'
  const rows = timings.map(t => `  ${t.label.padEnd(38)} ${String(t.ms).padStart(6)} ms`)
  console.log(['', `PERFORMANCE — against ${against}`, ...rows, ''].join('\n'))
})

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

/**
 * Cold and warm, separately — because the first navigation against the DEV SERVER is not a
 * measurement of this app. Vite serves every module unbundled and transforms on demand, so a cold
 * load pays for hundreds of requests that production never makes. Reporting the two as one number
 * would blame the app for the developer's tooling — and before calling something slow, the first
 * thing to say is whose slowness it is.
 *
 * The production build is measurable too, and the difference is not small — measured 2026-09-30,
 * the warm run list is 209 ms against the preview bundle and 620 ms against the dev server:
 *
 *   docker exec finiex-viewer sh -lc 'cd /app && npm run build'
 *   docker exec finiex-viewer sh -lc 'cd /app && npm run preview'        (background)
 *   docker exec -e VIEWER_URL=http://localhost:4173 finiex-viewer sh -lc 'cd /app && npm run test:perf'
 */
test('the run list is usable quickly', async ({ page }) => {
  const cold = await timed('run list — cold (first transform / first fetch)', async () => {
    await page.goto('/')
    await page.locator('.run-list .record-row:not(.record-unseen)').first().waitFor({ state: 'visible' })
  })

  // The cold figure also carries the test browser's own stall before it asks for the page at all
  // (measured 2026-10-13: 877 ms between fetchStart and requestStart, before any code of ours
  // exists). Read on the page's own clock, from the document's arrival to the first row, it is the
  // app alone.
  const appOnly = await page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    return Math.round(performance.now() - navigation.responseStart)
  })
  timings.push({ label: 'run list — cold, app only (page clock)', ms: appOnly })

  const warm = await timed('run list — warm (the app itself)', async () => {
    await page.goto('/?reload=1')
    await page.locator('.run-list .record-row:not(.record-unseen)').first().waitFor({ state: 'visible' })
  })

  // the alarm is on the WARM number; the cold one is recorded so the gap stays visible
  expect(warm).toBeLessThan(1500)
  expect(cold).toBeLessThan(6000)
})

test('a run opens its panels quickly', async ({ page }) => {
  // The run every capture was taken from is a FIXTURE, which the list hides by default, and it sits
  // folded inside its family — so the list is opened on the fixtures and the family unfolded BEFORE
  // the clock starts, the way `run_selection.spec.ts` reaches it. Without both, the click found no
  // row: this spec runs only on a perf pass, so it went unnoticed from the day the default filter
  // and the folding arrived until 2026-10-12.
  // the report beside the list, as the first arrangement stands it on a screen this wide
  // (2026-10-20): the pick alone is timed. Until then the pick also brought the report forward and
  // drew it the first time; at 1280 px it now stays behind the list, and a second click would time
  // the test's own round trip
  await page.setViewportSize({ width: 1400, height: 900 })
  await openWith(page, '/', FIXTURES_SHOWN)
  await page.locator('.run-list .record-row:not(.record-unseen)').first().waitFor({ state: 'visible' })
  await revealFixtureRun(page)

  const ms = await timed('run chosen to panels drawn', async () => {
    // by the id cell's TITLE, not by the row's text: the cell shows only the timestamp part, so
    // the full id appears nowhere in what the row renders
    await page.locator('.run-list .record-row:not(.record-unseen)')
      .filter({ has: page.locator(`.run-id[title="${FIXTURE_RUN}"]`) })
      .click()
    await page.locator('.panel-trigger').first().waitFor({ state: 'visible' })
    // a panel keeps its place while its section loads, so a drawn frame is not yet a usable
    // panel: the figure ends when the last loading line is gone
    await expect(page.locator('.panel-loading')).toHaveCount(0)
  })
  expect(ms).toBeLessThan(3000)
})

/**
 * The narrowing touches five panels at once and is the most expensive interaction the run view
 * has. It is also pure client work — no request leaves the page — so a slow one is entirely ours.
 */
test('narrowing to a scenario is immediate', async ({ page }) => {
  await openWith(page, '/', { run: FIXTURE_RUN })
  await page.locator('.panel-trigger', { hasText: 'Scenarios' }).click()
  await page.locator('.scenario-roster .record-row').first().waitFor({ state: 'visible' })

  const ms = await timed('narrowing applied across panels', async () => {
    await page.locator('.scenario-roster .record-row').first().click()
    await page.locator('.narrowed-head').waitFor({ state: 'visible' })
  })
  expect(ms).toBeLessThan(1500)
})

/**
 * The window resized (2026-11-10): every column stretches with it since the dock lays out in
 * proportion, so a step lays out every panel on show, the run chart's canvas among them. Ten steps
 * between two widths, each until the second frame after it has painted: the mean.
 */
test('a window resized lays the dock out quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN })
  await page.locator('[data-panel-kind="run-chart"] .candle-chart').waitFor({ state: 'visible' })
  const steps = 10
  const started = Date.now()
  for (let step = 0; step < steps; step++) {
    await page.setViewportSize({ width: step % 2 ? 1800 : 1200, height: 900 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
  const perStep = Math.round((Date.now() - started) / steps)
  timings.push({ label: 'window resized — the dock laid out (mean)', ms: perStep })
  expect(perStep).toBeLessThan(500)
})

/**
 * A named layout laid out (viewer#37). The panels both layouts hold are moved rather than rebuilt,
 * so the switch is measured inside the page, from the click to the second frame after it: a round
 * trip of the test runner would be most of the number. Measured 2026-11-03 from the first
 * arrangement to Backtests, five panels to fifteen: 54–117 ms.
 */
test('a layout is laid out at once', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await openWith(page, '/', { ...FIXTURES_SHOWN, run: FIXTURE_RUN })
  await page.locator('[data-panel-kind="run"] [data-panel]').first().waitFor()
  await page.locator('.layouts-trigger').click()
  await page.locator('.layouts-menu [data-layout="backtests"]').waitFor()
  const ms = await page.evaluate(async () => {
    const started = performance.now()
    document.querySelector<HTMLElement>('.layouts-menu [data-layout="backtests"]')!.click()
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return performance.now() - started
  })
  timings.push({ label: 'a layout laid out', ms: Math.round(ms) })
  await expect(page.locator('[data-panel-kind="report-executive"]')).toBeVisible()
  expect(ms).toBeLessThan(300)
})

/**
 * The trade list is the one place a real run can produce thousands of rows, and it is already a
 * known finding (101: `HoverCard` mounts a tooltip provider PER ROW, ~4.8 s for 500 rows in
 * jsdom). Whether that reproduces in a real browser is the open half of that finding — this
 * measures it rather than arguing about it.
 */
test('the trade list draws within its row cap', async ({ page }) => {
  await openWith(page, '/', { run: FIXTURE_RUN })
  await page.locator('.panel-trigger', { hasText: 'Trade history' }).click()

  const ms = await timed('trade history drawn', async () => {
    await page.locator('.trade-history').waitFor({ state: 'visible' })
  })
  expect(ms).toBeLessThan(3000)
})

/**
 * The trade list at the size a long session reaches (viewer#36): 5,000 trades built from the captured
 * ones — each row repeated in place, so every unit's trades stay together, each under a key of its own
 * — drawn at the row cap of 500 and at the cap's ceiling, all 5,000. Whether the list needs virtual
 * rows is decided by these two figures: from the panel opened until the last row the cap allows stands.
 */
for (const cap of [500, 5000]) {
  test(`5,000 trades are drawn at a row cap of ${cap}`, async ({ page }) => {
    const history = fixture('trade_history.json') as { trades: Record<string, unknown>[] }
    const each = Math.ceil(5000 / history.trades.length)
    const trades = history.trades
      .flatMap((row, at) => Array.from({ length: each }, (_, copy) => ({
        ...row, position_id: `pos_${at}_${copy}`, exit_tick_index: at * each + copy,
      })))
      .slice(0, 5000)
    await page.route(`**/api/v1/reports/runs/${FIXTURE_RUN}/trade-history`, route =>
      route.fulfill({ json: { ...history, trades, count: trades.length } }))
    await page.addInitScript(rows => localStorage.setItem('settings.v1', JSON.stringify({ version: 1, tradeRowCap: rows })), cap)
    await page.setViewportSize({ width: 1600, height: 900 })
    await openWith(page, '/', { run: FIXTURE_RUN })
    const trigger = page.locator('.panel-trigger', { hasText: 'Trade history' })
    await trigger.waitFor()

    const ms = await timed(`trade history — 5,000 at cap ${cap}`, async () => {
      await trigger.click()
      await page.waitForFunction(
        rows => document.querySelectorAll('.trade-list .record-row').length >= rows,
        cap,
        { polling: 'raf', timeout: 60_000 },
      )
    })
    expect(ms).toBeLessThan(cap > 500 ? 30_000 : 3000)
  })
}

/**
 * A year of daily booking periods (viewer#48): 365 built from the captured first one, a day each — the
 * overview frames a stretch and the detail beneath draws it apart. From the section opened until the
 * detail's first period stands.
 */
test('a year of booking periods is framed and drawn apart quickly', async ({ page }) => {
  const captured = fixture('run_booking_periods.json') as { periods: { opened_at: string, period_no: number }[] }
  const first = captured.periods[0]!
  const day = (count: number) => new Date(Date.parse(first.opened_at) + count * 86_400_000).toISOString()
  const periods = Array.from({ length: 365 }, (_, at) => ({
    ...first, period_no: first.period_no + at, opened_at: day(at), closed_at: day(at + 1),
  }))
  await page.route(`**/api/v1/reports/runs/${FIXTURE_RUN}/booking-periods`, route =>
    route.fulfill({ json: { ...captured, periods } }))
  await page.setViewportSize({ width: 1600, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN })
  const trigger = page.locator('.panel-trigger', { hasText: 'Booking periods' })
  await trigger.waitFor()
  // closed first, so the figure is the opening and not a section drawn at load
  if ((await trigger.getAttribute('aria-expanded')) === 'true') await trigger.click()
  const detail = page.locator('[data-panel="booking-periods"] .booking-timeline .timeline').nth(1)

  const ms = await timed('booking periods — a year drawn apart', async () => {
    await trigger.click()
    await detail.locator('.span').first().waitFor({ timeout: 30_000 })
  })
  expect(ms).toBeLessThan(5000)
})

/**
 * A run of ninety-six day-long scenarios (viewer#64): read whole, the scenario list and the booking
 * periods draw every one of them; read a window at a time, a month's. From the two sections opened
 * until the scenario list holds the rows of the reading and the period table counts its periods.
 */
for (const reading of ['the whole run', 'a window'] as const) {
  test(`96 scenarios, read as ${reading}, open quickly`, async ({ page }) => {
    await serveManyScenarios(page)
    // a threshold above the run reads it whole, as every run was read before viewer#64
    if (reading === 'the whole run') {
      await page.addInitScript(() => localStorage.setItem('settings.v1', JSON.stringify({ version: 1, scenarioThreshold: 100 })))
    }
    await page.setViewportSize({ width: 1600, height: 900 })
    await openWith(page, '/', { run: FIXTURE_RUN })
    const triggers = ['Scenarios', 'Booking periods'].map(section => page.locator('.panel-trigger', { hasText: section }))
    for (const trigger of triggers) {
      await trigger.waitFor()
      // closed first, so the figure is the opening and not a section drawn at load
      if ((await trigger.getAttribute('aria-expanded')) === 'true') await trigger.click()
    }
    // January holds 27 of the 96
    const rows = reading === 'a window' ? 27 : MANY

    const ms = await timed(`96 scenarios — ${reading}`, async () => {
      for (const trigger of triggers) await trigger.click()
      await expect(page.locator('[data-panel="scenario-roster"] .roster-name')).toHaveCount(rows, { timeout: 30_000 })
      await expect(page.locator('[data-panel="booking-periods"] .period-table')).toContainText(`${rows} booking periods`, { timeout: 30_000 })
    })
    expect(ms).toBeLessThan(5000)
  })
}

/**
 * The run chart since it draws for itself (viewer#41): its own drawing host places and paints every
 * layer on each move of the view, where the library's markers did that inside the library. Two
 * figures, on the fixture's busiest unit — 21 events over 1,075 bars: a unit chosen until its marks
 * stand on the candles, and a zoom step until the frame after it has painted, the mean of ten.
 */
test('the run chart draws a unit, and a zoom step, quickly', async ({ page }) => {
  // the chart beside the report, the first arrangement's third column (operator, 2026-10-20)
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN })
  const unitSelect = page.locator('[data-quick-bar="run-chart"] select').first()
  await expect(unitSelect).toBeEnabled()
  const chart = page.locator('[data-panel-kind="run-chart"] .candle-chart')
  await expect.poll(async () => Number(await chart.getAttribute('data-marks'))).toBeGreaterThan(0)

  const drawn = await timed('run chart — a unit drawn', async () => {
    await unitSelect.selectOption('ETHUSD_spot_two_balances')
    // on the page's own frames, not at a test poll's intervals
    await page.waitForFunction(
      () => document.querySelector('[data-panel-kind="run-chart"] .candle-chart')?.getAttribute('data-events') === '21',
      undefined,
      { polling: 'raf' },
    )
  })

  const perStep = await zoomSteps(page, chart, 'run chart — a zoom step drawn (mean)')

  expect(drawn).toBeLessThan(3000)
  expect(perStep).toBeLessThan(500)
})

/** Ten zoom steps over the chart, in and out, each until the frame after it has painted: the mean. */
async function zoomSteps(page: Page, chart: ReturnType<Page['locator']>, label: string): Promise<number> {
  const box = (await chart.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const steps = 10
  const started = Date.now()
  for (let step = 0; step < steps; step++) {
    await page.mouse.wheel(0, step < steps / 2 ? 400 : -400)
    // the frame after the wheel paints every layer again; the one after that has painted them
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
  const perStep = Math.round((Date.now() - started) / steps)
  timings.push({ label, ms: perStep })
  return perStep
}

/**
 * The time lane (viewer#41, section D): the refusing unit draws its booking period and its orders
 * refused along the bottom of the pane, and each zoom step gathers the refusals anew at the new width
 * of a bar and moves the volume's scale with the lane — the lane's cost that comes with every move.
 */
test('a zoom step over the time lane is quick', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN, units: ['EURGBP_refusals_01'] })
  const chart = page.locator('[data-panel-kind="run-chart"] .candle-chart')
  await expect.poll(async () => await chart.getAttribute('data-drawings')).toMatch(/periods:1/)
  expect(await chart.getAttribute('data-drawings')).toMatch(/refusals:[1-9]/)

  const perStep = await zoomSteps(page, chart, 'run chart — a zoom step, lane (mean)')
  expect(perStep).toBeLessThan(500)
})

/**
 * The legends of the panes (viewer#57): the bar under the pointer is found and its figures written
 * at every move — a cost that comes with every move of the pointer over the chart. Twenty moves
 * across the busiest unit, each until the legend says another bar and the frame after has painted:
 * the mean.
 */
test('the legends follow the pointer quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', { run: FIXTURE_RUN, units: ['ETHUSD_spot_two_balances'] })
  const chart = page.locator('[data-panel-kind="run-chart"] .candle-chart')
  await expect.poll(async () => Number(await chart.getAttribute('data-events'))).toBe(21)
  const legend = chart.locator('[data-legend="price"]')
  await expect(legend).toBeVisible()
  const box = (await chart.boundingBox())!
  const steps = 20
  let moved = 0
  const started = Date.now()
  for (let step = 0; step < steps; step++) {
    const before = await legend.textContent()
    await page.mouse.move(box.x + 30 + step * ((box.width - 120) / steps), box.y + box.height * 0.4)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    if ((await legend.textContent()) !== before) moved++
  }
  const perMove = Math.round((Date.now() - started) / steps)
  timings.push({ label: 'run chart — the legends at a pointer move (mean)', ms: perMove })
  // the pointer crossed bars: most moves land on another one
  expect(moved).toBeGreaterThan(steps / 2)
  expect(perMove).toBeLessThan(500)
})

/**
 * Bars loaded as the view moves (viewer#9): a unit's window widened over both stretches of the
 * captured EURGBP bars, three weeks apart, read in M1. Timed from the timeframe chosen until both
 * stretches are drawn: the first batch, the pieces across the gap, and the earlier bars merged in
 * front with the view kept where it was.
 */
/**
 * A session's indicator series (contract 55): the session FiniexTestingIDE produced to draw every kind
 * of pane, from the run chosen until every series stands on the chart in its pane — the timeline, the
 * window, the panes built — and a zoom step over its seven panes, each until the frame after it painted.
 */
test('a session’s indicator series are drawn, and zoomed, quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  const series = (fixture('recorded_window_series.json') as { indicator_series: unknown[] }).indicator_series.length
  const chart = page.locator('[data-panel-kind="run-chart"] .candle-chart')
  const drawn = await timed('run chart — a session’s series drawn', async () => {
    await openWith(page, '/', { run: SERIES_RUN, units: ['indicator_series_session'] })
    await page.waitForFunction(
      count => document.querySelector('[data-panel-kind="run-chart"] .candle-chart')?.getAttribute('data-indicators') === String(count),
      series,
      { polling: 'raf', timeout: 30_000 },
    )
  })
  const perStep = await zoomSteps(page, chart, 'run chart — a zoom step, series (mean)')
  expect(drawn).toBeLessThan(6000)
  expect(perStep).toBeLessThan(500)
})

/**
 * A session fallen below its peak (viewer#65): every frame of its timeline standing at its own instant
 * in the Underwater pane beneath the candles. From the run chosen until the pane holds every frame, and
 * a zoom step with the pane drawn, the mean of ten — at the session's own cadence, a frame a minute, and
 * at ten thousand, about the frames of a week at that cadence, packed into its hours.
 */
for (const frames of [344, 10_000]) {
  test(`a session’s underwater curve of ${frames} frames is drawn, and zoomed, quickly`, async ({ page }) => {
    await mockApi(page, { drawdown: { frames } })
    await page.setViewportSize({ width: 1800, height: 900 })
    const chart = page.locator('[data-panel-kind="run-chart"] .candle-chart')
    const drawn = await timed(`run chart — underwater, ${frames} frames`, async () => {
      await openWith(page, '/', { run: SERIES_RUN, units: ['indicator_series_session'] })
      await page.waitForFunction(
        count => document.querySelector('[data-panel-kind="run-chart"] .candle-chart')?.getAttribute('data-underwater') === String(count),
        frames,
        { polling: 'raf', timeout: 30_000 },
      )
    })
    const perStep = await zoomSteps(page, chart, `run chart — a zoom step, underwater ${frames} (mean)`)
    expect(drawn).toBeLessThan(6000)
    expect(perStep).toBeLessThan(500)
  })
}

test('earlier bars are merged across a gap quickly', async ({ page }) => {
  await mockApi(page, { firstTick: { unit: 'EURGBP_refusals_01', at: '2025-10-10T06:00:00+00:00' } })
  await page.setViewportSize({ width: 1800, height: 900 })
  await openWith(page, '/', {
    run: FIXTURE_RUN, units: ['EURGBP_refusals_01'], position: { scenario: 'EURGBP_refusals_01', position: 'pos_eurgbp_1' },
  })
  const timeframe = page.locator('[data-quick-bar="run-chart"] select').nth(1)
  await expect(timeframe).toBeEnabled()

  const merged = await timed('run chart — a gap crossed, bars merged', async () => {
    await timeframe.selectOption('M1')
    await page.waitForFunction(
      () => document.querySelector('[data-panel-kind="run-chart"] .candle-chart')?.getAttribute('data-bars') === '120',
      undefined,
      { polling: 'raf' },
    )
  })

  expect(merged).toBeLessThan(3000)
})

/**
 * A sweep's ranking at the size a real search reaches (viewer#32): 500 combinations built from the
 * captured sweep. The ranking draws every row, and this says whether it needs a cap — timed from
 * the sweep opened until the last row stands, on the page's own frames.
 */
test('a sweep of 500 combinations is ranked on screen quickly', async ({ page }) => {
  const detail = fixture('sweep_detail.json') as { sweep_id: string, combinations: { run_id: string }[] }
  const combinations = Array.from({ length: 500 }, (_, index) => ({
    ...detail.combinations[index % detail.combinations.length]!,
    run_id: `20261019_000000_${String(index).padStart(8, '0')}`,
  }))
  await page.route(`**/api/v1/sweeps/${detail.sweep_id}`, route => route.fulfill({ json: { ...detail, combinations, count: 500 } }))
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/')
  await page.locator('.menu-bar-trigger', { hasText: 'Panels' }).click()
  await page.locator('.menu-item[data-kind="sweeps"]').click()
  await page.keyboard.press('Escape')
  const sweep = page.locator(`[data-panel-kind="sweeps"] .sweep-list .record-group:has([data-sweep="${detail.sweep_id}"])`)
  await sweep.waitFor()

  const ms = await timed('sweep — 500 combinations ranked', async () => {
    await sweep.click()
    await page.waitForFunction(
      () => document.querySelectorAll('[data-panel-kind="sweeps"] .sweep-list .run-id').length === 500,
      undefined,
      { polling: 'raf' },
    )
  })
  expect(ms).toBeLessThan(3000)
})

/**
 * A live session's venue account (viewer#54): from the run chosen until its section draws the
 * venue's table — the section's answer and the venue's reads from the whole order-event stream.
 * Chosen through the context store, as a pick in the run list does: the session sits folded in its
 * family there, and unfolding it is not what is measured.
 */
test('a live session draws its venue account quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await openWith(page, '/', { ...FIXTURES_SHOWN, run: FIXTURE_RUN })
  await page.locator('[data-panel-kind="run"] [data-panel]').first().waitFor()
  const ms = await page.evaluate(async run => {
    const app = (document.querySelector('#app') as unknown as {
      __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, { selectRun?: (id: string) => void }> } } } }
    }).__vue_app__
    const started = performance.now()
    app.config.globalProperties.$pinia._s.get('context')!.selectRun!(run)
    await new Promise<void>(resolve => {
      const look = (): void => {
        const table = document.querySelector('[data-panel="venue-account"] .venue-table')
        if (table?.textContent?.includes('XETH')) resolve()
        else requestAnimationFrame(look)
      }
      look()
    })
    return performance.now() - started
  }, LIVE_RUN)
  timings.push({ label: 'live session to its venue account', ms: Math.round(ms) })
  expect(ms).toBeLessThan(3000)
})

/** A deployment picked in its list until its bundle draws the sessions (viewer#43). */
test('a deployment opens its bundle quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await openWith(page, '/')
  await showPanel(page, 'Deployments')
  const row = page.locator('.deployment-list .record-row', { hasText: FIXTURE_DEPLOYMENT }).first()
  await row.waitFor()

  const ms = await timed('deployment chosen to its bundle drawn', async () => {
    await row.click()
    await page.locator('[data-panel-kind="deployment"] .sessions-list .record-row').first().waitFor({ state: 'visible' })
  })
  expect(ms).toBeLessThan(3000)
})

/**
 * A session's frames stepped through (viewer#51): 500 frames built from the captured ones, one a
 * minute, the window served as the route serves it — from, to and a limit. One step is the click
 * until the player names the next frame, on the page's own frames; the mean of twenty. Once alone, and
 * once with the run chart beside it, whose line moves with each step (a bar a minute served for it).
 */
async function stepFrames(page: Page, width: number, label: string): Promise<void> {
  const window = fixture('recorded_window.json') as { state_frames: { frame_time: string, record_no: number }[] }
  const timeline = fixture('recorded_streams.json') as { streams: Record<string, unknown>[] }
  const start = Date.parse(window.state_frames[0]!.frame_time)
  const frames = Array.from({ length: 500 }, (_, index) => ({
    ...window.state_frames[index % window.state_frames.length]!,
    frame_time: new Date(start + index * 60_000).toISOString(),
    record_no: index + 1,
  }))
  const unit = `**/api/v1/reports/runs/${STATE_FRAME_RUNS.ended}/units/*/recorded-streams`
  await page.route(unit, route => route.fulfill({
    json: {
      ...timeline,
      streams: timeline.streams.map(stream => ({
        ...stream, record_count: 500, first_record_time: frames[0]!.frame_time, last_record_time: frames.at(-1)!.frame_time,
      })),
    },
  }))
  await page.route(`${unit}/window*`, route => {
    const asked = new URL(route.request().url()).searchParams
    const from = asked.get('from') ? Date.parse(asked.get('from')!) : -Infinity
    const to = asked.get('to') ? Date.parse(asked.get('to')!) : Infinity
    const inWindow = frames.filter(frame => Date.parse(frame.frame_time) >= from && Date.parse(frame.frame_time) < to)
    const returned = inWindow.slice(0, Number(asked.get('limit') ?? 2000))
    const cut = returned.length < inWindow.length
    return route.fulfill({
      json: {
        ...window, matched: inWindow.length, returned: returned.length, truncated: cut,
        next_from: cut ? inWindow[returned.length]!.frame_time : null, state_frames: returned,
      },
    })
  })
  const opened = Math.floor(start / 60_000) * 60
  const bars = Array.from({ length: 500 }, (_, index) =>
    ({ t: opened + index * 60, o: 1, h: 1.1, l: 0.9, c: 1, v: 1, tc: 1 }))
  await page.route(/\/reports\/runs$/, route => {
    const list = fixture('runs_list.json') as { runs: { run_id: string }[] }
    return route.fulfill({
      json: {
        ...list,
        runs: list.runs.map(run => run.run_id !== STATE_FRAME_RUNS.ended ? run : {
          ...run, data_windows: [{ unit_name: 'state_frames_test', start_date: new Date(opened * 1000).toISOString(), end_date: new Date((opened + 500 * 60) * 1000).toISOString() }],
        }),
      },
    })
  })
  await page.route(/\/reports\/runs\/[^/]+\/config/, route => route.fulfill({
    json: { ...(fixture('run_config_live.json') as object), run_id: STATE_FRAME_RUNS.ended },
  }))
  await page.route(/\/symbols\/[^/]+\/coverage/, route => route.fulfill({
    json: {
      start: new Date(opened * 1000).toISOString(), end: new Date((opened + 500 * 60) * 1000).toISOString(), timeframes: ['M1'],
      origin_classes: 'production', collected_since: null,
    },
  }))
  await page.route(/\/symbols\/[^/]+\/bars/, route => route.fulfill({ json: bars }))
  await page.setViewportSize({ width, height: 900 })
  await openWith(page, '/', { run: STATE_FRAME_RUNS.ended })
  const section = page.locator('[data-panel-kind="run"] [data-panel="latest-state"]')
  await section.locator('details summary').click()
  const where = section.locator('.player .where')
  await expect(where).toContainText('frame 500 of 500')
  await section.locator('[data-action="first"]').click()
  await expect(where).toContainText('frame 1 of 500')

  const steps = 20
  const started = Date.now()
  for (let step = 1; step <= steps; step++) {
    await section.locator('[data-action="on"]').click()
    await page.waitForFunction(
      next => document.querySelector('[data-panel-kind="run"] [data-panel="latest-state"] .player .where')
        ?.textContent?.includes(next),
      `frame ${step + 1} of 500`,
      { polling: 'raf' },
    )
  }
  const perStep = Math.round((Date.now() - started) / steps)
  timings.push({ label, ms: perStep })
  expect(perStep).toBeLessThan(500)
}

test('a session steps through its frames quickly', async ({ page }) => {
  await stepFrames(page, 1600, 'frames — a step drawn (mean of 20)')
})

test('a step of the frames moves the line on the run chart beside it quickly', async ({ page }) => {
  await stepFrames(page, 1800, 'frames — a step, chart beside (mean of 20)')
})

/**
 * A served document drawn whole (viewer#26), at the length of the longest one, the contract log at
 * 30,600 characters: the three captured documents as one. Timed inside the page, from the click on
 * the index until the frame after its last heading stands.
 */
test('the longest document is drawn at once', async ({ page }) => {
  const names = ['doc_deployments.md', 'doc_run_summary.md', 'doc_nulls.md']
  const body = names.map(name => readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), 'utf-8')).join('\n\n')
  expect(body.length).toBeGreaterThan(30_600)
  await page.route('**/api/v1/docs/deployments', route => route.fulfill({ body, contentType: 'text/markdown; charset=utf-8' }))
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/')
  await page.locator('.menu-bar-trigger', { hasText: 'Panels' }).click()
  await page.locator('.menu-item[data-kind="documentation"]').click()
  await page.keyboard.press('Escape')
  await page.locator('.documentation-view [data-document="deployments"]').waitFor()
  const ms = Math.round(await page.evaluate(() => new Promise<number>(done => {
    const started = performance.now()
    const look = (): void => {
      if (document.querySelector('.documentation-view .doc-body h2')) requestAnimationFrame(() => done(performance.now() - started))
      else requestAnimationFrame(look)
    }
    document.querySelector<HTMLElement>('.documentation-view [data-document="deployments"]')!.click()
    look()
  })))
  timings.push({ label: 'documentation — the longest document', ms })
  expect(ms).toBeLessThan(1500)
})
