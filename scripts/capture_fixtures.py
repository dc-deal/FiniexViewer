"""Re-capture the test fixtures from the running backend through the dev proxy.

Same inputs as the existing captures, so a diff shows only what the contract changed. Run it from
the project root with the dev container up:

    python scripts/capture_fixtures.py --dry     # what would move, nothing written
    python scripts/capture_fixtures.py

It exists because the contract moved through seven versions in five days, and each time the mirror,
the fixtures and EXPECTED_CONTRACT have to move together — the mirror follows the current contract
and no other. Doing that by hand once is fine; doing it by hand seven times is how one capture is
forgotten and a test then asserts against a shape the backend no longer serves.

The three ids below are the captures' SOURCE runs and are deliberately constants: a fixture whose
source changes on every capture is a fixture whose diff says nothing.

**An id is a pointer to something that is allowed to disappear.** This project is in alpha: runs are
regenerated, and a breaking change takes the ledger and the whole run history with it. So beside
each pin stands what QUALIFIES it, as code rather than prose — a comment saying why a run was chosen
rots unread, and a check that runs every time does not. Three consequences:

  - the pin is still a pin. Nothing is ever substituted silently, because that is what would make
    the fixture diff meaningless.
  - a pin that is GONE stops the capture dead and prints the stored runs that satisfy the same
    requirements, so replacing it is a one-line edit rather than an afternoon of measuring.
  - where nothing satisfies them, the request to FiniexTestingIDE is printed ready to send, as
    OBSERVED, NEEDED and IMPACT — because by then the archive genuinely cannot answer and asking is
    the only move left.

Nothing is written unless EVERY target answered. A half-capture — two list fixtures refreshed beside
fourteen stale ones, with a manifest claiming today's date — reads as a whole one and is worse than
no capture at all.

**The fixtures are public, and the archive they come from is not.** A stored run can carry a name its
owner keeps private, and a session on a real account carries that account's balances and the venue's
order ids. So every body passes `neutral()` before it is written: the names through `FIXTURE_RENAME`,
read from the real environment or `.env.local` as `old=new,old=new` in that order, because a versioned
file listing what to hide would publish it; the balances and the venue's ids by their shape. Nothing a
test reads changes: one id stays one id, and only what it said about the account is gone.

Not to be confused with `classify_runs.py`, which asks the opposite question: which viewer SITUATION
each stored run produces, over the whole archive, for the smoke protocol's case catalogue. This one
asks only whether ONE pinned run still qualifies as the fixture source, and searches only when it
does not.
"""
import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'http://localhost:5173/api/v1'

# The simulation source, chosen 2026-10-08: the only run that satisfies all NINE requirements
# below at once. It comes from FiniexTestingIDE's committed set `report_coverage_reference`, built
# for exactly this purpose — so the fixture source is REPRODUCIBLE rather than a pointer to
# something that can vanish with the next archive wipe. Measured: four order statuses with 35
# refusals, two account currencies, `close_type` full AND partial with `position_closes` up to 3,
# a scenario absent with its error, `run_outcome: failed`.
#
# Re-pinned 2026-10-13 to the fixture catalog's `report_coverage` entry, produced again after a
# warmup change on their side with no contract change — the id FiniexTestingIDE named in its
# announcement. The catalog reproduces the case rather than replacing it.
#
# Re-pinned 2026-10-22 to the same entry's production of 2026-10-18, the id FiniexTestingIDE named:
# it lists seven warning rows where the earlier one listed five, an accepted move.
#
# Re-pinned 2026-11-08 to the catalog produced again under contract 51, the id FiniexTestingIDE named.
#
# Re-pinned 2026-11-10 to the catalog produced again under contract 52, the id FiniexTestingIDE named.
#
# Re-pinned 2026-11-12 to the catalog produced again after three changes to the backtest's realism
# (still contract 53), the id FiniexTestingIDE named; no money figure and no count moved.
#
# Re-pinned 2026-11-16 to the catalog produced again under contract 56, the id FiniexTestingIDE named;
# no figure moved, and its row counts 6 units, 1 failed, 5 succeeded.
#
# Re-pinned the same day to the catalog under contract 57, the backtest's timeline, the id
# FiniexTestingIDE named: EUR net P&L 3.74 -> 3.95, USD -23.30 -> -23.27, its drawdown 43.30 -> 43.21 —
# a fill at its due time instead of the next tick.
#
# Re-pinned 2026-11-19 to the catalog produced again under contract 58, the session's timeline, the id
# FiniexTestingIDE named; a backtest, so no figure moved.
#
# Re-pinned 2026-11-20 to the catalog produced again under contract 59, how a run's data was converted
# and stamped, the id FiniexTestingIDE named; no figure moved.
#
# Re-pinned the same day to the catalog produced again under contract 60, whose data the archive holds,
# the id FiniexTestingIDE named; no figure moved.
#
# Re-pinned 2026-11-26 to the catalog produced again under contract 68, the id FiniexTestingIDE named:
# no figure moved, and every unit now carries its five drawdown periods, one of them still open.
#
# Re-pinned 2026-12-31 to the catalog produced again under contract 84, the id FiniexTestingIDE named: no
# money figure and no count of a trade or an order moved; one warning more, "BROKER SPEC OLD", a fact
# about the day of production.
RUN = '20261230_094501_23540579'

