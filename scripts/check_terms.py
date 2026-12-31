"""Do the words on our screen still match the fields and the words behind them?

Run it from the project root. It prints NOTHING when everything agrees:

    python scripts/check_terms.py              # the check
    python scripts/check_terms.py --baseline   # rewrite the register from the current state

It exists because a label is the one thing in this app that nothing else verifies. The type-checker
proves a field exists; the suite proves a figure is drawn; neither has an opinion about the WORD
beside it. Measured 2026-10-07: FiniexTestingIDE renamed `run-summary.orders_sent` to
`orders_submitted` and announced the contract as additive, our mirror kept the old name, and the
panel rendered `Executed 1/undefined` for days until a person saw it. This check is one line of
output instead of that.

**The register holds the MAPPING and never the MEANING.** `term_register.json` says which field a
label renders — our label is our display word and nobody else owns it — and points at the document
that explains the field. What the field MEANS is fetched from the backend when it is wanted, never
stored here: a copy of someone else's glossary is stale the day they reword a definition, with
nothing saying so. The one exception is `ours`, a sentence about a word WE invented, which is our
own content about our own label.

A document NAME is recorded and a line number is not, deliberately: a renamed document fails loudly
and a shifted line fails silently.

**The register is keyed on the label TEXT, not on label plus component — decided 2026-10-08 and
left as it is.** Where the same word appears in two components for two fields, one entry survived
and the walk order decided which; both carried a note saying so. Measured that day: 2 of 146 labels
collide (`Started` → `start_time` here and `started` there, and `Max DD`). A key of
`Label@Component` would settle them and turn a linguistic key into a technical one — every recorded
judgement would then hang on a file name and break on the next rename. Two documented collisions are
the cheaper side of that trade.

**Its entry holds EVERY field the label names, wherever it stands** (2026-10-19). Until then one
reading survived and the walk order chose it, so only the first place a label appeared was ever
compared. Measured that day: nineteen later readings named a field their entry did not — most of
them one meaning on two objects (`Opened` is a trade's `entry_time` and a period's `opened_at`), and
three genuinely two meanings, `Max drawdown` among them, on the account's decline in two panels
while the entry recorded the deployment's. The key stays a word; a label that takes on a new field
anywhere now reads as MOVED.

**A `note` is a judgement and the tool never writes one.** JSON carries no comments, so the five
words it may begin with are listed here instead, and a regeneration preserves whatever is there:

    display-term   ours by choice — the backend names no word for it, and ours claims nothing false
    adopted        ours now matches theirs; the note says what it was before, so nobody turns it back
    change         ours should move to theirs, with the reason beside it
    undocumented   served, and their consumer layer does not describe it — a question for them
    unresolved     the mechanical join is wrong or impossible here, and it OVERRULES that join

**It finds CHANGE, not wrongness.** That a column head reads badly is a judgement, made once and
kept in `note`; a comparison can never find it, because nothing moves. What a comparison does find
is the five things that move underneath a label:

  1. a label we render that the register does not know            (a new panel, unjudged)
  2. a label whose FIELD changed                                  (we re-pointed it)
  3. a field that vanished from the backend's documentation       (they renamed or removed it)
  4. a console label of theirs that changed                       (their word moved)
  5. one field under two words                                    (a reader takes it for two)

Three sources, and the first is the authority: the backend's console renderers carry its own word on
a SCREEN, which is what a label has to agree with. Its consumer documentation says what a field
MEANS. Only literal strings and the expression beside them are read from the renderers — nothing
here infers behaviour from code in the sibling checkout.

**The words with a help card are compared with the RUNNING server** (`src/word_register.ts`): a word
whose glossary term or field is gone keeps its figure and silently loses its card. The suite compares
them with a captured answer, so a rename that raises no contract would pass it. A field their
catalogue never described is not a finding while their documents name it: its card is still to come.

**A word of our own for a field they name is a finding.** Whether a field has a second word is theirs to
decide, so a label beside ONE field of their catalogue is their label as it is written, or the glossary
term behind that very field. The one exception is `SHORT_LABELS`, the short forms a column head has room
for: every one is declared there, and the card on the head gives the whole word. A figure that names its
word (`word:`) is compared by that word, which is what reaches the column heads. Measured 2026-12-31:
`Best in favour` had stood for `Largest MFE` since September, in no glossary, and nothing said so.

The sibling tree is optional. Without it the console half is skipped and says so, because a check
that quietly tests less than it claims is worse than one that refuses.
"""
import json
import os
import re
import sys
import urllib.request

