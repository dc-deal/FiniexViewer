---
id: viewer-run-chart
article_kind: document
title: Reading the run chart
audience:
- viewer
short_text: >-
  What the marks, lines and strips on the run chart stand for, and how to get from a trade to its candle.
---

# Reading the run chart

The run chart shows one unit of a run, a scenario or a session, with what it did marked on the candles of
its market. It follows the scenario [in focus](/api/v1/docs/terms/viewer-in-focus). Without one, choose the
unit in the bar beside the chart's tab.

## The marks

| mark | what it says |
|---|---|
| ↑ ↓ | a position opened, long or short |
| ● | a trade closed; the sign beside it says whether it ended with a profit, a loss or nothing |
| `×12` | twelve marks too close to draw apart |
| ✕ along the bottom | an order that was refused |
| ○ along the bottom | an order that ran out without filling |
| a numeral along the bottom | the deepest point of a [drawdown period](/api/v1/docs/viewer-reading-drawdown), by rank |

Rest the pointer on a mark for its card. A mark with a count lists what it holds, and splits into single
marks as you zoom in.

The marks along the bottom have a time but no price, which is why they do not stand on a candle.

## The lines

- **Entry and exit:** from where a trade entered to where it left.
- **Levels:** the stop loss and the take profit in force when the trade closed. Where they stood before
  that is not recorded.
- **Resting orders:** dotted on their price, from the moment the venue took them to the moment they ended.

Entries, exits and levels are drawn for the position you are looking at. The *Layers* panel can show them
for every position.

## The strip and the panes

The strip along the bottom holds the [booking periods](/api/v1/docs/viewer-booking-periods). Below the
candles, further [panes](/api/v1/docs/terms/pane) share the same time axis: the volume, the drawdown curve and
what the strategy's workers computed. Drag the line between two panes to share the height differently, and
double-click it to go back to the first heights.

## From a trade to its candle

The chart symbol in a row of the trade history or the orders opens the chart at that position and marks it.

## Read on

- [Choosing what the chart draws](/api/v1/docs/viewer-layers-panel)
- [Trade history](/api/v1/docs/trade-history): what one trade is, and what its figures hold