# The AutoTrader configuration fixture, and nothing else. Chosen for the RICHEST shape of the two
# served under `config`: a real-venue profile carries `dry_run`, `execution` and `safety` beside
# the strategy, where a mock session's profile has ten keys to its twelve.
LIVE_RUN = '20261007_152959_0275a107'

# The ledger fixtures. Produced by FiniexTestingIDE on 2026-10-08 on request, and verified here
# against all six properties `tests/api_contract.test.ts` asserts: four sessions, an advisory
# (`strategy_stands 2 · operation_stands 2`), one session with `strategy_changed` and another with
# `operation_changed`, eight periods over eight distinct opens — five replay days rather than five
# replays of one window, which is what makes the timeline's geometry testable at all.
#
# It also carries `unfinished: 1` — a fifth session killed before its close, so it has a run header
# and no ledger row. That shape had NO captured case and the contract test says so in its own
# comment; the capture closes it.
#
# Reproducible: `python python/experiments/generate_demo_deployment/generate_demo_deployment.py` on
# their side, about four minutes, and each run adds two NEW histories rather than replacing these.
#
# Re-pinned 2026-10-13 to the catalog's `demo_deployment` entry, produced again with `RUN` above:
# the main history, whose last session is again killed before its close.
#
# Re-pinned 2026-11-08 to the catalog produced again under contract 51: the main history, its last
# session again killed before its close, so it shows what contracts 50 and 51 serve.
#
# Re-pinned 2026-11-10 to the catalog produced again under contract 52: the main history, as before.
#
# Re-pinned 2026-11-12 to the next production: the main history, as before. Its first session carries
# an empty `config_id`, a fault FiniexTestingIDE named on their side; nothing here keys on it.
#
# Re-pinned 2026-11-16 to the production under contract 56, and the same day under 57: the main
# history, as before; sessions are not driven by the backtest's timeline, and no figure moved.
#
# Re-pinned 2026-11-19 to the production under contract 58, the session's timeline: the main history,
# as before; 23.04 -> 22.30 USD net over the same 4 trades, as FiniexTestingIDE named.
#
# Re-pinned 2026-11-20 to the production under contract 59: the main history, as before; no figure moved.
# Re-pinned the same day to the production under contract 60: the main history, as before; no figure moved.
# Re-pinned 2026-11-26 to the production under contract 68: the main history, as before; no figure moved,
# and every session with figures recorded its five drawdown periods.
# Re-pinned 2026-12-30 to the catalog produced again under contract 84, the id FiniexTestingIDE named;
# no money figure and no count of a trade or an order moved.
DEPLOY = 'deploy_20261230_094543_a847990d'

# The sweep the ranking fixtures come from: a stored search of several combinations, every one of
# them usable, ranked by an objective the sweep DECLARED — the case the Sweeps panel has to get
# right. The preflight below checks exactly that; any sweep it accepts can replace this one.
# Re-pinned 2026-10-31 to the catalog's `sweep` entry, produced again on contract 46: a logic on own
# levels, ranked by `net_pnl`, every row's `expectancy` null.
#
# Re-pinned 2026-11-08 to the catalog produced again under contract 51, the id FiniexTestingIDE named:
# the same production its golden sample freezes, which never changes what the runs recorded.
#
# Re-pinned 2026-11-10 to the catalog produced again under contract 52, the id FiniexTestingIDE named.
#
# Re-pinned 2026-11-12 to the next production, the id FiniexTestingIDE named: no figure moved, its
# strategy runs as version 1.7.0 and its runs carry a new `rendered_config_id`.
#
# Re-pinned 2026-11-16 to the production under contract 56, the id FiniexTestingIDE named: no figure
# moved; its row names its best combination in USD, and every combination its end equity.
#
# Re-pinned the same day to the production under contract 57, the id FiniexTestingIDE named: all nine
# combinations moved with a fill at its due time — sl_mult 0.8 · tp_mult 1.5 459 -> 555 trades — and
# sl_mult 1.5 · tp_mult 1.5 is still the best in USD, at -43.14.
#
# Re-pinned 2026-11-19 to the production under contract 58, the id FiniexTestingIDE named; backtests,
# so no figure moved.
#
# Re-pinned 2026-11-20 to the production under contract 59, the id FiniexTestingIDE named; no figure
# moved, and its combinations name the server clock rules their tick files were converted with.
#
# Re-pinned the same day to the production under contract 60, the id FiniexTestingIDE named; no figure
# moved.
#
# Re-pinned 2026-11-26 to the production under contract 68, the id FiniexTestingIDE named; no figure
# moved.
# Re-pinned 2026-12-30 to the catalog produced again under contract 84, the id FiniexTestingIDE named;
# no money figure and no count of a trade or an order moved.
SWEEP = 'sweep_20261230_095458_a58013a7'

# The run header written from a tree with uncommitted changes, whose `changes` is a SAMPLE shorter
# than its `uncommitted_count` - the case a panel gets wrong by counting the list. The catalog runs
# are produced from clean trees now, so it has a pin of its own: the earlier simulation pin, 65
# uncommitted changes against a sample of 20. Any header that is dirty with a short sample can
# replace it; the check below the fetch says whether this one still qualifies.
DIRTY_RUN = '20261012_205715_c3b41fff'