REGISTER = os.path.join('scripts', 'term_register.json')
OURS = 'src'
THEIR_DOCS = os.path.join('ide_docs', 'consumer')
THEIR_CONSOLE = os.path.join('..', 'FiniexTestingIDE', 'python', 'framework', 'reporting', 'console')
# The one document that names a field it has REMOVED. It records history, so it cannot stand as
# evidence that a field is still served — see `their_docs` and the GONE test.
HISTORY_ONLY = 'contract-log'

# the words with a help card, their two lists on the running server, and the catalogue last captured
WORDS = os.path.join('src', 'word_register.ts')
SERVER = 'http://localhost:5173/api/v1'
CAPTURED_FIELDS = os.path.join('tests', 'fixtures', 'fields.json')
# their label -> the short form a narrow place uses for it. Their catalogue serves no short form yet; the
# day it does, this table goes. An entry no label uses any more is a finding.
SHORT_LABELS = {
    'Closed trades': 'Trades',
    'Direction': 'Dir',
    'Execution rate (%)': 'Execution rate',
    'Fees of closed trades': 'Fees',
    'Max account drawdown': 'Max DD',
    'Max account drawdown (%)': 'Max account drawdown',
    'Opening equity': 'Opening',
    'Profit factor': 'PF',
    'Run name': 'Name',
    'Run outcome': 'Outcome',
    'Trades with an R': 'R trades',
}
# a field so general that their own document calls its label a word fitting every response: a column
# says what the row names instead
GENERAL_WORDS = ('name',)
WORD_ENTRY = re.compile(r'^  (\w+): \{(.*)\},$', re.M)
WORD_SOURCE = re.compile(r"\b(field|term): '([^']+)'")
# a figure or a column that names its word, up to the next label
LABEL_WITH_WORD = re.compile(r"label:\s*t\('([^']*)'\)((?:(?!label:).){0,400}?)\bword: '(\w+)'", re.S)

LABEL = re.compile(r"label:\s*t\('([^']*)'\)")
# A column with no heading — the run list's marks — still has a cell, and the count of columns and
# cells is what every pairing of its file rests on; it is held as a place and never read.
EMPTY_COLUMN = re.compile(r"label:\s*''")
# the line that closes one entry of a figure array — see `declared_window`
ENTRY_END = re.compile(r'\s*\}[,)]?\s*$')
RANK_ON_COLUMN = re.compile(r'\brank:\s*(\d+)')
CELL = re.compile(r':data-rank="(\d+)"')
INLINE_LABEL = re.compile(r"\{\{\s*t\('([^']*)'\)\s*\}\}")
MUSTACHE = re.compile(r'\{\{(.*?)\}\}')
TEMPLATE_LABEL = re.compile(r"\$\{\s*t\('([^']*)'\)\s*\}")
TEMPLATE_EXPR = re.compile(r'\$\{(.*?)\}')
READING = re.compile(r'(?:[A-Za-z_][A-Za-z0-9_]*(?:\([^()]*\))?!?\.)+([a-z][a-z0-9_]{2,})')
HOLDERS = (r'row|unit|summary|model|order|trade|period|entry|session|deployment|bar|scenario|'
           r'headline|aggregate|funnel|info|fold|item|broker|total|combination|run|block|card|'
           r'symbol|check|warning|detail|instance|window|execution|sweep')
FIELD = re.compile(r'\b(?:' + HOLDERS + r')\.([a-z][a-z0-9_]*)')
SKIP = ('value', 'label', 'currency', 'length', 'key', 'rows', 'open', 'map', 'filter', 'find',
        'join')
