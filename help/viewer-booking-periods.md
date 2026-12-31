---
id: viewer-booking-periods
article_kind: document
title: Reading the booking period timeline
audience:
- viewer
short_text: >-
  How the timeline above the booking period table is drawn, what its breaks leave out and how its frame is used.
---

# Reading the booking period timeline

What a [booking period](/api/v1/docs/terms/booking-period) is and when one closes, the server's
documentation explains. This page is about the timeline the viewer draws above the table.

## The bars

Each bar is one period, from its opening to its close. Its colour says whether the period ended with a
profit or a loss, and the name stands inside where there is room. Rest the pointer on a bar for all of its
figures.

In a run, one line of bars is one scenario. In a deployment, one line is one session. Only the overview of a
run of many scenarios puts several on one line; the card of a bar names its scenario.

A long run puts a bar on every pixel or two. The bars are then drawn edge to edge, and a line beneath the
timeline says so.

## The breaks

Long stretches in which nothing was booked, such as the months between two test windows, are cut out of the
axis. Otherwise a few hours of trading would be a hairline in an empty year. A break shows where time is
missing, and its label says how much. Where the labels would run into each other, one line sums them up.

On either side of a break the scale is the same, so the lengths of two bars can be compared.

## The frame

Where the bars stand too close to tell them apart, the timeline carries a frame, and a second timeline
beneath draws the framed stretch larger.

- **Move it** by dragging it, or by clicking beside it.
- **Change its length** by dragging an edge, or with *Year*, *Quarter*, *Month* and *Week*. Only lengths
  shorter than the run are offered.
- **On the keyboard** the arrow keys move it a little, and with Shift by its whole length.

In a run of many scenarios the frame is the run's
[window](/api/v1/docs/terms/viewer-window): moving it changes what the scenario list, the trade history, the
orders and the table show as well.

## Two deepest falls, side by side

The column *Max DD* shows the deepest fall inside a single period. A fall that runs on past a close is
deeper than what any one period shows. The card on a unit's total therefore gives the account's own deepest
fall beside it.

## Read on

- [Booking periods](/api/v1/docs/booking-periods): what each figure holds, and which days have a period
- [Reading a drawdown in the viewer](/api/v1/docs/viewer-reading-drawdown)