# The latest state frame of a session, in the two states a stored run can hold for good. ENDED: the
# fixture catalog's `state_frames_session`, produced for this repository on 2026-10-22 and
# reproducible on their side - a mock session run to its regular end, its outcome written, one
# position open in its last frame. STOPPED: a dry run on the live feed killed mid-run, whose last
# frame is the one its strategy wrote when it sent an order - not reproducible, a live market cannot
# be replayed, so it stays as it is. A running session cannot be pinned: it ends.
# Re-pinned 2026-11-12 to `state_frames_session` produced again under contract 55, the id
# FiniexTestingIDE named; the same session, 344 frames, no indicator series.
# Re-pinned 2026-11-16 to its production under contract 56, and the same day under 57, the id
# FiniexTestingIDE named; a session, so no figure moved.
# Re-pinned 2026-11-19 to its production under contract 58, the session's timeline, the id
# FiniexTestingIDE named; its figures unchanged, as they said.
# Re-pinned 2026-11-20 to its production under contract 59, the id FiniexTestingIDE named, and the same
# day under 60.
# Re-pinned 2026-11-26 to its production under contract 68, the id FiniexTestingIDE named: its frames
# carry the account's drawdown, all but the first, which comes before the first valuation.
# Re-pinned 2026-12-30 to the production under contract 84, the id FiniexTestingIDE named.
STATE_ENDED_RUN = '20261230_095128_2664f01e'
STATE_STOPPED_RUN = '20261022_123713_e059d354'

# What a drawing worker records over time (contract 55): the fixture catalog's
# `indicator_series_session`, a mock session whose workers draw every kind of indicator pane - on
# the candles and in panes of their own, one worker on two timeframes - beside its state frames.
# Re-pinned 2026-11-16 to its production under contract 56, and the same day under 57, the id
# FiniexTestingIDE named.
# Re-pinned 2026-11-19 to its production under contract 58, the id FiniexTestingIDE named.
# Re-pinned 2026-11-20 to its production under contract 59, the id FiniexTestingIDE named, and the same
# day under 60.
# Re-pinned 2026-11-26 to its production under contract 68, the id FiniexTestingIDE named.
# Re-pinned 2026-12-30 to the production under contract 84, the id FiniexTestingIDE named.
SERIES_RUN = '20261230_095244_ad3fa8d0'

# The signal sources a run read (viewer#66): the fixture catalog's `signal_feed`, a backtest with a
# signal worker whose sources and tick feeds are disturbed by planned outages — two sources, gaps,
# stale ticks and a producer configuration that changed within the series, the cases the section has
# to get right. The pinned run above reads no source, so it serves an empty list. Pinned 2026-12-22
# to its production under contract 68, the id FiniexTestingIDE named as a golden sample.
# Re-pinned 2026-12-30 to the catalog produced again under contract 84, the id FiniexTestingIDE named;
# no money figure and no count of a trade or an order moved.
SIGNAL_RUN = '20261230_095431_abe2ef0e'

TARGETS = [
    ('runs_list.json', 'reports/runs'),
    # The record a run writes BEFORE anything else, of the simulation run, so it describes the
    # same run as the sections beside it - and, from a tree that was dirty, the sample case.
    ('run_header.json', f'reports/runs/{RUN}/header'),
    ('run_header_dirty.json', f'reports/runs/{DIRTY_RUN}/header'),
    ('state_frames_ended.json', f'reports/runs/{STATE_ENDED_RUN}/state-frames/latest'),
    ('state_frames_stopped.json', f'reports/runs/{STATE_STOPPED_RUN}/state-frames/latest'),
    ('run_summary.json', f'reports/runs/{RUN}/run-summary'),
    ('portfolio.json', f'reports/runs/{RUN}/portfolio'),
    ('run_booking_periods.json', f'reports/runs/{RUN}/booking-periods'),
    ('trade_history.json', f'reports/runs/{RUN}/trade-history'),
    ('scenario_details.json', f'reports/runs/{RUN}/scenario-details'),
    ('warnings_errors.json', f'reports/runs/{RUN}/warnings-errors'),
    ('broker.json', f'reports/runs/{RUN}/broker'),
    ('signal.json', f'reports/runs/{SIGNAL_RUN}/signal'),
    ('aggregated_portfolio.json', f'reports/runs/{RUN}/aggregated-portfolio'),
    ('pending_orders.json', f'reports/runs/{RUN}/pending-orders'),
    ('order_history.json', f'reports/runs/{RUN}/order-history'),
    # NARROWED, because that is what the panel asks for: one position's steps. The partial
    # close is the richest position in the capture - 12 events across 4 orders, so the three
    # levels (position, order, step) all have something to show.
    ('order_events.json',
     f'reports/runs/{RUN}/order-events'
     '?scenario_name=EURGBP_partial_close&order_id=pos_eurgbp_1'),
    # UNNARROWED and from the live run, because `broker_truth` exists nowhere else: a backtest
    # has no venue to ask, and a narrowed request carries none by design. It is also the only
    # capture holding the live-only event types `cancel_deferred` and `cancel_requested`.
    ('order_events_live.json', f'reports/runs/{LIVE_RUN}/order-events'),
    # what the venue held at the live run's start and end, its balances neutralised like every other
    ('venue_account.json', f'reports/runs/{LIVE_RUN}/venue-account'),
    ('run_config_simulation.json', f'reports/runs/{RUN}/config'),
    ('run_config_live.json', f'reports/runs/{LIVE_RUN}/config'),
    ('deployments_list.json', 'deployments'),
    ('deployment_detail.json', f'deployments/{DEPLOY}'),
    ('deployment_booking_periods.json', f'deployments/{DEPLOY}/booking-periods'),
    # the third plane: every parameter search, and one of them ranked by its own objective
    ('sweeps_list.json', 'sweeps'),
    ('sweep_detail.json', f'sweeps/{SWEEP}'),
    # A READING, not a record: its figures are whatever the machine held at capture time, so a
    # re-capture moves them every time. Nothing asserts a figure, only the shape and the rules
    # the answer states about itself.
    ('machine_resources.json', 'machine-resources'),
    # A READING as well: its clock moves with every capture. Only its identity fields are asserted.
    ('health.json', 'health'),
    # A READING as well: what runs on the machine at capture time — the server's own row at least.
    # Tests build the other rows from it; nothing asserts which activities happened to run.
    ('activities.json', 'activities'),
    # The two markets the fixture run traded, for the run chart. A READING as well: the archive
    # grows, so `end` moves with every capture and nothing asserts it.
    # the server's timeframes with their lengths — what the run chart orders and picks them by
    ('timeframes.json', 'timeframes'),
    # what every check id a warning names means, its title and its sentence
    ('validation_checks.json', 'validation-checks'),
    # the documentation the server carries: its index, and an answer of its search
    ('docs_index.json', 'docs'),
    ('docs_search.json', 'docs/search?q=expectancy'),
    # what each served field is called and means, and the glossary behind the words on screen
    ('fields.json', 'fields'),
    ('docs_terms.json', 'docs/terms'),
    ('coverage_mt5_EURGBP.json', 'brokers/mt5/symbols/EURGBP/coverage'),
    ('coverage_kraken_spot_ETHUSD.json', 'brokers/kraken_spot/symbols/ETHUSD/coverage'),
]