# Above this a display string is a sentence rather than a label — see `labelled_readings`.
LABEL_WORD_CAP = 5

# One field under two words is right only where the field's NAME is all two values share: two
# objects report it, or one value is framed by two situations. The label then says which.
ONE_NAME_TWO_THINGS = {
    'used_pct': 'the machine reports one for the processor and one for the memory',
    'emergency_reason': 'one reason, framed by when it struck: at the first tick, or later',
    'name': "a scenario's name, a run's set: the field every object has for what it is called",
    'lots': "a trade row's lots are what that trade closed, a position still open what was left of it",
    'measured_at': 'one instant framed by two situations: when a reading was taken, and how old the one on screen has grown',
    'duration_s': "a trade's duration is how long it was held, a sweep's the spread of its runs' starts",
    'error_count': "a run's errors, and a sweep's combinations that produced no usable data",
    'origin_channel': "the activity list shows the channel alone, under the glossary's name for the whole "
                      "block; the run card shows the block, each field by run-header's own label",
    'rss_bytes': "the activity list's only memory figure; in the latest state it stands beside the "
                 "private bytes and is told apart as the resident half",
    'status': "a scenario's state in the roster, an order's status on the run chart's card: two "
              "objects, each with a field of that name and a vocabulary of its own",
}

CONSOLE_LABEL = re.compile(r'["\']\s*([A-Z][A-Za-z0-9 /&%().\'-]{1,30}?):\s*(?:\{|\s*["\'])')

def fields_in(text):
    found = []
    for candidate in FIELD.findall(text):
        if candidate not in found and candidate not in SKIP:
            found.append(candidate)
    return found


def labelled_readings(text, label, expression):
    """(label, field) where a label stands directly beside the value it names.

    `label: t('…')` is a declaration and names its field in the lines below it. The same statement
    is made in two other syntaxes, and both were invisible here:

      `{{ t('resolved') }} {{ f(x)!.total_resolved }}`   in a template
      `${t('commission')} ${row.commission_cost}`        in a template literal in the script

    The first cost us every rename contract 23 brought to the Orders funnel — five fields, and this
    check stayed silent. The second was found when this very file's author added such a string and
    noticed the register could not see it.

    The adjacency IS the rule, and it is deliberately strict: only the readings between this label
    and the NEXT one belong to it. A label with no reading after it is prose or a section heading
    rather than a word naming a field — measured over `src/`, 124 of 143 template labels are exactly
    that, and registering them would assert pairs nobody can defend.
    """
    found = []
    for match in label.finditer(text):
        # a SENTENCE is not a label, and the reading after it is whatever the sentence introduces.
        # Measured 2026-10-08 over the 167 register labels: the longest is FOUR words, so the cap
        # rejects nothing real and removes the worst class of false pair.
        if len(match.group(1).split()) > LABEL_WORD_CAP:
            continue
        tail = text[match.end():]
        following = label.search(tail)
        window = tail[:following.start()] if following else tail
        for found_expression in expression.findall(window):
            names = [name for name in READING.findall(found_expression) if name not in SKIP]
            if names:
                found.append((match.group(1), names[0]))
                break
    return found


def read_lines(path):
    with open(path, encoding='utf-8') as handle:
        return handle.read().split('\n')


def declared_window(lines, index, after):
    """The text a DECLARED label may name a field in: its own entry and nothing past it.

    It stops at the next `label:` or at the line that closes this object entry, because a figure
    array puts the next label's fields three lines away and a four-line window simply took them.
    Measured 2026-10-08: the wide window gave 78 of 146 labels a second field and almost all of
    them belonged to the NEXT label — `Net P&L` collected `profit_factor, total_trades, win_rate`,
    which are the three figures below it. The narrow window leaves 44, and those are the labels
    that genuinely render several: `Max drawdown` with its percentage, `Maker / taker`,
    `Long / short`, `Executed` with `orders_sent`.

    It also corrected one primary field: `Started (UTC)` had been paired with `ticks_from`, which
    sits on the same line and is a different figure entirely.

    An entry written on ONE line closes there, and the window with it. Read on, it took the next
    statement's fields: `Final equity` collected `unit_count` from the `if` below it and `Swap` the
    maker and taker fees of the entry after (measured 2026-10-19, once every reading was compared).
    """
    window = [lines[index][after:]]
    if window[0].count('}') > window[0].count('{'):
        return window[0]
    for line in lines[index + 1:index + 8]:
        if LABEL.search(line):
            break
        window.append(line)
        if ENTRY_END.match(line):
            break
    return ' '.join(window)


