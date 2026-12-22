import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { useRunReportsLoading } from '@/composables/use_run_reports_loading'
import { MAIN_LINK, emptyLink, useContextStore } from '@/stores/context_store'
import { useDockStore } from '@/stores/dock_store'
import { useFramePlayerStore } from '@/stores/frame_player_store'
import { useRunsStore } from '@/stores/runs_store'
import { useRunReportsStore } from '@/stores/run_reports_store'
import { RUN_BUNDLE } from '@/panel_kinds'
import stateFramesFixture from './fixtures/state_frames_ended.json'
import * as apiClient from '@/api/api_client'
import type { SectionAbsence } from '@/types/api/absence_types'
import type { BrokerTruthRow, RunInfo } from '@/types/api/report_types'
import type { RecordedStream, StateFramesLatest } from '@/types/api/state_frame_types'

const ABSENT: SectionAbsence = { absent: true, cause: 'artifact_not_produced', detail: '' }

vi.mock('@/api/api_client', () => ({
  getRunHeader: vi.fn(async () => ABSENT),
  getWarningsErrors: vi.fn(async () => ABSENT),
  getPortfolio: vi.fn(async () => ABSENT),
  getBroker: vi.fn(async () => ABSENT),
  getAggregatedPortfolio: vi.fn(async () => ABSENT),
  getPendingOrders: vi.fn(async () => ABSENT),
  getOrderHistory: vi.fn(async () => ABSENT),
  getBookingPeriods: vi.fn(async () => ABSENT),
  getTradeHistory: vi.fn(async () => ABSENT),
  getScenarioDetails: vi.fn(async () => ABSENT),
  getRunConfig: vi.fn(async () => ABSENT),
  getOrderEvents: vi.fn(async () => ABSENT),
  getLatestStateFrames: vi.fn(async () => ABSENT),
  getRecordedStreams: vi.fn(async () => ABSENT),
  getRecordedWindow: vi.fn(async () => ABSENT),
  getVenueReads: vi.fn(async () => ABSENT),
  getVenueAccount: vi.fn(async () => ABSENT),
  getRuns: vi.fn(async () => []),
  getRunSummary: vi.fn(async () => ABSENT),
}))

/** Only what the loader reads off an index row. */
function row(run_id: string, artifacts: string[], has_reports = true, stream_files: string[] = [], group = 'simulation'): RunInfo {
  return { run_id, artifacts, has_reports, stream_files, group } as RunInfo
}

/** The ended fixture, with each unit read as still recording. */
function recording(): StateFramesLatest {
  const ended = structuredClone(stateFramesFixture) as unknown as StateFramesLatest
  for (const unit of ended.units) {
    unit.recording = 'current'
    unit.outcome = null
  }
  return ended
}

/** The reader's choice, the way the context holds it once a run is picked or restored. */
function choose(id: string): void {
  const link = emptyLink()
  link.run = { id, units: [], position: null, window: null }
  useContextStore().restore({ [MAIN_LINK]: link })
}

function mountLoading(): void {
  mount(defineComponent({
    setup() {
      useRunReportsLoading()
      return () => null
    },
  }))
}

