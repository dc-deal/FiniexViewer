import type { StrategyConfig } from '@/types/api/report_types'

/**
 * Reading a run configuration without rebuilding the backend's cascade.
 *
 * Two shapes arrive under one route. An autotrader profile carries `strategy_config` at the top;
 * a scenario set carries `global.strategy_config` plus a list of scenarios that may override it.
 * That difference is contained HERE rather than travelling through the components as a union.
 *
 * What this deliberately does NOT do is resolve an override. The cascade belongs to the backend —
 * documented there as 2 levels for `strategy_config` and `stress_test_config`, 3 for
 * `execution_config` and `trade_simulator_config` — and its merge depth is not visible in what we
 * receive. For the 3-level blocks the base layer lives in the backend's own app configuration and
 * is not in this document at all. Computing an effective value would be a second implementation of
 * someone else's rule, drifting silently the moment they change it.
 *
 * That an override EXISTS is readable. What it resolves to is not. So this reports the first.
 */

/** The blocks the backend documents as cascading from global into a scenario. */
const CASCADE_KEYS = [
  'strategy_config',
  'execution_config',
  'trade_simulator_config',
  'stress_test_config',
]

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/** True for a block that carries something — an empty object is an inherited block, not an override. */
function isFilled(value: unknown): boolean {
  const record = asRecord(value)
  return record !== null && Object.keys(record).length > 0
}

/**
 * The strategy at the top of the document: the profile's own on an AutoTrader session, the set's
 * `global` on a simulation — of its base, for a stress variant. Null where neither is present — an
 * older document, or a shape we do not know, and then only the tree can speak for it.
 */
export function strategyOf(config: Record<string, unknown>): StrategyConfig | null {
  const direct = asRecord(config['strategy_config'])
  const global = asRecord(asRecord(scenarioSetOf(config)['global'])?.['strategy_config'])
  const found = isFilled(direct) ? direct : (isFilled(global) ? global : null)
  if (!found) return null
  return {
    decision_logic_type: String(found['decision_logic_type'] ?? ''),
    decision_logic_config: asRecord(found['decision_logic_config']) ?? {},
    worker_instances: (asRecord(found['worker_instances']) ?? {}) as Record<string, string>,
    workers: (asRecord(found['workers']) ?? {}) as Record<string, Record<string, unknown>>,
  }
}

/** One worker instance, its declared type and the parameters it was given. */
export interface WorkerRow {
  instance: string
  type: string
  parameters: Record<string, unknown>
}

/**
 * The workers as one list. `worker_instances` says which type an instance is and `workers` says
 * what it was tuned with — two maps over the same keys, and a reader shown them apart has to join
 * them by hand. An instance named in either map appears, so neither half can hide the other.
 */
export function workersOf(strategy: StrategyConfig): WorkerRow[] {
  const names = [...new Set([
    ...Object.keys(strategy.worker_instances),
    ...Object.keys(strategy.workers),
  ])]
  return names.map(instance => ({
    instance,
    type: strategy.worker_instances[instance] ?? '',
    parameters: strategy.workers[instance] ?? {},
  }))
}

/** A scenario that carries its own version of at least one cascading block. */
export interface ScenarioOverride {
  /** What the document calls it, or null where it names itself not at all. Never an ordinal. */
  name: string | null
  keys: string[]
}

/**
 * What a scenario calls itself, under either spelling the archive holds.
 *
 * Both are permanent, and the backend states that rather than us inferring it —
 * `api_contract_log.md:287`, under *Version 12 — 2026-09-28*: *"a configuration recorded from this
 * version on names a scenario `scenario_name` and a profile `profile_name`. A run recorded before
 * keeps the snapshot it recorded."* The entry immediately after draws the contrast: the
 * booking-period rename WAS migrated into the stored runs, *"the one rename here that reaches
 * back"*. This one deliberately does not, so a stored config keeps its spelling for good.
 *
 * Reading both is therefore MIRRORING an artifact's own values, not a compatibility layer over two
 * contract versions: the response shape is one, and what differs is inside the
 * opaque document it carries.
 *
 * Measured 2026-10-05 over all 48 stored runs, agreeing with their date to the day:
 * `scenario_name` on 363 of 420 scenario objects — every run from 2026-09-29 on — and `name` on the
 * other 57, every run up to 2026-09-27. Never both, never neither.
 *
 * Null where neither is there. Deliberately NOT an ordinal: the previous reading fell back to the
 * drawing position and printed an invented counter on 363 of 420 scenarios — `#10` where the
 * document says `EURGBP_balanced_10`.
 */