def our_pairs():
    """(label, fields) for every display label that names served fields.

    Three shapes, and the second is why the `rank` is read: a ListColumn array holds the headings
    and the row template holds the cells, far apart but in the same order. Both sides declare the
    rank of each column, and a unit test already holds the two equal — so the positional zip
    verifies itself, and a disagreement is dropped rather than paired wrongly.

    The third is `labelled_readings` — a label written in template text or in a template literal
    rather than declared. It is read LAST, so both declaration shapes outrank it.

    **The value is a LIST, because a label may name several fields and `Executed` is why.** It
    renders `orders_executed / orders_sent`; only the first was recorded, contract 23 removed the
    second, and the check stayed silent while `Executed 22/undefined` sat on screen for four days.
    A single string could not have carried it, and a "primary plus secondary" split would have
    invented a rank that `Max drawdown` and its percentage do not have.

    And the list is the UNION over every place the label stands, in the order they are read — the
    leading field is still the first place's. Beside it come the readings one by one, with where
    each was found, for the check that runs the other way: one field under two words.
    """
    pairs = {}
    readings = []
    unresolved = []

    def read(label, fields, path, line):
        known = pairs.setdefault(label, [])
        known += [field for field in fields if field not in known]
        readings.append((label, fields, path, line))

    for folder, _, names in os.walk(OURS):
        # by name regardless of case: the walk order decides which component a shared label is
        # recorded for, and a module's lower-case name sorted it behind every component — moving a
        # builder out of `BookingPeriodTimeline.vue` into `booking_period_card.ts` re-pointed seven
        # labels at another component's field, with nothing about their meaning changed
        for name in sorted(names, key=str.lower):
            if not (name.endswith('.vue') or name.endswith('.ts')):
                continue
            path = os.path.join(folder, name).replace(os.sep, '/')
            lines = read_lines(path)
            columns, cells, inline = [], [], []
            for index, line in enumerate(lines):
                inline += [(label, field, index + 1)
                           for label, field in labelled_readings(line, INLINE_LABEL, MUSTACHE)]
                # a template literal wraps across the concatenation, so the reading often sits on
                # the next line; the window is two lines and the union absorbs the overlap
                inline += [(label, field, index + 1)
                           for label, field in labelled_readings(' '.join(lines[index:index + 2]),
                                                                 TEMPLATE_LABEL, TEMPLATE_EXPR)]
                match = LABEL.search(line)
                if match:
                    found = fields_in(declared_window(lines, index, match.end()))
                    # the rank sits in the column's OWN entry, which is the window the
                    # fields already use — a fixed three lines missed every column carrying a
                    # `hint`, because the hint pushes `rank` to the fourth line. Measured
                    # 2026-10-09: `Order id` and `Type` of the orders list, silently unresolved.
                    rank = RANK_ON_COLUMN.search(declared_window(lines, index, match.end()))
                    if found:
                        read(match.group(1), found, path, index + 1)
                    elif rank:
                        columns.append((match.group(1), rank.group(1), index + 1))
                    else:
                        # a card's label naming no served field is no column: counted as one, it
                        # broke the count every column pairing of its file rests on (2026-10-28)
                        unresolved.append((path, match.group(1)))
                elif EMPTY_COLUMN.search(line):
                    rank = RANK_ON_COLUMN.search(line)
                    if rank:
                        columns.append(('', rank.group(1), index + 1))
                cell = CELL.search(line)
                if cell:
                    # a cell that closes on its own line ends there: the next line is the next
                    # cell, and `Opened` took `duration_s` from it until every reading was compared
                    closes = '</' in line[cell.end():]
                    if closes:
                        text = line
                    elif '>' in line[cell.end():]:
                        text = ' '.join(lines[index:index + 2])
                    else:
                        # the tag opens over several lines, its rank among its attributes: read to
                        # the tag's end, and the line after it only where nothing follows the `>` —
                        # `Outcome` named its field two lines below its rank, and the two-line
                        # window read none; `Status` closes its tag on its content's line, and the
                        # line after it is the next cell (2026-10-28)
                        end = next((at for at in range(index + 1, min(index + 8, len(lines)))
                                    if '>' in lines[at]), index)
                        content = lines[end].split('>', 1)[1].strip() if '>' in lines[end] else ''
                        text = ' '.join(lines[index:end + (1 if content else 2)])
                    cells.append((cell.group(1), fields_in(text)))
            if columns and len(columns) == len(cells):
                for (label, rank, at), (cell_rank, found) in zip(columns, cells):
                    if not label:
                        continue
                    if rank == cell_rank and found:
                        read(label, found, path, at)
                    else:
                        unresolved.append((path, label))
            else:
                unresolved += [(path, label) for label, _, _ in columns if label]
            # last, so both declaration shapes lead: a rank-verified column pair is a stronger
            # statement than two interpolations that happen to sit side by side
            for label, field, at in inline:
                read(label, [field], path, at)
    return pairs, unresolved, readings


