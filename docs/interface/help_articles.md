# Help Articles

The articles in `help/` explain the viewer to the person at the screen (viewer#26). Read this before you
write or rename one.

## Who writes which text

Would the sentence still be true if the viewer did not exist? Then it is FiniexTestingIDE's, and the
viewer shows it or links to it and never copies it. Otherwise it is ours: how to read and use a view.

| Text | Whose | Where |
|---|---|---|
| what a figure or a term means | FiniexTestingIDE's | its field catalogue and glossary, on the [word's help card](figures_and_words_on_screen.md#what-a-word-means--the-help-card-of-a-word) |
| what a control does, why an area is empty | ours | `src/hint_registry.ts`, in the bundle: it has to match the control it stands on |
| how to read a view, a word of ours on screen | ours | `help/`, one article each |
| how the viewer is built | ours | `docs/`, for developers, served nowhere |

## How they reach a reader

The viewer delivers no documentation of its own. FiniexTestingIDE's release copies `help/` at a tag of this
repository, and its API serves the articles beside its own: one index, one search, each entry marked with
where it came from (testingide#679, agreed 2026-12-31). It is built there after its 1.6.0, so no server
carries them before that. Until then nothing in the app links to one.

An older server therefore shows older articles, which is why the texts on the controls stay in the bundle.

## The header

```
---
id: viewer-run-chart
article_kind: document
title: Reading the run chart
audience:
- viewer
short_text: >-
  What the marks, lines and strips on the run chart stand for, and how to get from a trade to its candle.
---
```

- `id` starts with `viewer-`, and the file is named like it. The title carries no prefix.
- `article_kind` is `document`, or `term` for a word of ours that stands on screen.
- `audience` is `viewer`, alone.
- `short_text` is one sentence that is complete without the rest.
- `qualifier` is optional and for a term: what stands in brackets behind a word of several meanings.
- No other key: their build refuses one it does not know. A value with a ` #` in it, or one that starts with
  a backtick, stands in quotes.

## The text

- **A link is a served address:** `/api/v1/docs/booking-periods`, `/api/v1/docs/terms/drawdown`, with
  `#heading` for a section, and the same form between our own articles. A dead one refuses their release.
- **Plain Markdown**, without HTML, images or components of the app. `help/` holds articles and no other file.
- **No path, class or issue number**, because the reader can open none of them.
- **A new word of ours is checked against their glossary first**, as for [the glossary](../glossary.md).

`tests/help_articles.test.ts` holds all of this against the captured index and glossary, so a mistake is
found here before their build finds it.