# Documents of that index, which are served as markdown and not as JSON: the one the answer above
# leads to, one whose links lead to headings of its own, and one that both of them link to.
DOCUMENTS = [
    ('doc_run_summary.md', 'docs/run-summary'),
    ('doc_deployments.md', 'docs/deployments'),
    ('doc_nulls.md', 'docs/nulls'),
]

# The run chart's candles: M1 bars over exactly the span each unit of the fixture run processed
# (`first_tick_time` … `last_tick_time` in the scenario details just captured), one file per market.
# M1 because that is what the chart picks for these windows — the finest timeframe that draws the
# window in at most 2,000 bars — and only the spans, because a market's whole archive is gigabytes.
BAR_TIMEFRAME = 'M1'

# The artifacts the mock has to be able to answer for. A run missing one of these cannot be the
# simulation source at all, and the run index states them, so the first pass costs one request.
NEEDED_ARTIFACTS = {
    'run_summary.json', 'portfolio.json', 'booking_periods.json', 'trade_history.json',
    'scenario_details.json', 'warnings_errors.json', 'broker.json', 'aggregated_portfolio.json',
    'pending_orders.json', 'order_history.json',
}

OUT = os.path.join('tests', 'fixtures')
dry = '--dry' in sys.argv


def local_setting(key):
    """A setting from the real environment or else `.env.local`, which is gitignored; empty where neither has it."""
    if key in os.environ:
        return os.environ[key]
    if os.path.exists('.env.local'):
        with open('.env.local', encoding='utf-8') as handle:
            for line in handle:
                name, _, value = line.strip().partition('=')
                if name == key:
                    return value
    return ''


RENAMES = [
    (re.compile(re.escape(old), re.IGNORECASE), new)
    for old, _, new in (pair.partition('=') for pair in local_setting('FIXTURE_RENAME').split(',') if pair)
]

# What `venue_balances` reads in a fixture, whatever the account held: the venue account section
# renders it, and a real account's balances never stand in a public repository.
NEUTRAL_BALANCES = {'XETH': 1.0, 'ZUSD': 100.0}

# An order id as the venue writes it, `O4C5FL-5G6ZY-2MJ4DS`, in any string: a message can quote one.
VENUE_ID = re.compile(r'\b[A-Z0-9]{6}-[A-Z0-9]{5}-[A-Z0-9]{6}\b')
venue_ids = {}


def neutral_text(text):
    for word, new in RENAMES:
        text = word.sub(new, text)
    # numbered as they first appear, so one id stays one id across the fixtures
    return VENUE_ID.sub(
        lambda match: venue_ids.setdefault(match.group(), f'O{len(venue_ids) + 1:05d}-00000-000000'), text)


def neutral(value):
    """A response as it may stand in a public repository. Applied once to each body: its output matches `VENUE_ID`."""
    if isinstance(value, str):
        return neutral_text(value)
    if isinstance(value, list):
        return [neutral(item) for item in value]
    if isinstance(value, dict):
        return {
            neutral_text(key): NEUTRAL_BALANCES if key == 'venue_balances' and item else neutral(item)
            for key, item in value.items()
        }
    return value


def fetch(path):
    """(body, contract). Raises, because every caller here treats a failure as fatal."""
    with urllib.request.urlopen(f'{BASE}/{path}', timeout=60) as response:
        return json.loads(response.read().decode('utf-8')), response.headers.get('X-Api-Contract', '?')


def fetch_text(path):
    with urllib.request.urlopen(f'{BASE}/{path}', timeout=60) as response:
        return response.read().decode('utf-8')


def try_fetch(path):
    try:
        return fetch(path)[0]
    except Exception:                                            # noqa: BLE001 - absence is the answer
        return None