def their_docs():
    """field -> the document that DEFINES it. The NAME only: a line number rots in silence.

    A field is named in several documents and they are not equal. Their field tables read
    `| `field` | what it is |`, and that cell is the definition — so a table row wins over a
    mention in prose. `contract-log` is last whatever it carries: it records what CHANGED, which
    is the wrong answer to "what is this".
    """
    if not os.path.isdir(THEIR_DOCS):
        return None
    table_row = re.compile(r'^\s*\|\s*`([a-z][a-z0-9_]{2,})`[^|]*\|')
    defined, mentioned = {}, {}
    names = sorted(os.listdir(THEIR_DOCS), key=lambda n: (n.startswith('contract-log'), n))
    for name in names:
        if not name.endswith('.md'):
            continue
        history = name.startswith(HISTORY_ONLY)
        for line in read_lines(os.path.join(THEIR_DOCS, name)):
            row = table_row.match(line)
            # the changelog DEFINES nothing — it records what moved. Letting it define a field
            # would make a field it alone names indistinguishable from a field still served.
            if row and not history:
                defined.setdefault(row.group(1), name[:-3])
            for token in re.findall(r'`([a-z][a-z0-9_]{2,})`', line):
                mentioned.setdefault(token, name[:-3])
    return {**mentioned, **defined}


def their_console():
    """Every label the backend prints, as a set."""
    if not os.path.isdir(THEIR_CONSOLE):
        return None
    labels = set()
    for name in sorted(os.listdir(THEIR_CONSOLE)):
        if not name.endswith('.py'):
            continue
        for line in read_lines(os.path.join(THEIR_CONSOLE, name)):
            match = CONSOLE_LABEL.search(line)
            if match:
                labels.add(match.group(1).strip())
    return labels


def marker_only(note):
    """A note that is nothing but the marker `--baseline` writes where a label could not be joined.

    No person wrote it, so it overrules nothing: a label that joins now is recorded, and its readings
    count for the check that runs the other way. Taken for a judgement, it hid eight labels that join
    today, and two fields under two words with them (measured 2026-10-19).
    """
    return re.fullmatch(r'unresolved \S+\.(?:vue|ts)', note.strip()) is not None


def recorded(entry):
    """The fields an entry names, as a LIST whichever form it is written in.

    One field is a bare string in the file and several are a list — see `baseline`. Every reader
    goes through here so the union stays a detail of the FILE and not of the logic.
    """
    field = entry.get('field')
    if not field:
        return []
    return [field] if isinstance(field, str) else list(field)


def load_register():
    if not os.path.exists(REGISTER):
        return None
    with open(REGISTER, encoding='utf-8') as handle:
        return json.load(handle)