function scenarioName(scenario: Record<string, unknown>): string | null {
  const named = scenario['scenario_name'] ?? scenario['name']
  return typeof named === 'string' && named !== '' ? named : null
}

/**
 * Which scenarios override which blocks. Reads presence only: a non-empty block on a scenario is
 * an override, an empty one is inheritance. What the override resolves to is the backend's answer,
 * not ours.
 */
export function scenarioOverrides(config: Record<string, unknown>): ScenarioOverride[] {
  const scenarios = scenarioSetOf(config)['scenarios']
  if (!Array.isArray(scenarios)) return []
  return scenarios.flatMap((entry) => {
    const scenario = asRecord(entry)
    if (!scenario) return []
    const keys = CASCADE_KEYS.filter(key => isFilled(scenario[key]))
    if (!keys.length) return []
    return [{ name: scenarioName(scenario), keys }]
  })
}

/** How many scenarios the set declares — the denominator the override count is read against. */
export function scenarioCount(config: Record<string, unknown>): number {
  const scenarios = scenarioSetOf(config)['scenarios']
  return Array.isArray(scenarios) ? scenarios.length : 0
}

/**
 * The scenario set a configuration document holds (contract 73, their `config` document, *A stress
 * variant is served with its base*): the document itself, or for a stress variant the base it names,
 * served whole under `base_scenario_set_content` — its `global` and its `scenarios` stand there, not
 * at the top. Read here once, so the strategy, the workers and the scenarios never miss it.
 */
export function scenarioSetOf(config: Record<string, unknown>): Record<string, unknown> {
  return asRecord(config['base_scenario_set_content']) ?? config
}

/**
 * The scenario set a stress variant names as its base — `base_scenario_set`, a file name — or null
 * for every other document. Their keys tell a variant apart; `run_kind` does not.
 */
export function stressVariantBase(config: Record<string, unknown>): string | null {
  if (config['variant_kind'] !== 'stress_variant') return null
  const base = config['base_scenario_set']
  return typeof base === 'string' && base !== '' ? base : null
}

/** One value that differs between two configurations, by its path — absent on the side that lacks it. */
export interface ConfigChange {
  path: string
  before: unknown
  after: unknown
}

/** Every leaf of a document by its dotted path; a list is one leaf, compared as a whole. */
function leaves(value: unknown, prefix: string, into: Map<string, unknown>): Map<string, unknown> {
  const record = asRecord(value)
  if (!record) {
    if (prefix) into.set(prefix, value)
    return into
  }
  for (const [key, inner] of Object.entries(record)) leaves(inner, prefix ? `${prefix}.${key}` : key, into)
  return into
}

/**
 * The values that differ between the configuration a session ran with and the one before it — the
 * ONE comparison this repository makes between two answers, and by instruction rather than by
 * choice: their `config` document, *Comparing two sessions of a deployment*, says to fetch both
 * bodies and compare them, *"For `strategy_changed` that is the answer."* Equality of served values
 * and nothing more; nothing is resolved, merged or ranked.
 *
 * What it cannot see is said where it is shown: a default merged in under the file or a start
 * option changes the session without changing the file. testingide#615 serves `config_changes` on
 * the session row, read from the rendered profile, which sees both — and replaces this.
 */
export function configChanges(before: Record<string, unknown>, after: Record<string, unknown>): ConfigChange[] {
  const old = leaves(before, '', new Map())
  const now = leaves(after, '', new Map())
  const paths = [...new Set([...now.keys(), ...old.keys()])]
  return paths
    .filter(path => JSON.stringify(old.get(path)) !== JSON.stringify(now.get(path)))
    .map(path => ({ path, before: old.get(path), after: now.get(path) }))
}