def measure(summary, warnings_errors, orders_body, trades_body, pending_body):
    """The properties a capture is CHOSEN for, from the five responses that carry them.

    Kept to things a test actually depends on. `spread` is the one that reads oddly and matters
    most: how many scenarios the most widely shared position id appears in, and how many of those
    produced a trade — `position_link.spec.ts` is built on exactly that constellation, because a
    link must be drawn where it leads somewhere and absent where it does not.
    """
    orders = (orders_body or {}).get('orders') or []
    trades = (trades_body or {}).get('trades') or []

    where = {}
    for order in orders:
        if order.get('order_id'):
            where.setdefault(order['order_id'], set()).add(order.get('scenario_name'))
    traded = {(t.get('scenario_name'), t.get('position_id')) for t in trades}
    spread = (0, 0)
    for position, scenarios in where.items():
        with_trade = sum(1 for s in scenarios if (s, position) in traded)
        if with_trade and len(scenarios) > spread[0]:
            spread = (len(scenarios), with_trade)

    return {
        'scenarios_absent': len((summary or {}).get('units_absent') or []),
        'errors': len((warnings_errors or {}).get('errors') or []),
        'warnings': len((warnings_errors or {}).get('warnings') or []),
        'orders': len(orders),
        'order_groups': len({o.get('scenario_name') for o in orders}),
        'trades': len(trades),
        'trade_groups': len({t.get('scenario_name') for t in trades}),
        'spread_scenarios': spread[0],
        'spread_traded': spread[1],
        'pending_units': len((pending_body or {}).get('units') or []),
    }


# What qualifies the simulation source, and WHO depends on each one. The consumer is named so a
# requirement can be retired with the test that needed it, rather than outliving it unnoticed.
REQUIREMENTS = [
    ('errors', 1, 'Warnings & Errors has an error to draw (smoke case 2)'),
    ('warnings', 1, 'the advisory tiers have a row'),
    ('scenarios_absent', 1, 'a scenario that produced nothing, with its reason (smoke case 3)'),
    ('order_groups', 3, 'the order list has groups to narrow (orders_panel, list_ranks.spec)'),
    ('trades', 2, 'the trade list has rows'),
    ('trade_groups', 2, 'the trade groups open and close (trade_groups.spec)'),
    ('spread_scenarios', 3, 'one position id appears in several scenarios'),
    ('spread_traded', 2, 'and only SOME of them produced a trade (position_link.spec)'),
    ('pending_units', 1, 'a scenario funnel stands over the orders (orders_panel)'),
]


def unmet(properties):
    return [(key, floor, why) for key, floor, why in REQUIREMENTS if properties.get(key, 0) < floor]


def measure_run(run_id):
    """Everything `measure` needs for one run, as five requests. Used only when searching."""
    return run_id, measure(
        try_fetch(f'reports/runs/{run_id}/run-summary'),
        try_fetch(f'reports/runs/{run_id}/warnings-errors'),
        try_fetch(f'reports/runs/{run_id}/order-history'),
        try_fetch(f'reports/runs/{run_id}/trade-history'),
        try_fetch(f'reports/runs/{run_id}/pending-orders'),
    )


COLUMNS = [
    ('errors', 'errs'), ('warnings', 'warns'), ('scenarios_absent', 'absent'),
    ('order_groups', 'ordgrps'), ('trades', 'trades'), ('trade_groups', 'trdgrps'),
    ('spread_scenarios', 'spread'), ('spread_traded', 'traded'), ('pending_units', 'pending'),
]


def report_candidates(index):
    """Which stored runs could replace the simulation pin. Only reached when the pin is gone."""
    shortlist = [row['run_id'] for row in index.get('runs') or []
                 if row.get('group') == 'simulation'
                 and NEEDED_ARTIFACTS <= set(row.get('artifacts') or [])]
    print(f'  searching {len(shortlist)} simulation runs that carry every needed artifact')
    with ThreadPoolExecutor(max_workers=6) as pool:
        measured = list(pool.map(measure_run, shortlist))

    qualified = [(run_id, props) for run_id, props in measured if not unmet(props)]
    if not qualified:
        print()
        print('  NOTHING in the index satisfies this capture. The archive cannot answer, so this is')
        print('  a request for a RUN rather than a defect. Ready to send:')
        print()
        print(f'    OBSERVED: {len(shortlist)} stored simulation runs carry every report artifact,')
        print('    and none of them satisfies the requirements below.')
        print('    NEEDED: one simulation run, and each line says what depends on it:')
        for key, floor, why in REQUIREMENTS:
            print(f'      {key:18} >= {floor}   {why}')
        print('    IMPACT: the viewer replays its whole test corpus from ONE captured run, so the')
        print('    browser tier has nothing coherent to answer from until such a run exists.')
        return

    print()
    print('  these stored runs satisfy the same requirements:')
    print('  ' + 'run'.ljust(26) + ' '.join(label.rjust(8) for _, label in COLUMNS))
    for run_id, props in sorted(qualified):
        print('  ' + run_id.ljust(26) + ' '.join(str(props[key]).rjust(8) for key, _ in COLUMNS))
    print()
    print('  set RUN to one of these and run again. Nothing was written.')


def old_fixture(name):
    target = os.path.join(OUT, name)
    if not os.path.exists(target):
        return None
    with open(target, encoding='utf-8') as handle:
        return json.load(handle)