describe('useRunReportsLoading', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  /** The two pipelines write different sets, and asking for the difference produced a 404 each. */
  it('asks only for the sections the run lists, and for its header and configuration whatever it lists', async () => {
    useRunsStore().runs = [row('a', ['trade_history.json'])]
    choose('a')
    mountLoading()
    await flushPromises()
    expect(apiClient.getTradeHistory).toHaveBeenCalledWith('a')
    expect(apiClient.getScenarioDetails).not.toHaveBeenCalled()
    expect(apiClient.getRunHeader).toHaveBeenCalledWith('a')
    expect(apiClient.getRunConfig).toHaveBeenCalledWith('a')
  })

  /** The configuration is the run's source, not an artifact: a run without reports answers it too. */
  it('asks a run without reports for its header and its configuration alone', async () => {
    useRunsStore().runs = [row('a', [], false)]
    choose('a')
    mountLoading()
    await flushPromises()
    expect(apiClient.getRunHeader).toHaveBeenCalledWith('a')
    expect(apiClient.getRunConfig).toHaveBeenCalledWith('a')
    expect(apiClient.getTradeHistory).not.toHaveBeenCalled()
  })

  /** After a reload the id is back before the index is — the load waits for the run itself. */
  it('waits for the index before it asks for anything', async () => {
    choose('a')
    mountLoading()
    await flushPromises()
    expect(apiClient.getRunHeader).not.toHaveBeenCalled()
    useRunsStore().runs = [row('a', ['trade_history.json'])]
    await flushPromises()
    expect(apiClient.getRunHeader).toHaveBeenCalledWith('a')
  })

  it('asks again for the run chosen next', async () => {
    useRunsStore().runs = [row('a', ['trade_history.json']), row('b', ['trade_history.json'])]
    choose('a')
    mountLoading()
    await flushPromises()
    choose('b')
    await flushPromises()
    expect(apiClient.getTradeHistory).toHaveBeenLastCalledWith('b')
  })

  /** A session writes its state frames from its first pass, long before any report. */
  it('asks a session for its latest state frame whatever its reports, and a run without the stream not at all', async () => {
    useRunsStore().runs = [
      row('session', [], false, ['order_events.jsonl', 'state_frames.jsonl']),
      row('backtest', ['trade_history.json'], true, ['order_events.jsonl']),
    ]
    // the dock comes up with the app, before any choice is restored
    useDockStore()
    choose('session')
    mountLoading()
    await flushPromises()
    expect(apiClient.getLatestStateFrames).toHaveBeenCalledWith('session')

    choose('backtest')
    await flushPromises()
    expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(1)
  })

  /**
   * The venue's reads come from the WHOLE stream, so only a live session's is asked for: a backtest's
   * holds no read and can be the largest answer the API serves. Its account follows its artifacts.
   */
  it('asks a live session for what the venue said, and a backtest never for its whole stream', async () => {
    useRunsStore().runs = [
      row('session', ['venue_account.json'], true, ['order_events.jsonl'], 'autotrader'),
      row('backtest', ['trade_history.json'], true, ['order_events.jsonl'], 'simulation'),
    ]
    useDockStore()
    choose('session')
    mountLoading()
    await flushPromises()
    expect(apiClient.getVenueReads).toHaveBeenCalledWith('session')
    expect(apiClient.getVenueAccount).toHaveBeenCalledWith('session')

    choose('backtest')
    await flushPromises()
    expect(apiClient.getVenueReads).toHaveBeenCalledTimes(1)
    expect(apiClient.getVenueAccount).toHaveBeenCalledTimes(1)
  })

  describe('the check-in, asked again once a cadence', () => {
    // only the timers: the promise flushing between steps runs on setImmediate
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    /**
     * Once a cadence while the bundle is on show, and no longer once the session ended and wrote its
     * outcome — then its reports exist, and the index is asked so the bundle loads them.
     */
    it('asks once a cadence while on show, and stops once the session ended', async () => {
      vi.mocked(apiClient.getLatestStateFrames).mockResolvedValue(recording())
      useRunsStore().runs = [row('session', [], false, ['state_frames.jsonl'])]
      useDockStore().noteShown(RUN_BUNDLE, true)
      choose('session')
      mountLoading()
      await flushPromises()
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(60_000)
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(2)
      expect(useRunReportsStore().stateFrames?.units[0]?.recording).toBe('current')

      vi.mocked(apiClient.getLatestStateFrames).mockResolvedValue(
        stateFramesFixture as unknown as StateFramesLatest)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(3)
      expect(apiClient.getRuns).toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(180_000)
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(3)
    })

    /**
     * With the check-in, and only where the first ask found a read: a dry run against the real venue
     * writes none, and its stream would be asked every minute for nothing.
     */
    it('asks for the reads of the venue again with the check-in only where there were any', async () => {
      vi.mocked(apiClient.getLatestStateFrames).mockResolvedValue(recording())
      useRunsStore().runs = [row('session', [], false, ['order_events.jsonl', 'state_frames.jsonl'], 'autotrader')]
      useDockStore().noteShown(RUN_BUNDLE, true)
      choose('session')
      mountLoading()
      await flushPromises()
      expect(apiClient.getVenueReads).toHaveBeenCalledTimes(1)

      // the dry run: the answer holds no read, so it is not asked again
      await vi.advanceTimersByTimeAsync(60_000)
      expect(apiClient.getVenueReads).toHaveBeenCalledTimes(1)

      useRunReportsStore().venueReads = { reads: [{ seq: 1 } as BrokerTruthRow], key: ['scenario_name', 'seq'], truncated_tail: false }
      await vi.advanceTimersByTimeAsync(60_000)
      expect(apiClient.getVenueReads).toHaveBeenCalledTimes(2)
    })

    /** Nobody reads a section that is not on show; a panel behind another tab stays mounted. */
    it('asks nothing again while neither the bundle nor the section is on show', async () => {
      vi.mocked(apiClient.getLatestStateFrames).mockResolvedValue(recording())
      useRunsStore().runs = [row('session', [], false, ['state_frames.jsonl'])]
      choose('session')
      mountLoading()
      await flushPromises()
      await vi.advanceTimersByTimeAsync(180_000)
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(1)
    })

    /**
     * A session's frames over time follow it while it records: the timeline of a unit whose player
     * reads `current` is asked every two seconds while on show, and no longer once it does not.
     */
    it('asks the timeline of a recording unit every two seconds while on show, and stops once it ended', async () => {
      useRunsStore().runs = [row('session', [], false, ['state_frames.jsonl'])]
      useDockStore().noteShown(RUN_BUNDLE, true)
      choose('session')
      mountLoading()
      await flushPromises()
      const player = {
        runId: 'session', unit: 'unit', stream: null, recording: 'current', absence: null, error: null, loading: false,
        frames: [], cursor: null, playing: false, speed: 5,
      }
      useFramePlayerStore().players.set('unit', player)
      const refresh = vi.spyOn(useFramePlayerStore(), 'refresh').mockResolvedValue()
      await flushPromises()
      await vi.advanceTimersByTimeAsync(4_000)
      expect(refresh).toHaveBeenCalledTimes(2)

      useFramePlayerStore().playerOf('unit')!.recording = 'ended'
      await flushPromises()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(refresh).toHaveBeenCalledTimes(2)
    })

    /**
     * Its own timer asks in step with the writing, so the age it brings reads the same each time and
     * its frame lags the player's. A frame the timeline names brings it along, and restarts its wait.
     */
    it('asks the check-in when the timeline names a new frame, and waits a cadence from there', async () => {
      vi.mocked(apiClient.getLatestStateFrames).mockResolvedValue(recording())
      useRunsStore().runs = [row('session', [], false, ['state_frames.jsonl'])]
      useDockStore().noteShown(RUN_BUNDLE, true)
      choose('session')
      mountLoading()
      await flushPromises()
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(1)

      const players = useFramePlayerStore()
      players.players.set('unit', {
        runId: 'session', unit: 'unit', stream: { record_count: 5 } as RecordedStream, recording: 'current',
        absence: null, error: null, loading: false, frames: [], cursor: null, playing: false, speed: 5,
      })
      const refresh = vi.spyOn(players, 'refresh').mockResolvedValue()
      await flushPromises()

      // the same count: the timeline is asked and the check-in is not
      await vi.advanceTimersByTimeAsync(40_000)
      expect(refresh).toHaveBeenCalled()
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(1)

      refresh.mockImplementationOnce(async () => {
        players.playerOf('unit')!.stream!.record_count = 6
      })
      await vi.advanceTimersByTimeAsync(2_000)
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(2)

      // the first load's timer would have fired here; the new frame restarted it
      await vi.advanceTimersByTimeAsync(30_000)
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(30_000)
      expect(apiClient.getLatestStateFrames).toHaveBeenCalledTimes(3)
    })
  })
})
