---
id: viewer-reading-drawdown
article_kind: document
title: Reading a drawdown in the viewer
audience:
- viewer
short_text: >-
  Where the viewer shows how far an account fell, as a table, as ranks on the run chart and as a curve below it.
---

# Reading a drawdown in the viewer

What a [drawdown](/api/v1/docs/terms/drawdown) is, and what counts as one
[drawdown period](/api/v1/docs/terms/drawdown-period), the server's documentation explains. This page
says where the viewer shows them and how the three views fit together.

## Three views of the same falls

- **The table.** The section *Drawdown periods* of the run report lists the five deepest periods of each
  account, the deepest first.
- **The ranks.** On the run chart each of these periods stands as a numeral, 1 for the deepest, along the
  bottom of the candles. It marks the bar of the period's deepest point.
- **The curve.** Below the candles, in a pane of its own, *Underwater* draws how far the account stood
  below its peak over time. The line hangs from zero: the lower it runs, the further the account had
  fallen.

## From a rank to its period

Rest the pointer on a rank. Its card says how deep the period was and when it began, touched its deepest
point and recovered. While the pointer rests there, the stretch from the start to the recovery is tinted
over the candles. A period that was still open when the data ended is tinted up to the last bar.

The tint appears only under the pointer. An account is below its peak most of the time, and a tint that
always stood there would cover the whole chart.

## Why a ring can stand below the curve

The rings on the curve are the deepest points of the five periods, with their ranks beside them. The curve
itself is drawn from [state frames](/api/v1/docs/terms/state-frame), which are samples taken from time to
time. The deepest points were measured at every tick.

A short fall between two samples is therefore missing from the curve, while its ring shows the full depth.
Where the two differ, the ring is the exact figure.

## When there is nothing to see

- **No ranks:** the account never fell below its peak on the bars shown, or a live session is still
  running. A session writes these figures when it ends.
- **No curve:** the run recorded no state frames. A backtest records them only where its scenario asks for
  them.

The *Layers* panel greys out a layer that has nothing to draw, and the card on its name says why.

## Read on

- [The five deepest drawdown periods](/api/v1/docs/portfolio#the-five-deepest-drawdown-periods-not-only-the-deepest):
  what each figure of a period holds
- [Reading the run chart](/api/v1/docs/viewer-run-chart)
- [Choosing what the chart draws](/api/v1/docs/viewer-layers-panel)
