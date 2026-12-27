import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// vi.hoisted ensures mockGet is initialized before the hoisted vi.mock factory runs
const mockGet = vi.hoisted(() => vi.fn())
const mockRequest = vi.hoisted(() => vi.fn())

// the response interceptor the client registers once, at import — kept to feed it answers by hand
type Handler = (value: unknown) => unknown
const stampHandlers = vi.hoisted(() => ({ answer: null as Handler | null, refusal: null as Handler | null }))

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({
      get: mockGet,
      request: mockRequest,
      interceptors: {
        response: {
          use: (answer: Handler, refusal: Handler) => {
            stampHandlers.answer = answer
            stampHandlers.refusal = refusal
          },
        },
      },
    })),
    isAxiosError: (error: unknown): boolean =>
      typeof error === 'object' && error !== null && 'response' in error,
  },
}))

import {
  getTimeframes,
  getBrokers,
  getSymbols,
  getCoverage,
  getBars,
  getRuns,
  getRunSummary,
  getWarningsErrors,
  getPortfolio,
  getBroker,
  getAggregatedPortfolio,
  getOrderHistory,
  getOrderEvents,
  getPendingOrders,
  getBookingPeriods,
  getDeployments,
  getDeployment,
  getDeploymentBookingPeriods,
  getRunConfig,
  getTradeHistory,
  getRunHeader,
  getScenarioDetails,
  getSignal,
  getSweep,
  getSweeps,
  onContractStamp,
  getRecordedStreams,
  getRecordedWindow,
  getDocsIndex,
  getDocument,
  searchDocs,
} from '@/api/api_client'
import { ArtifactUnreadableError } from '@/api/artifact_unreadable_error'
import { RunIdMismatchError } from '@/api/run_id_mismatch_error'
import { SurfaceForbiddenError } from '@/api/surface_forbidden_error'
import { RunNotFoundError } from '@/api/run_not_found_error'
import { StoreIndexBusyError } from '@/api/store_index_busy'

// Captured from the running backend rather than hand-written: a mock built by hand becomes a
// second mirror of the contract, and the two drift apart without anything saying so.
import runBookingPeriodsFixture from './fixtures/run_booking_periods.json'
import deploymentsFixture from './fixtures/deployments_list.json'
import deploymentDetailFixture from './fixtures/deployment_detail.json'
import deploymentPeriodsFixture from './fixtures/deployment_booking_periods.json'
import sweepsListFixture from './fixtures/sweeps_list.json'
import sweepDetailFixture from './fixtures/sweep_detail.json'
import runConfigFixture from './fixtures/run_config_live.json'
import tradeHistoryFixture from './fixtures/trade_history.json'
import brokerFixture from './fixtures/broker.json'
import aggregatedFixture from './fixtures/aggregated_portfolio.json'
import pendingFixture from './fixtures/pending_orders.json'
import historyFixture from './fixtures/order_history.json'
import eventsFixture from './fixtures/order_events.json'
import { isAbsent } from '@/types/api/absence_types'