# ---- preflight: the pins have to be there before anything is fetched, let alone written ----

try:
    index, _ = fetch('reports/runs')
except Exception as error:                                       # noqa: BLE001 - report, never mask
    sys.exit(f'run index unreachable: {error}')

known = {row['run_id'] for row in index.get('runs') or []}
if RUN not in known:
    print(f'pinned RUN {RUN} is ABSENT from the index.')
    report_candidates(index)
    sys.exit(1)
if DIRTY_RUN not in known:
    sys.exit(f'pinned DIRTY_RUN {DIRTY_RUN} is ABSENT from the index. It supplies the header of a '
             'dirty tree only; any run whose header is dirty with a sample shorter than its count can '
             'replace it.')
for pin, role in ((STATE_ENDED_RUN, 'an ended session'), (STATE_STOPPED_RUN, 'a session whose recording stopped')):
    if pin not in known:
        sys.exit(f'pinned {pin} is ABSENT from the index. It supplies the latest state frame of {role}; '
                 'any session whose run list row reads the same `recording` can replace it.')
if LIVE_RUN not in known:
    sys.exit(f'pinned LIVE_RUN {LIVE_RUN} is ABSENT from the index. It supplies the AutoTrader '
             'configuration fixture only; any autotrader run serving `config` can replace it.')

deployments = try_fetch('deployments') or {}
if DEPLOY not in {row.get('deployment_id') for row in deployments.get('deployments') or []}:
    sys.exit(f'pinned DEPLOY {DEPLOY} is ABSENT. It supplies the ledger fixtures; any deployment '
             'serving `booking-periods` can replace it.')

sweeps = try_fetch('sweeps') or {}
pinned_sweep = next((row for row in sweeps.get('sweeps') or [] if row.get('sweep_id') == SWEEP), None)
if pinned_sweep is None:
    sys.exit(f'pinned SWEEP {SWEEP} is ABSENT. It supplies the ranking fixtures; any sweep of several '
             'combinations, all of them ok, with a declared objective can replace it.')
if pinned_sweep['run_count'] < 2 or pinned_sweep['errored_run_count'] or not pinned_sweep['objective']:
    sys.exit(f'pinned SWEEP {SWEEP} no longer QUALIFIES: run_count {pinned_sweep["run_count"]}, '
             f'errored_run_count {pinned_sweep["errored_run_count"]}, objective {pinned_sweep["objective"]!r}.')

# ---- fetch everything, THEN write. A target that fails stops the whole capture. ----

bodies = {}
served = set()
failures = []
for name, path in TARGETS:
    try:
        body, contract = fetch(path)
    except Exception as error:                                   # noqa: BLE001 - report, never mask
        failures.append((name, path, error))
        continue
    bodies[name] = body
    served.add(contract)

documents = {}
for name, path in DOCUMENTS:
    try:
        documents[name] = fetch_text(path)
    except Exception as error:                                   # noqa: BLE001 - report, never mask
        failures.append((name, path, error))

markets = {}
for unit in bodies.get('scenario_details.json', {}).get('units', []):
    if not unit.get('first_tick_time') or not unit.get('last_tick_time'):
        continue
    key = (unit['data_broker_type'], unit['symbol'])
    # asked from one minute earlier, as the run chart asks: the route answers the bars that OPEN in
    # the range, and the bar the first tick fell in opened before it
    start = datetime.datetime.fromisoformat(unit['first_tick_time']) - datetime.timedelta(minutes=1)
    path = (f"brokers/{key[0]}/symbols/{key[1]}/bars?timeframe={BAR_TIMEFRAME}"
            f"&from={urllib.parse.quote(start.isoformat())}&to={urllib.parse.quote(unit['last_tick_time'])}")
    try:
        rows, _ = fetch(path)
    except Exception as error:                                   # noqa: BLE001 - report, never mask
        failures.append((f'bars of {unit["name"]}', path, error))
        continue
    merged = markets.setdefault(key, {})
    for row in rows:
        merged[row['t']] = row
# The field study's market around its order steps, so a browser test draws its resting orders on
# candles: its configuration names the market, and its window declares no end, so the bars are asked
# from ten minutes before its first step to ten after its last - merged into the same market's file.
live_market = (bodies.get('run_config_live.json') or {}).get('config') or {}
live_times = [step['event_time'] for step in (bodies.get('order_events_live.json') or {}).get('events') or []
              if step.get('event_time')]
if live_market.get('broker_type') and live_market.get('symbol') and live_times:
    key = (live_market['broker_type'], live_market['symbol'])
    start = datetime.datetime.fromisoformat(min(live_times)) - datetime.timedelta(minutes=10)
    end = datetime.datetime.fromisoformat(max(live_times)) + datetime.timedelta(minutes=10)
    path = (f"brokers/{key[0]}/symbols/{key[1]}/bars?timeframe={BAR_TIMEFRAME}"
            f"&from={urllib.parse.quote(start.isoformat())}&to={urllib.parse.quote(end.isoformat())}")
    try:
        rows, _ = fetch(path)
        merged = markets.setdefault(key, {})
        for row in rows:
            merged[row['t']] = row
    except Exception as error:                                   # noqa: BLE001 - report, never mask
        failures.append(('bars of the field study', path, error))