def entry_line(label, entry):
    """One entry per line, so a changed word is a one-line diff and the file is still JSON.

    `same_as` is written only where it is set: it names the word a label is a FORM of — `period`
    in a bar too narrow for `booking period` — and the other entries have none to say.
    """
    keys = ('field', 'doc', 'their', 'ours', 'note') + (('same_as',) if entry.get('same_as') else ())
    body = ', '.join(f'{json.dumps(key)}: {json.dumps(entry.get(key), ensure_ascii=False)}' for key in keys)
    return f'  {json.dumps(label, ensure_ascii=False)}: {{{body}}}'


def word_of(label, register):
    """The word a label is a form of: its `same_as`, without the casing and colon of running text."""
    seen = set()
    while (register.get(label) or {}).get('same_as') and label not in seen:
        seen.add(label)
        label = register[label]['same_as']
    return label.rstrip(':').strip().casefold()


def baseline():
    """Rewrite the register, carrying every judgement over.

    It writes the FILE rather than stdout: a shell redirect on Windows encodes in the console's
    code page, and this file is UTF-8.
    """
    pairs, unresolved, _ = our_pairs()
    docs = their_docs() or {}
    console = their_console() or set()
    kept = load_register() or {}

    entries = {}
    for label in sorted(pairs):
        field = pairs[label]
        before = kept.get(label, {})
        note = before.get('note') or ''
        # A recorded `unresolved` OVERRULES the mechanical join. The extraction pairs a heading to
        # a cell by position, and where somebody has read the component and found that wrong, the
        # register must keep saying so — otherwise the next regeneration quietly reinstates a
        # mapping a person already refuted, and a register that asserts a false pair is worse than
        # one that admits a gap.
        if note.startswith('unresolved') and not marker_only(note):
            entries[label] = {'field': None, 'doc': None, 'their': None,
                              'ours': before.get('ours'), 'note': note, 'same_as': before.get('same_as')}
            continue
        # ONE field stays a bare string and several become a list. A union in a data file is worth
        # the small irregularity: writing every entry as a list would have moved all 146 lines of a
        # file the operator reads line by line, to say nothing new about the 102 that name one field.
        entries[label] = {
            'field': field[0] if len(field) == 1 else field,
            # the document of the LEADING field — the one the label is about
            'doc': docs.get(field[0]),
            'their': label if label in console else None,
            'ours': before.get('ours'),
            'note': '' if marker_only(note) else note,
            'same_as': before.get('same_as'),
        }
    # A judgement recorded against a label whose field could not be joined is still a judgement,
    # and dropping it on a regeneration would lose the one thing a comparison cannot re-derive.
    for path, label in sorted(set(unresolved)):
        # The same word appears in several panels, and one of them joining is enough: "Net P&L" is
        # a column of the trade list AND a helper-driven cell of the roster. Recording it as
        # unresolved because of the second would throw away the first.
        if label in entries:
            continue
        before = kept.get(label, {})
        note = before.get('note') or ''
        # A judgement already written stays word for word: an `unresolved` that explains itself, or
        # a display term, which names no field by definition. Rebuilt around the marker, a note that
        # BEGAN with `unresolved` kept the empty text before it and lost its reason (2026-10-19).
        if note.startswith(('unresolved', 'display-term')) and not marker_only(note):
            entries[label] = {'field': None, 'doc': None, 'their': None, 'ours': before.get('ours'),
                              'note': note, 'same_as': before.get('same_as')}
            continue
        carried = note.split('unresolved ')[0].strip()
        marker = f'unresolved {path}'
        entries[label] = {
            'field': None, 'doc': None, 'their': None, 'ours': before.get('ours'),
            'note': f'{carried}  {marker}'.strip(), 'same_as': before.get('same_as'),
        }

    body = ',\n'.join(entry_line(label, entries[label]) for label in sorted(entries))
    with open(REGISTER, 'w', encoding='utf-8', newline='\n') as handle:
        handle.write('{\n' + body + '\n}\n')
    print(f'{len(pairs)} joined | {len(set(unresolved))} unresolved -> {REGISTER}')


