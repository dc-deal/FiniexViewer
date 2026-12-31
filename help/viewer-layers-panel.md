---
id: viewer-layers-panel
article_kind: document
title: Choosing what the chart draws
audience:
- viewer
short_text: >-
  The Layers panel shows, hides, dims and orders everything a chart draws on and below its candles.
---

# Choosing what the chart draws

Everything the run chart draws beside the bare time axis is a layer: the trades, the levels, the booking
periods, the volume. The *Layers* panel lists them. Open it with *Layers* in the bar beside the chart's tab;
it always works on the chart you looked at last.

## Where a layer stands in the list

The list follows the chart's panes from top to bottom. The layers on the candles are sorted by topic:

- *Trading:* trades, entry and exit, levels, resting orders, refused orders
- *Account:* state frame, booking periods, drawdown periods
- *Price:* candles, volume

*Trading* is open from the start, and a click on a heading opens or folds the others. What the strategy's
workers computed stands under a heading of its own.

## What a row can do

- **The switch** shows or hides the layer.
- **The level** at the end of the row sets how strongly it is drawn.
- **The grip** at the front moves the layer in front of or behind the others of its topic.
- **A click on the name** opens the layer's options, such as the levels of every position instead of one.

## Hiding a whole group

The eye beside a heading hides everything in that group. It does not change the switches: shown again, each
layer stands as it was set.

## A grey row

A grey row is switched on and has nothing to draw. Rest the pointer on its name, and the card says why: no
position is chosen, for example, or the run recorded nothing of the kind.

## Read on

- [Reading the run chart](/api/v1/docs/viewer-run-chart)
- [Indicator series](/api/v1/docs/indicator-series): what a strategy's workers record for the chart