for (broker, symbol), rows in sorted(markets.items()):
    name = f'bars_{broker}_{symbol}_{BAR_TIMEFRAME}.json'
    bodies[name] = [rows[t] for t in sorted(rows)]
    TARGETS.append((name, f'bars of the fixture run over its units, {BAR_TIMEFRAME}'))

# A unit's recorded streams over time (contract 43), of the ended session: its timeline, and the
# first page of a window three frames long - a page the route had to cut, so it carries `next_from`.
# Three frames, not the whole stream: a frame is about 1.4 KB and the window serves up to 2,000.
recorded_unit = ((bodies.get('state_frames_ended.json') or {}).get('units') or [{}])[0].get('unit_name')
if recorded_unit:
    base = f'reports/runs/{STATE_ENDED_RUN}/units/{urllib.parse.quote(recorded_unit)}/recorded-streams'
    for name, path in (('recorded_streams.json', base), ('recorded_window.json', f'{base}/window?limit=3')):
        try:
            body, contract = fetch(path)
        except Exception as error:                               # noqa: BLE001 - report, never mask
            failures.append((name, path, error))
            continue
        bodies[name] = body
        served.add(contract)
        TARGETS.append((name, path))

# The same two routes of the session that draws: its timeline, one row per drawing worker, and a
# window forty records long - since contract 55 a page counts the frames and every series' bars
# together, so forty hold a stretch of each series beside sixteen frames, about 33 KB.
series_unit = None
try:
    latest, _ = fetch(f'reports/runs/{SERIES_RUN}/state-frames/latest')
    series_unit = ((latest or {}).get('units') or [{}])[0].get('unit_name')
except Exception as error:                                       # noqa: BLE001 - report, never mask
    failures.append(('the unit of SERIES_RUN', f'reports/runs/{SERIES_RUN}/state-frames/latest', error))
if series_unit:
    base = f'reports/runs/{SERIES_RUN}/units/{urllib.parse.quote(series_unit)}/recorded-streams'
    for name, path in (('recorded_streams_series.json', base),
                       ('recorded_window_series.json', f'{base}/window?limit=40')):
        try:
            body, contract = fetch(path)
        except Exception as error:                               # noqa: BLE001 - report, never mask
            failures.append((name, path, error))
            continue
        bodies[name] = body
        served.add(contract)
        TARGETS.append((name, path))

# The market of the session that draws, so a browser test draws its series on its candles: its
# configuration, which names the market, the coverage, and the M1 bars over its window, asked from
# one minute earlier as the run chart asks.
series_row = next((row for row in (bodies.get('runs_list.json') or {}).get('runs') or []
                   if row.get('run_id') == SERIES_RUN), None)
try:
    config_body, contract = fetch(f'reports/runs/{SERIES_RUN}/config')
    bodies['run_config_series.json'] = config_body
    served.add(contract)
    TARGETS.append(('run_config_series.json', f'reports/runs/{SERIES_RUN}/config'))
    series_config = (config_body or {}).get('config') or {}
except Exception as error:                                       # noqa: BLE001 - report, never mask
    series_config = {}
    failures.append(('the market of SERIES_RUN', f'reports/runs/{SERIES_RUN}/config', error))
series_window = ((series_row or {}).get('data_windows') or [{}])[0]
series_broker, series_symbol = series_config.get('broker_type'), series_config.get('symbol')
if series_broker and series_symbol and series_window.get('start_date') and series_window.get('end_date'):
    start = datetime.datetime.fromisoformat(series_window['start_date']) - datetime.timedelta(minutes=1)
    # M1, where the chart opens on it, and the two timeframes its workers draw on, M5 and M30: a
    # series is drawn on its own timeframe and every finer one, never on a coarser one
    asked = [(f'coverage_{series_broker}_{series_symbol}.json', f'brokers/{series_broker}/symbols/{series_symbol}/coverage')]
    for timeframe in (BAR_TIMEFRAME, 'M5', 'M30'):
        asked.append((f'bars_{series_broker}_{series_symbol}_{timeframe}.json',
                      f'brokers/{series_broker}/symbols/{series_symbol}/bars?timeframe={timeframe}'
                      f'&from={urllib.parse.quote(start.isoformat())}&to={urllib.parse.quote(series_window["end_date"])}'))
    for name, path in asked:
        try:
            body, contract = fetch(path)
        except Exception as error:                               # noqa: BLE001 - report, never mask
            failures.append((name, path, error))
            continue
        bodies[name] = body
        served.add(contract)
        TARGETS.append((name, path))
elif 'recorded_window_series.json' in bodies:
    failures.append(('the market of SERIES_RUN', 'its config and its window', 'no broker, symbol or window'))

drawing = [row for row in (bodies.get('recorded_streams_series.json') or {}).get('streams') or []
           if row.get('stream_kind') == 'indicator_series']
entries = (bodies.get('recorded_window_series.json') or {}).get('indicator_series') or []
if 'recorded_window_series.json' in bodies and not (
        drawing and entries
        and any(entry.get('pane') == 'price' for entry in entries)
        and any(entry.get('pane') != 'price' for entry in entries)
        and len({entry.get('timeframe') for entry in entries}) > 1
        and all(len(values) == len(entry.get('times') or [])
                for entry in entries for values in (entry.get('data') or {}).values())):
    sys.exit(f'NOTHING WRITTEN - pinned SERIES_RUN {SERIES_RUN} no longer QUALIFIES: a drawing worker in '
             f'its timeline, series on the candles and in a pane of their own, on two timeframes, '
             f'each plot one value per bar.')