def served_names():
    """Their label and glossary term per field, and their names per glossary term, as served now; None
    without an answer."""
    try:
        with urllib.request.urlopen(f'{SERVER}/fields', timeout=20) as response:
            fields = {row['field_key']: (row['label'], row['glossary_term'])
                      for row in json.load(response)['fields']}
        with urllib.request.urlopen(f'{SERVER}/docs/terms', timeout=20) as response:
            terms = {row['term_id']: row['term_names'] for row in json.load(response)['terms']}
    except OSError:
        return None
    return fields, terms


def lost_words(docs, served):
    """The words whose explanation is gone from the server, one finding each."""
    fields, terms = served
    with open(CAPTURED_FIELDS, encoding='utf-8') as handle:
        captured = {row['field_key'] for row in json.load(handle)['fields']}
    with open(WORDS, encoding='utf-8') as handle:
        entries = WORD_ENTRY.findall(handle.read())
    if not entries:
        return [f'  SKIPPED  {WORDS} holds no entry this check can read']
    findings = []
    for word, body in entries:
        source = dict(WORD_SOURCE.findall(body))
        term, field = source.get('term'), source.get('field')
        if term and term not in terms:
            findings.append(f'  CARD     the glossary has no term "{term}" any more (word "{word}")')
        if not field or field in fields:
            continue
        if field in captured:
            findings.append(f'  CARD     the field catalogue has no "{field}" any more (word "{word}")')
        elif docs is not None and docs.get(field) in (None, HISTORY_ONLY):
            findings.append(f'  CARD     "{field}" is in no list and no document of theirs (word "{word}")')
    return findings


def worded_labels():
    """Every label that names its word, with the field behind that word and where it stands."""
    with open(WORDS, encoding='utf-8') as handle:
        sources = {word: dict(WORD_SOURCE.findall(body)) for word, body in WORD_ENTRY.findall(handle.read())}
    found = []
    for folder, _, names in os.walk(OURS):
        for name in sorted(names):
            if not name.endswith(('.vue', '.ts')):
                continue
            path = os.path.join(folder, name)
            with open(path, encoding='utf-8') as handle:
                text = handle.read()
            for match in LABEL_WITH_WORD.finditer(text):
                field = sources.get(match.group(3), {}).get('field')
                if field:
                    found.append((match.group(1), [field], path, text.count('\n', 0, match.start()) + 1))
    return found


def coined_words(readings, register, served):
    """The labels naming a field of theirs by another word than theirs, and the short forms nobody uses."""
    fields, terms = served
    findings, used = {}, set()
    # a label the register holds unresolved names no field by its expression; by its word it still does
    judged = [reading for reading in readings
              if not ((register.get(reading[0]) or {}).get('note') or '').startswith('unresolved')]
    for label, own, path, line in judged + worded_labels():
        if len(own) != 1 or own[0] not in fields or own[0] in GENERAL_WORDS:
            continue
        theirs, term = fields[own[0]]
        if label.lower() == theirs.lower() or label.lower() in (name.lower() for name in terms.get(term, [])):
            continue
        if label.lower() == SHORT_LABELS.get(theirs, '').lower():
            used.add(theirs)
            continue
        findings.setdefault((label, own[0]), f'  COINED   "{label}" stands for {own[0]}, which they call '
                                             f'"{theirs}" ({path}:{line})')
    unused = [f'  SHORT    no label uses "{short}" for "{theirs}" any more'
              for theirs, short in SHORT_LABELS.items() if theirs not in used]
    return [findings[key] for key in sorted(findings)] + unused


