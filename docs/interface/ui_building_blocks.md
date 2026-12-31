# UI Building Blocks

Every view in this app is drawn from the building blocks below, and from nothing else. Read this
before you add a control, a list, a card or a chart. What they share — the colour roles, the four
states of a control on two channels, form before word before colour — is the style guide,
[Theme, Buttons and Icons](theme_buttons_and_icons.md).

## The rule

- **Use the building block that exists.** A button is an `AppButton`, an on/off is an `AppSwitch`,
  a list is a `RecordList` under a `FacetBar` — never a second thing that looks like one of them.
  Two controls for one job drift apart, and the reader has to learn both.
- **Where none fits, look for a variant of the closest one first** — a size, a shape, a prop.
  `compact` on `AppButton` and `AppSelect` came that way.
- **Where no variant fits either, the new building block is proposed before it is built** — in the
  issue or the plan of the work that needs it: what it is for, its states, which channels carry
  them. It is built in `src/components/base/` with its unit test, its line in this map and its
  paragraph in the style guide, in the same change. `AppSwitch` and `AppSlider` came that way (#41).
- **A menu chooses, the settings manage** (2026-11-04). A menu in the menu bar lists what can be
  chosen, marks the choice and ends with one entry, *Manage …*, that opens the settings on their own
  tab; making, renaming, deleting, resetting, importing and exporting stand there, as a `RecordList`
  with a detail beside it. *Manage servers…* and *Manage layouts…* are the two.
- **One text size for every building block**, and a heading told by its form — an uppercase label
  or a `RuleHeading` — never by a larger size ([style guide](theme_buttons_and_icons.md#one-text-size--a-heading-told-by-its-form)).
- **A bar gives room by rank, never at fixed widths** (2026-11-10). Its entries carry `data-rank`,
  and short of room the lowest rank takes its short form first: its word, a `.bar-word`, gives way
  to its icon, a `.bar-icon`, and stays in the page for a screen reader ([Menu Bar Status](menu_bar_status.md)).
- **Underneath are Reka UI's headless primitives and Lightweight Charts.** A new building block
  builds on them rather than on a hand-rolled overlay, focus trap or positioning.

## The map

Everything in `src/components/base/` unless the third column names another place.

**Controls**

| Building block | What it is for | Lives in | Described in |
|---|---|---|---|
| `AppButton` | every button, in three shapes (solid, quiet, link) and two sizes; a toggle shows its choice by the pressed look; `glyph` for a symbol alone, which drops the hover underline of a text action | base | [style guide](theme_buttons_and_icons.md) |
| `JumpLink` | a jump to another place in the app: the link shape, its name shortened inside a table cell | base | [Panel Jumps](../panels/panel_jumps.md) |
| `AppSwitch` | every on/off outside a menu — a lever, its word part of the click; never a checkbox | base | [style guide](theme_buttons_and_icons.md) |
| `AppSlider` | a share along a scale, set by a vertical lever that opens from its handle | base | [style guide](theme_buttons_and_icons.md) |
| `AppSelect` | one choice from a list; `compact` in a quick bar, where the value is what shows | base | [Panel Relations and Menus](../panels/panel_relations_and_menus.md) |
| menu entries | a menu's entries — the word, an icon, and a tick where the entry is a switch | `TopMenu.vue` | [Panel Relations and Menus](../panels/panel_relations_and_menus.md) |

**Lists and their navigation**

| Building block | What it is for | Lives in | Described in |
|---|---|---|---|
| `RecordList` | a list read as a table and clicked as a list: aligned columns, sticky headings, groups, child records | base | [Record List](../lists/record_list.md) |
| `FacetBar` | the bar that narrows and orders any list — a search, a facet per enumerable field, a sort | base | [Facet Bar](../lists/facet_bar.md) |
| `OverflowRow` | one row that never wraps; what does not fit waits behind `+N ▾` | base | [Facet Bar](../lists/facet_bar.md) |

**Figures and cards**

| Building block | What it is for | Lives in | Described in |
|---|---|---|---|
| `FigureBlock` | a titled block of label/value pairs — the shape figures are shown in | base | [Run Header, Broker and Configuration](../runs/run_header_broker_and_configuration.md) |
| `RuleHeading` | a heading that parts a panel into blocks of one kind — a currency, a unit — between two rules, at the one text size | base | [style guide](theme_buttons_and_icons.md#one-text-size--a-heading-told-by-its-form) |
| `HoverCard` | a card of figures beside the element it wraps, on hover or focus | base | [Candle Charts](../panels/candle_charts.md) |
| `ChartCard` | the card of a thing drawn on a chart, at the pointer — a mark is paint, not an element | base | [Candle Charts](../panels/candle_charts.md) |
| `FigureCardBody` | what a card of figures says, its heading, its pairs and any paths — both cards say it alike | base | [Candle Charts](../panels/candle_charts.md) |
| `PathLabel` | a path-shaped identifier, a worker type or a decision logic, held by a column or a card | base | [Run Header, Broker and Configuration](../runs/run_header_broker_and_configuration.md) |
| `ScopeMark` | the mark that a figure is the whole run's — or the whole unit's (`of="unit"`) — beside one a narrowing cannot split | base | [Scenario Roster and Focus](../runs/scenario_roster_and_focus.md) |
| `JsonTree` | any JSON value as a collapsible tree — the floor under every named view | base | [Run Header, Broker and Configuration](../runs/run_header_broker_and_configuration.md) |

**Explanations, waiting and dialogs**

| Building block | What it is for | Lives in | Described in |
|---|---|---|---|
| `HelpInfo` | an ⓘ beside what it explains: a help card with its name and first sentence while the pointer rests on it, the whole text at a click | base | [Figures and Words on Screen](figures_and_words_on_screen.md) |
| `SearchField` | the field a list is searched with: the facet bar's and the documentation's; what the text means is the host's | base | [Facet Bar](../lists/facet_bar.md) |
| `HelpTip` | the same help card on a control itself, adding no element — for rows of controls in a narrow panel | base | [Figures and Words on Screen](figures_and_words_on_screen.md) |
| `WordTip` | the help card of a word and its figure, in FiniexTestingIDE's sentence, with *More* into the documentation | base | [Figures and Words on Screen](figures_and_words_on_screen.md#what-a-word-means--the-help-card-of-a-word) |
| `LoadingLine` | a section on its way: a line that moves, and the word beside it | base | — |
| `AppSpinner` | a wait where no line fits — a panel whose content is not there yet | base | — |
| `AppDialog` | what is set or read and then closed: a title, the content, one way out | base | [State and Storage](../architecture/state_and_storage.md) |
| `AppIcon` | an icon by what it means, from one registry, in the colour and size of where it sits | base | [style guide](theme_buttons_and_icons.md) |

**Charts**

| Building block | What it is for | Lives in | Described in |
|---|---|---|---|
| `CandleChart` | candles over Lightweight Charts, with the chart's own drawings layer by layer and their cards at the pointer | `src/components/` | [Candle Charts](../panels/candle_charts.md), [Chart Drawings and Layers](../panels/chart_drawings_and_layers.md) |
| `TimelineChart` | spans on a shared horizontal scale, one lane per row, the axis on top | base | [Booking Periods](../runs/booking_periods.md) |

**Panels and the frame**

| Building block | What it is for | Lives in | Described in |
|---|---|---|---|
| the dock | every panel, its tab and the quick bar beside the tabs | `src/components/dock/` | [Panel Dock](../panels/panel_dock.md) |
| `AppMenuBar`, `StatusBar` | the frame's two bars: above the dock what the reader chooses, below it what the window works against | `src/components/` | [Menu Bar Status](menu_bar_status.md) |
| `useRankedBar` | room by rank in a bar, measured on the bar itself: `data-rank` on an entry, `data-short` set on it, `.bar-word` and `.bar-icon` inside it (`bar.css`) | `src/composables/` | [Menu Bar Status](menu_bar_status.md) |
| `AccordionPanel` | a section of the run bundle: its header, its fold, its own-panel button | `src/components/panels/` | [Run Bundle](../runs/run_bundle.md) |