describe('api_client', () => {
  beforeEach(() => {
    mockGet.mockReset()
  })

  /**
   * Every answer carries the contract the server serves, a refusal included. The client hands it
   * on, the one seen before anybody listened as well, and passes over an answer without it.
   */
  it('hands on the contract every answer is stamped with', async () => {
    stampHandlers.answer!({ headers: { 'x-api-contract': '41' } })
    const seen: number[] = []
    onContractStamp(contract => { seen.push(contract) })
    expect(seen).toEqual([41])

    stampHandlers.answer!({ headers: { 'x-api-contract': '42' } })
    await expect(stampHandlers.refusal!({ response: { headers: { 'x-api-contract': '43' } } })).rejects.toBeTruthy()
    stampHandlers.answer!({ headers: {} })
    expect(seen).toEqual([41, 42, 43])
  })

  /**
   * Contract 61: a store index another process is writing answers 503 `store_index_busy` with
   * `Retry-After`. The client asks once more after that wait, and a second refusal reaches the page
   * as the server's own sentence.
   */
  describe('a busy store index', () => {
    const detail = 'The run ledger index is being written by another process and did not come free in time; try again in a few seconds'
    const busy = (config: object) => ({
      config,
      response: { status: 503, data: { error: 'store_index_busy', detail }, headers: { 'retry-after': '5' }, config },
    })

    beforeEach(() => {
      vi.useFakeTimers()
      mockRequest.mockReset()
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('asks once more after the wait the answer names', async () => {
      mockRequest.mockResolvedValue({ data: 'second answer' })
      const repeat = stampHandlers.refusal!(busy({ url: '/reports/runs' }))
      await vi.advanceTimersByTimeAsync(4_999)
      expect(mockRequest).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      await expect(repeat).resolves.toEqual({ data: 'second answer' })
      expect(mockRequest).toHaveBeenCalledWith({ url: '/reports/runs', askedAgainWhenBusy: true })
    })

    it('shows the sentence of the server when the repeat is refused as well', async () => {
      const second = stampHandlers.refusal!(busy({ url: '/reports/runs', askedAgainWhenBusy: true }))
      await expect(second).rejects.toBeInstanceOf(StoreIndexBusyError)
      await expect(second).rejects.toThrow(detail)
      expect(mockRequest).not.toHaveBeenCalled()
    })
  })

  describe('getTimeframes', () => {
    it('calls /timeframes and returns timeframe list', async () => {
      mockGet.mockResolvedValue({ data: { timeframes: ['M1', 'M5', 'H1', 'D1'] } })
      const result = await getTimeframes()
      expect(result).toEqual(['M1', 'M5', 'H1', 'D1'])
      expect(mockGet).toHaveBeenCalledWith('/timeframes')
    })
  })

  /** The documentation (contract 22): the one answer that is markdown, and refusals said in its own words. */
  describe('the served documentation', () => {
    it('asks the index, one document by name, and a question', async () => {
      mockGet.mockResolvedValue({ data: { key: ['name'], documents: [] } })
      expect((await getDocsIndex()).key).toEqual(['name'])
      expect(mockGet).toHaveBeenLastCalledWith('/docs')
      mockGet.mockResolvedValue({ data: '# Nulls' })
      expect(await getDocument('nulls')).toBe('# Nulls')
      expect(mockGet).toHaveBeenLastCalledWith('/docs/nulls')
      mockGet.mockResolvedValue({ data: { hits: [] } })
      await searchDocs('expectancy')
      expect(mockGet).toHaveBeenLastCalledWith('/docs/search', { params: { q: 'expectancy' } })
    })

    it('raises a refusal in the sentence the backend wrote', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'document_not_found', detail: "No document 'nope' on this server" } } })
      await expect(getDocument('nope')).rejects.toThrow("No document 'nope' on this server")
      mockGet.mockRejectedValue({ response: { status: 400, data: { error: 'empty_query', detail: "'q' must not be empty" } } })
      await expect(searchDocs('')).rejects.toThrow("'q' must not be empty")
    })
  })

  describe('getBrokers', () => {
    it('calls /brokers and returns broker list', async () => {
      mockGet.mockResolvedValue({ data: { brokers: ['kraken_spot', 'mt5'] } })
      const result = await getBrokers()
      expect(result).toEqual(['kraken_spot', 'mt5'])
      expect(mockGet).toHaveBeenCalledWith('/brokers')
    })
  })

  describe('getSymbols', () => {
    it('calls correct endpoint with broker in path', async () => {
      mockGet.mockResolvedValue({ data: { symbols: [] } })
      await getSymbols('kraken_spot')
      expect(mockGet).toHaveBeenCalledWith('/brokers/kraken_spot/symbols')
    })

    it('returns the symbol list from response', async () => {
      const symbols = [{ symbol: 'BTCUSD', market_type: 'crypto' }]
      mockGet.mockResolvedValue({ data: { symbols } })
      const result = await getSymbols('kraken_spot')
      expect(result).toEqual(symbols)
    })
  })

  describe('getCoverage', () => {
    it('calls correct endpoint and returns coverage response', async () => {
      const coverage = {
        start: '2024-01-01', end: '2024-12-31', timeframes: ['H1', 'M30'],
        origin_classes: 'external,production', collected_since: '2024-06-01T00:00:00+00:00',
      }
      mockGet.mockResolvedValue({ data: coverage })
      const result = await getCoverage('kraken_spot', 'BTCUSD')
      expect(result).toEqual(coverage)
      expect(mockGet).toHaveBeenCalledWith('/brokers/kraken_spot/symbols/BTCUSD/coverage')
    })
  })

  describe('getBars', () => {
    it('calls correct endpoint with all query params', async () => {
      mockGet.mockResolvedValue({ data: [] })
      await getBars('kraken_spot', 'BTCUSD', 'H1', '2024-01-01T00:00:00Z', '2024-12-31T00:00:00Z')
      expect(mockGet).toHaveBeenCalledWith(
        '/brokers/kraken_spot/symbols/BTCUSD/bars',
        { params: { timeframe: 'H1', from: '2024-01-01T00:00:00Z', to: '2024-12-31T00:00:00Z' } },
      )
    })

    it('returns the bar array from response', async () => {
      const bars = [{ t: 1704067200, o: 42000, h: 43000, l: 41000, c: 42500, v: 100, tc: 1 }]
      mockGet.mockResolvedValue({ data: bars, headers: { 'x-bar-truncated': 'false' } })
      const result = await getBars('kraken_spot', 'BTCUSD', 'H1', '2024-01-01T00:00:00Z', '2024-12-31T00:00:00Z')
      expect(result).toEqual({ bars, truncated: false, priceBasis: '' })
    })

    /** The file's price basis travels on a header, and the volume layer reads which count to draw from it. */
    it('carries on the price basis the route states on a header', async () => {
      mockGet.mockResolvedValue({ data: [], headers: { 'x-bar-price-basis': 'quote_driven' } })
      const result = await getBars('mt5', 'EURUSD', 'M5', '2026-01-07T00:00:00Z', '2026-01-09T00:00:00Z')
      expect(result.priceBasis).toBe('quote_driven')
    })

    /** The cap never cuts quietly: the route says so on a header, and the answer carries it on. */
    it('says when the range held more rows than the route\'s cap', async () => {
      mockGet.mockResolvedValue({ data: [], headers: { 'x-bar-truncated': 'true' } })
      const result = await getBars('kraken_spot', 'BTCUSD', 'M1', '2024-01-01T00:00:00Z', '2024-12-31T00:00:00Z')
      expect(result.truncated).toBe(true)
    })
  })

  describe('getRuns', () => {
    it('calls /reports/runs and returns the run list', async () => {
      const runs = [{ run_id: '20260615_130000', group: 'live', name: 'my_profile', has_reports: true }]
      mockGet.mockResolvedValue({ data: { runs, count: 1 } })
      const result = await getRuns()
      expect(result).toEqual(runs)
      expect(mockGet).toHaveBeenCalledWith('/reports/runs')
    })
  })

  /** A unit's frames over time: the timeline and a window of it, the unit named in the path. */
  describe('getRecordedStreams and getRecordedWindow', () => {
    it('asks the timeline of the unit, and a window with only the bounds given', async () => {
      mockGet.mockResolvedValue({ data: { streams: [] } })
      await getRecordedStreams('run_a', 'unit 1')
      expect(mockGet).toHaveBeenLastCalledWith('/reports/runs/run_a/units/unit%201/recorded-streams')
      await getRecordedWindow('run_a', 'unit 1', { from: '2026-01-25T02:20:00Z', limit: 1 })
      expect(mockGet).toHaveBeenLastCalledWith('/reports/runs/run_a/units/unit%201/recorded-streams/window',
        { params: { from: '2026-01-25T02:20:00Z', limit: 1 } })
    })

    /** A backtest records nothing over time: its 404 is an absence in the backend's words, not a failure. */
    it('carries the cause of a stream that is not recorded', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'streams_not_recorded',
        detail: 'This run records no stream over time' } } })
      expect(await getRecordedStreams('run_a', 'unit')).toEqual({
        absent: true, cause: 'streams_not_recorded', detail: 'This run records no stream over time',
      })
      expect(await getRecordedWindow('run_a', 'unit', {})).toMatchObject({ absent: true, cause: 'streams_not_recorded' })
    })
  })

  describe('getRunSummary', () => {
    it('calls the run-summary endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_130000', currencies: [] } })
      await getRunSummary('20260615_130000')
      expect(mockGet).toHaveBeenCalledWith('/reports/runs/20260615_130000/run-summary')
    })

    /**
     * The 404 used to collapse to `null`, which made four different situations — still running,
     * reporting switched off, a pipeline that never writes this section, an unknown run — render
     * as one blank space. The cause and the backend's own sentence now travel with it.
     */
    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      const result = await getRunSummary('20260615_130000')
      expect(result).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })

    it('rethrows any other failure', async () => {
      mockGet.mockRejectedValue({ response: { status: 500 } })
      await expect(getRunSummary('20260615_130000')).rejects.toBeDefined()
    })
  })

  describe('getWarningsErrors', () => {
    it('calls the warnings-errors endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_130000', warnings: [], errors: [], outcome: {} } })
      await getWarningsErrors('20260615_130000')
      expect(mockGet).toHaveBeenCalledWith('/reports/runs/20260615_130000/warnings-errors')
    })

    /**
     * The 404 used to collapse to `null`, which made four different situations — still running,
     * reporting switched off, a pipeline that never writes this section, an unknown run — render
     * as one blank space. The cause and the backend's own sentence now travel with it.
     */
    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      const result = await getWarningsErrors('20260615_130000')
      expect(result).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })

    it('raises a typed error on 409 — the artifact is there but predates the schema', async () => {
      mockGet.mockRejectedValue({
        response: { status: 409, data: { error: 'artifact_unreadable', detail: 'Re-run to regenerate it.' } },
      })
      await expect(getWarningsErrors('20260615_130000'))
        .rejects.toBeInstanceOf(ArtifactUnreadableError)
    })

    it('carries the backend detail as the message — it is the text the user reads', async () => {
      mockGet.mockRejectedValue({
        response: { status: 409, data: { detail: 'Written by an older schema. Re-run to regenerate it.' } },
      })
      await expect(getWarningsErrors('20260615_130000'))
        .rejects.toThrow('Written by an older schema. Re-run to regenerate it.')
    })

    it('rethrows any other failure', async () => {
      mockGet.mockRejectedValue({ response: { status: 500 } })
      await expect(getWarningsErrors('20260615_130000')).rejects.toBeDefined()
    })
  })

  describe('the report body names its own run', () => {
    // a duplicated run_id passes every membership check the client can make; the only thing that
    // catches it is the body saying which run it was built from
    it('raises when the summary belongs to a different run', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_999999', currencies: [] } })
      await expect(getRunSummary('20260615_130000')).rejects.toBeInstanceOf(RunIdMismatchError)
    })

    it('names both ids, so the mismatch can be traced', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_999999', warnings: [], errors: [], outcome: {} } })
      await expect(getWarningsErrors('20260615_130000'))
        .rejects.toThrow('Requested run 20260615_130000 but the report belongs to 20260615_999999')
    })

    it('raises on the portfolio too — every section is checked, not just the first', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_999999', units: [], aggregates: [] } })
      await expect(getPortfolio('20260615_130000')).rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })

  describe('getPortfolio', () => {
    it('calls the portfolio endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_130000', units: [], aggregates: [] } })
      await getPortfolio('20260615_130000')
      expect(mockGet).toHaveBeenCalledWith('/reports/runs/20260615_130000/portfolio')
    })

    /**
     * The 404 used to collapse to `null`, which made four different situations — still running,
     * reporting switched off, a pipeline that never writes this section, an unknown run — render
     * as one blank space. The cause and the backend's own sentence now travel with it.
     */
    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      const result = await getPortfolio('20260615_130000')
      expect(result).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })

    it('rethrows any other failure', async () => {
      mockGet.mockRejectedValue({ response: { status: 500 } })
      await expect(getPortfolio('20260615_130000')).rejects.toBeDefined()
    })
  })

  describe('getBroker', () => {
    it('calls the broker endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: brokerFixture })
      const result = await getBroker(brokerFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(`/reports/runs/${brokerFixture.run_id}/broker`)
      expect(result).toEqual(brokerFixture)
    })

    /** An AutoTrader session writes no broker section, so the absence is ordinary structure. */
    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      expect(await getBroker('20260615_130000')).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })

    it('refuses a body belonging to another run', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_999999', units: [], key: [] } })
      await expect(getBroker('20260615_130000')).rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })

  describe('getAggregatedPortfolio', () => {
    it('calls the aggregated-portfolio endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: aggregatedFixture })
      const result = await getAggregatedPortfolio(aggregatedFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(
        `/reports/runs/${aggregatedFixture.run_id}/aggregated-portfolio`
      )
      expect(result).toEqual(aggregatedFixture)
    })

    /** An AutoTrader session writes no aggregated portfolio, so the absence is ordinary. */
    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      expect(await getAggregatedPortfolio('20260615_130000')).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })

    it('refuses a body belonging to another run', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_999999', currencies: [] } })
      await expect(getAggregatedPortfolio('20260615_130000'))
        .rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })

  describe('getOrderHistory', () => {
    it('calls the order-history endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: historyFixture })
      const result = await getOrderHistory(historyFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(`/reports/runs/${historyFixture.run_id}/order-history`)
      expect(result).toEqual(historyFixture)
    })

    /** The `symbol` parameter is deliberately never sent — see the function's own note. */
    it('asks for the whole run rather than narrowing the request', async () => {
      mockGet.mockResolvedValue({ data: historyFixture })
      await getOrderHistory(historyFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(expect.not.stringContaining('symbol'))
    })

    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      expect(await getOrderHistory('20260615_130000')).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })
  })

  describe('getOrderEvents', () => {
    /**
     * NARROWED, unlike every other report call, and it is the route that offers it. One position
     * costs 3 KB where the whole run costs 138 KB, measured on the field study of 2026-10-07, and
     * a reader opens one position at a time.
     */
    it('asks for ONE position, by scenario and order id', async () => {
      mockGet.mockResolvedValue({ data: eventsFixture })
      const result = await getOrderEvents(
        eventsFixture.run_id, 'EURGBP_partial_close', 'pos_eurgbp_1'
      )
      expect(mockGet).toHaveBeenCalledWith(
        `/reports/runs/${eventsFixture.run_id}/order-events`,
        { params: { scenario_name: 'EURGBP_partial_close', order_id: 'pos_eurgbp_1' } }
      )
      expect(result).toEqual(eventsFixture)
    })

    /**
     * Two ordinary refusals. A run from before the stream existed has none, and so does a backtest
     * whose scenarios never placed an order — their words, and both arrive as a 404 that names the
     * cause.
     */
    it('carries the cause of a missing stream rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: {
        error: 'stream_not_produced', detail: 'This run wrote no order event stream' } } })
      expect(await getOrderEvents('20260615_130000', 'unit', 'pos_1')).toEqual({
        absent: true,
        cause: 'stream_not_produced',
        detail: 'This run wrote no order event stream',
      })
    })

    /** A stream written in an earlier FORM is there and cannot be parsed — the run has to repeat. */
    it('reports a stream in an older form as unreadable rather than absent', async () => {
      mockGet.mockRejectedValue({ response: { status: 409, data: {
        detail: 'The stream predates the venue lines' } } })
      await expect(getOrderEvents('20260615_130000', 'unit', 'pos_1'))
        .rejects.toBeInstanceOf(ArtifactUnreadableError)
    })

    it('refuses a body that names a different run', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_999999', events: [] } })
      await expect(getOrderEvents('20260615_130000', 'unit', 'pos_1'))
        .rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })

  describe('getPendingOrders', () => {
    it('calls the pending-orders endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: pendingFixture })
      const result = await getPendingOrders(pendingFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(`/reports/runs/${pendingFixture.run_id}/pending-orders`)
      expect(result).toEqual(pendingFixture)
    })

    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      expect(await getPendingOrders('20260615_130000')).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })

    it('refuses a body belonging to another run', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_999999', units: [] } })
      await expect(getPendingOrders('20260615_130000')).rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })

  describe('getBookingPeriods', () => {
    it('calls the booking-periods endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: runBookingPeriodsFixture })
      const result = await getBookingPeriods(runBookingPeriodsFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(
        `/reports/runs/${runBookingPeriodsFixture.run_id}/booking-periods`
      )
      if (isAbsent(result)) throw new Error(`expected a section, got ${result.cause}`)
      expect(result.periods.length).toBeGreaterThan(0)
    })

    /**
     * The 404 used to collapse to `null`, which made four different situations — still running,
     * reporting switched off, a pipeline that never writes this section, an unknown run — render
     * as one blank space. The cause and the backend's own sentence now travel with it.
     */
    it('carries the cause of a missing section rather than a bare absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced',
        detail: 'This kind of run does not produce it' } } })
      const result = await getBookingPeriods('20260615_130000')
      expect(result).toEqual({
        absent: true,
        cause: 'artifact_not_produced',
        detail: 'This kind of run does not produce it',
      })
    })

    it('raises a typed error on 409, like every other stored artifact', async () => {
      mockGet.mockRejectedValue({
        response: { status: 409, data: { detail: 'Written by an older schema.' } },
      })
      await expect(getBookingPeriods('20260615_130000'))
        .rejects.toBeInstanceOf(ArtifactUnreadableError)
    })

    it('checks the body names the run that was asked for', async () => {
      mockGet.mockResolvedValue({ data: { ...runBookingPeriodsFixture, run_id: '20260615_999999' } })
      await expect(getBookingPeriods('20260615_130000'))
        .rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })

  describe('deployments', () => {
    it('reads the ledger listing', async () => {
      mockGet.mockResolvedValue({ data: deploymentsFixture })
      const result = await getDeployments()
      expect(mockGet).toHaveBeenCalledWith('/deployments')
      expect(result.deployments.length).toBeGreaterThan(0)
    })

    it('reads one deployment by id', async () => {
      mockGet.mockResolvedValue({ data: deploymentDetailFixture })
      const result = await getDeployment('deploy_20260922_121648')
      expect(mockGet).toHaveBeenCalledWith('/deployments/deploy_20260922_121648')
      expect(result?.sessions.length).toBeGreaterThan(0)
    })

    it('reads every period of every session in one call', async () => {
      mockGet.mockResolvedValue({ data: deploymentPeriodsFixture })
      const result = await getDeploymentBookingPeriods('deploy_20260922_121648')
      expect(mockGet).toHaveBeenCalledWith('/deployments/deploy_20260922_121648/booking-periods')
      // a deployment answer is still `| null`: its absence is a stale link, not a missing section
      expect(result?.periods.length).toBeGreaterThan(0)
    })

    it('maps 404 to null on the detail — an id the ledger lost is an absence', async () => {
      mockGet.mockRejectedValue({ response: { status: 404 } })
      expect(await getDeployment('deploy_gone')).toBeNull()
    })
  })

  describe('sweeps', () => {
    it('reads the list of sweeps', async () => {
      mockGet.mockResolvedValue({ data: sweepsListFixture })
      const result = await getSweeps()
      expect(mockGet).toHaveBeenCalledWith('/sweeps')
      expect(result.sweeps.length).toBeGreaterThan(0)
    })

    it('reads one sweep\'s ranked combinations by its id', async () => {
      mockGet.mockResolvedValue({ data: sweepDetailFixture })
      const result = await getSweep(sweepDetailFixture.sweep_id)
      expect(mockGet).toHaveBeenCalledWith(`/sweeps/${sweepDetailFixture.sweep_id}`)
      expect(result?.combinations.length).toBeGreaterThan(0)
    })

    it('maps `404 sweep_not_found` to null — a stale link, not a failure', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'sweep_not_found' } } })
      expect(await getSweep('sweep_gone')).toBeNull()
    })

    it('names the `sweeps` surface where the token carries nothing on it', async () => {
      mockGet.mockRejectedValue({ response: { status: 403, data: { error: 'forbidden' } } })
      await expect(getSweeps()).rejects.toThrow(/sweeps/)
      await expect(getSweep('sweep_20261012_210055')).rejects.toBeInstanceOf(SurfaceForbiddenError)
    })
  })

  // A 403 is a third kind of refusal, next to "no credential" and "no such thing": the token is
  // valid and carries nothing on this surface. Reported as itself, because repeating the request
  // cannot help and "could not load" would send the reader looking in the wrong place.
  describe('a surface the token does not carry', () => {
    it('raises a typed error on the collection route', async () => {
      mockGet.mockRejectedValue({ response: { status: 403, data: { error: 'forbidden' } } })
      await expect(getDeployments()).rejects.toBeInstanceOf(SurfaceForbiddenError)
    })

    it('raises it on the detail route too, not only on the collection', async () => {
      mockGet.mockRejectedValue({ response: { status: 403, data: { error: 'forbidden' } } })
      await expect(getDeployment('deploy_20260922_121648'))
        .rejects.toBeInstanceOf(SurfaceForbiddenError)
    })

    it('names the surface and NOT the grants the backend listed', async () => {
      mockGet.mockRejectedValue({
        response: {
          status: 403,
          data: { detail: "token 'viewer' holds nothing on 'deployments' · holds: bars:*" },
        },
      })
      await expect(getDeployments()).rejects.toThrow(/deployments/)
      await expect(getDeployments()).rejects.not.toThrow(/bars:\*/)
    })
  })

  /**
   * One status, two meanings, and they must not be collapsed. `config_snapshot_missing` is the
   * ordinary absence of a section. `run_not_found` says the backend does not know a run our own
   * index just named — a disagreement between two indexes, which behind a blank panel would look
   * like a run that simply has no configuration.
   */
  /**
   * A 409 is a STALE ARTIFACT on every report route, not only on the three that mapped it first:
   * the backend answers it for any report artifact that no longer matches its model. Before
   * 2026-10-14 these routes turned it into a failure reading `Request failed with status code 409`.
   */
  describe('a stale artifact on every report route', () => {
    const STALE = { response: { status: 409, data: { error: 'artifact_unreadable', detail: 'Written by an older schema.' } } }

    it.each([
      ['run-summary', getRunSummary],
      ['portfolio', getPortfolio],
      ['aggregated-portfolio', getAggregatedPortfolio],
      ['pending-orders', getPendingOrders],
      ['order-history', getOrderHistory],
      ['header', getRunHeader],
      ['broker', getBroker],
      ['trade-history', getTradeHistory],
      ['scenario-details', getScenarioDetails],
      ['signal', getSignal],
    ] as const)('reads a 409 on %s as unreadable, with the backend sentence', async (_route, get) => {
      mockGet.mockRejectedValue(STALE)
      const answer = get('20260615_130000')
      await expect(answer).rejects.toBeInstanceOf(ArtifactUnreadableError)
      await expect(answer).rejects.toThrow('Written by an older schema.')
    })
  })

  /** The signal sources a run read (viewer#66): asked by the run, and an absence carried with its cause. */
  describe('getSignal', () => {
    it('calls the signal endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: { run_id: '20260615_130000', units: [] } })
      expect(await getSignal('20260615_130000')).toEqual({ run_id: '20260615_130000', units: [] })
      expect(mockGet).toHaveBeenCalledWith('/reports/runs/20260615_130000/signal')
    })

    it('carries a missing signal summary as an absence with its cause', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: { error: 'artifact_not_produced', detail: 'Not written' } } })
      expect(await getSignal('20260615_130000')).toEqual({ absent: true, cause: 'artifact_not_produced', detail: 'Not written' })
    })
  })

  describe('getRunConfig', () => {
    it('calls the config endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: runConfigFixture })
      const result = await getRunConfig(runConfigFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(`/reports/runs/${runConfigFixture.run_id}/config`)
      if (isAbsent(result)) throw new Error(`expected a section, got ${result.cause}`)
      expect(result.config_snapshot).toBe(runConfigFixture.config_snapshot)
    })

    it('names config_snapshot_missing on a run older than the config store', async () => {
      mockGet.mockRejectedValue({
        response: { status: 404, data: { error: 'config_snapshot_missing' } },
      })
      const result = await getRunConfig('20260101_000000_aaaaaaaa')
      expect(result).toEqual({ absent: true, cause: 'config_snapshot_missing', detail: '' })
    })

    it('raises when the backend does not know the run our index named', async () => {
      mockGet.mockRejectedValue({
        response: { status: 404, data: { error: 'run_not_found' } },
      })
      await expect(getRunConfig('20260101_000000_aaaaaaaa'))
        .rejects.toBeInstanceOf(RunNotFoundError)
    })

    // the two are told apart by the BODY, so a 404 without one is treated as the safe case
    // an absence with no code is still an absence — never the disagreement run_not_found means
    it('treats an unlabelled 404 as an absence rather than as a disagreement', async () => {
      mockGet.mockRejectedValue({ response: { status: 404, data: {} } })
      const result = await getRunConfig('20260101_000000_aaaaaaaa')
      expect(result).toEqual({ absent: true, cause: 'unknown', detail: '' })
    })

    it('checks the body names the run that was asked for', async () => {
      mockGet.mockResolvedValue({ data: { ...runConfigFixture, run_id: '20260615_999999' } })
      await expect(getRunConfig('20260615_130000')).rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })

  describe('getTradeHistory', () => {
    it('calls the trade-history endpoint with the run id in the path', async () => {
      mockGet.mockResolvedValue({ data: tradeHistoryFixture })
      const result = await getTradeHistory(tradeHistoryFixture.run_id)
      expect(mockGet).toHaveBeenCalledWith(
        `/reports/runs/${tradeHistoryFixture.run_id}/trade-history`
      )
      if (isAbsent(result)) throw new Error(`expected a section, got ${result.cause}`)
      expect(result.trades.length).toBeGreaterThan(0)
    })

    it('carries the cause where a run closed no position', async () => {
      mockGet.mockRejectedValue({
        response: { status: 404, data: { error: 'artifact_not_produced', detail: 'nothing to put in it' } },
      })
      const result = await getTradeHistory('20260615_130000')
      expect(result).toEqual({
        absent: true, cause: 'artifact_not_produced', detail: 'nothing to put in it',
      })
    })

    it('checks the body names the run that was asked for', async () => {
      mockGet.mockResolvedValue({ data: { ...tradeHistoryFixture, run_id: '20260615_999999' } })
      await expect(getTradeHistory('20260615_130000')).rejects.toBeInstanceOf(RunIdMismatchError)
    })
  })
})