timeline = (bodies.get('recorded_streams.json') or {}).get('streams') or []
page = bodies.get('recorded_window.json') or {}
if 'recorded_window.json' in bodies and not (
        timeline and timeline[0].get('record_count', 0) > 3 and page.get('truncated') and page.get('next_from')):
    sys.exit(f'NOTHING WRITTEN - pinned {STATE_ENDED_RUN} no longer QUALIFIES for the recorded streams: '
             f'more than three frames, and a page of three cut with its next_from.')

dirty = ((bodies.get('run_header_dirty.json') or {}).get('code_identity') or {}).get('framework') or {}
if 'run_header_dirty.json' in bodies and not (
        dirty.get('dirty') and (dirty.get('uncommitted_count') or 0) > len(dirty.get('changes') or [])):
    sys.exit(f'NOTHING WRITTEN - pinned DIRTY_RUN {DIRTY_RUN} no longer QUALIFIES: dirty '
             f'{dirty.get("dirty")}, uncommitted_count {dirty.get("uncommitted_count")}, '
             f'a sample of {len(dirty.get("changes") or [])}.')

def state_units(name):
    return (bodies.get(name) or {}).get('units') or []

ended = state_units('state_frames_ended.json')
if 'state_frames_ended.json' in bodies and not (
        ended and all(unit.get('recording') == 'ended' and unit.get('outcome') for unit in ended)):
    sys.exit(f'NOTHING WRITTEN - pinned {STATE_ENDED_RUN} no longer QUALIFIES: every unit must read '
             f'recording ended with its outcome written.')
stopped = state_units('state_frames_stopped.json')
if 'state_frames_stopped.json' in bodies and not (
        stopped and all(unit.get('recording') == 'stopped' for unit in stopped)):
    sys.exit(f'NOTHING WRITTEN - pinned {STATE_STOPPED_RUN} no longer QUALIFIES: every unit must read '
             f'recording stopped.')

if failures:
    print('NOTHING WRITTEN - the capture is all or nothing, and these targets did not answer:')
    for name, path, error in failures:
        print(f'  {name:34} {path}  {error}')
    sys.exit(1)

if len(served) > 1:
    sys.exit(f'NOTHING WRITTEN - mixed contracts across the captures: {sorted(served)}. '
             'The backend changed version mid-capture; run it again.')

# The BEFORE reading has to be taken while the old fixtures are still on disk. It used to sit
# beside the comparison below, AFTER the write loop, so `old_fixture()` re-read the files that
# had just been written and every property compared equal to itself. The warning was therefore
# silent on every real capture and worked only under `--dry`, which is the one case where it is
# not needed. Found 2026-10-08.
before = measure(old_fixture('run_summary.json'), old_fixture('warnings_errors.json'),
                 old_fixture('order_history.json'), old_fixture('trade_history.json'),
                 old_fixture('pending_orders.json'))

for name, _ in TARGETS:
    body = neutral(bodies[name])
    old = old_fixture(name)
    added = removed = ''
    if isinstance(old, dict) and isinstance(body, dict):
        a = sorted(set(body) - set(old))
        r = sorted(set(old) - set(body))
        added = ('+' + ','.join(a)) if a else ''
        removed = ('-' + ','.join(r)) if r else ''

    if not dry:
        with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as handle:
            json.dump(body, handle, indent=2, ensure_ascii=False)
            handle.write('\n')

    contract = sorted(served)[0]
    print(f'{name:34} contract {contract:>3}  {added} {removed}'.rstrip())

for name, text in documents.items():
    if not dry:
        with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as handle:
            handle.write(neutral_text(text))
    print(f'{name:34} {len(text)} characters')

# The manifest is what the contract test compares EXPECTED_CONTRACT against, so a capture that
# leaves it behind produces fixtures from one contract asserted as another. It was written by hand
# until the 19 capture, where it was simply forgotten.
if not dry:
    manifest = {
        'contract': int(sorted(served)[0]),
        'captured_from': 'GET /api/v1 through the dev proxy',
        'captured_on': datetime.date.today().isoformat(),
    }
    with open(os.path.join(OUT, 'capture_manifest.json'), 'w', encoding='utf-8', newline='\n') as handle:
        json.dump(manifest, handle, indent=2)
        handle.write('\n')
    print(f'capture_manifest.json               contract {manifest["contract"]:>3}  {manifest["captured_on"]}')

# ---- what MOVED, and what no longer holds. Silent where both are fine: a pass says nothing. ----

if not RENAMES:
    print()
    print('FIXTURE_RENAME is not set, so the run names were taken as served.')

now = measure(bodies['run_summary.json'], bodies['warnings_errors.json'],
              bodies['order_history.json'], bodies['trade_history.json'],
              bodies['pending_orders.json'])
moved = [(key, before.get(key), value) for key, value in now.items() if before.get(key) != value]
if moved:
    print()
    print('PROPERTIES MOVED. A spec that transcribes one of these needs the new number:')
    for key, was, is_now in moved:
        print(f'  {key:20} {was} -> {is_now}')

short = unmet(now)
if short:
    print()
    print('REQUIREMENTS NOT MET by this capture. It was written anyway - the pin is a deliberate')
    print('choice and the fixtures follow it - but the tests below have nothing to stand on:')
    for key, floor, why in short:
        print(f'  {key:20} {now.get(key, 0)} < {floor}   {why}')
