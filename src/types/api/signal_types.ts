/**
 * The signal sources a run read — `GET /api/v1/reports/runs/{run_id}/signal`, their `signal`
 * document. One row per SOURCE, holding two planes the backend keeps apart on purpose: the source
 * (what the series could offer) and the decision basis (what the strategy did read, per scenario). A
 * gap the series holds can cost one run stale decisions and another none, so the two may disagree.
 * No figure here is a series; the signal overlay on the chart comes from elsewhere (testingide#584).
 * The response declares no row key; `scenario` on a usage is the unit's name, the join into every
 * other section.
 */
export interface SignalReport {
  run_id: string
  // empty where the run bound no signal source at all
  units: SignalSource[]
}

export interface SignalSource {
  source: string
  // `archive` — a finished series, analysed for continuity · `feed` — envelopes that arrived while a
  // session ran, with no continuity analysis; their vocabulary
  series_kind: string
  // three plain strings, empty where the producer did not stamp it — never "constant". `mixed` means
  // the series spans a change, and its scores are not comparable across it
  data_origin: string
  config_fingerprint: string
  // empty on an archive row: the archive's projection does not carry it, so it is unanswerable there
  prompt_version: string
  // the median distance between snapshots on an archive row, the producer's own interval on a feed
  cadence_seconds: number
  snapshot_count: number
  // bound the series; on a feed, what arrived during the session
  archive_start: string
  archive_end: string
  // a category with no gaps is left out; `{}` is NOT MEASURED — on a feed, not measurable
  gap_counts: Record<string, number>
  // a one-line verdict written for a reader, never to be parsed; `not verifiable` is a third state,
  // and empty where no verdict was stated
  sequence: string
  // why each producing pass ran; an open key set — `scheduled`, `boot`, `breaking`, `manual`, `external`
  trigger_reasons: Record<string, number>
  // envelopes with no reason at all, kept apart so a partly stamped series does not read as whole
  trigger_unknown: number
  usages: SignalUsage[]
  usage_count: number
}

/** One scenario's use of a source for one symbol: the decision basis. */
export interface SignalUsage {
  // the unit's name, the join into every other section
  scenario: string
  symbol: string
  window_start: string
  // empty where the scenario ended on a tick cap rather than on a date
  window_end: string
  // the share of the window no gap swallowed; null where there was nothing to measure against —
  // a feed, or a window without an end — never defaulted to a full coverage
  coverage_ratio: number | null
  // three classes that add up to the ticks the unit processed: a snapshot younger than the run's
  // staleness threshold, one that had aged out, and none at all (the head of a run, not a gap)
  fresh_ticks: number
  stale_ticks: number
  blind_ticks: number
  // fresh over the three together; 0.0 where the unit processed no tick
  fresh_ratio: number
  // availability stamps a producer moved backwards, refused at reading — the look-ahead guard
  availability_clamps: number
  max_clamp_correction_ms: number
}