def check():
    register = load_register()
    if register is None:
        print(f'no register at {REGISTER} — run --baseline and record the judgements first')
        return 1

    pairs, unresolved, readings = our_pairs()
    docs = their_docs()
    console = their_console()
    findings = []

    # A label naming no field the check can read is not compared, but nobody has judged it either, and
    # the next baseline would carry it in an unrelated commit. Measured 2026-10-30: `Frame` and `The
    # session clock` stood unregistered for a day, under a check that printed nothing.
    for label in sorted({label for _, label in unresolved}):
        if label not in pairs and label not in register:
            findings.append(f'  NEW      "{label}" names no field the check can read, '
                            'and the register does not know it')

    for label, field in sorted(pairs.items()):
        known = register.get(label)
        if known is None:
            findings.append(f'  NEW      "{label}" renders {", ".join(field)} '
                            'and the register does not know it')
        # as SETS: the union's order is the walk's, and only a field gained or lost is news
        elif recorded(known) and set(recorded(known)) != set(field):
            findings.append(f'  MOVED    "{label}" now renders {", ".join(field)}, '
                            f'the register says {", ".join(recorded(known))}')
        elif not recorded(known) and marker_only(known.get('note') or ''):
            findings.append(f'  MOVED    "{label}" now renders {", ".join(field)}, '
                            'the register has it unresolved')

    # A label that stops naming a field it named is news too, and the one way above that stays
    # silent: a pairing that broke drops every label of its file from the comparison. Measured
    # 2026-10-28: a card's labels among the sessions' columns had dropped `Ran` and three more.
    for label, known in sorted(register.items()):
        if recorded(known) and label not in pairs:
            findings.append(f'  LOST     "{label}" names no field the check can read any more, '
                            f'the register says {", ".join(recorded(known))}')

    # The other way round: one field under two words, which a reader takes for two things. Only a
    # label beside ONE field names it plainly, and a label the register holds unresolved names
    # nothing — a connector such as `of` between two figures. A word and its forms are one word.
    words = {}
    for label, fields, path, line in readings:
        known = register.get(label)
        judged = known and not recorded(known) and not marker_only(known.get('note') or '')
        if len(fields) != 1 or fields[0] in ONE_NAME_TWO_THINGS or judged:
            continue
        words.setdefault(fields[0], {}).setdefault(word_of(label, register), f'{path}:{line}')
    for field, seen in sorted(words.items()):
        if len(seen) > 1:
            places = ' and '.join(f'"{word}" ({at})' for word, at in sorted(seen.items()))
            findings.append(f'  TWO      {field} renders under {places}')

    if docs is None:
        findings.append(f'  SKIPPED  {THEIR_DOCS} is absent — run sync_ide_docs.sh; '
                        'the documentation half was NOT checked')
    else:
        for label, known in sorted(register.items()):
            note = known.get('note') or ''
            # `undocumented` is a note somebody wrote after looking: the field is served and their
            # consumer layer does not describe it, which is a question for the backend rather than
            # a finding to repeat on every run. It stays visible in the register, not in the output.
            if note.startswith(('unresolved', 'undocumented')):
                continue
            # EVERY field the label renders, not only the leading one — `Executed` renders
            # `orders_executed / orders_sent` and it was the SECOND that contract 23 removed.
            for field in recorded(known):
                # The changelog is not evidence of existence, and this is the whole reason GONE
                # could never fire: contract 23 removed `orders_sent` and `total_resolved`, and the
                # document announcing their removal still NAMES them. A field only the log knows
                # is gone.
                if docs.get(field) in (None, HISTORY_ONLY):
                    findings.append(f'  GONE     {field} ("{label}") is in no consumer document '
                                    'any more')

    if console is None:
        findings.append(f'  SKIPPED  {THEIR_CONSOLE} is absent — the sibling checkout is not '
                        'beside this one; their own labels were NOT checked')
    else:
        for label, known in sorted(register.items()):
            their = known.get('their')
            if their and their not in console:
                findings.append(f'  LABEL    they no longer print "{their}" '
                                f'(our "{label}" was recorded as agreeing with it)')

    served = served_names()
    if served is None:
        findings.append(f'  SKIPPED  {SERVER} does not answer; the words with a help card '
                        'were NOT checked')
    else:
        findings.extend(lost_words(docs, served))
        findings.extend(coined_words(readings, register, served))

    if not findings:
        return 0
    print(f'{len(findings)} findings — the register is at {REGISTER}')
    for finding in findings:
        print(finding)
    return 1


if __name__ == '__main__':
    if '--baseline' in sys.argv:
        baseline()
        sys.exit(0)
    sys.exit(check())
