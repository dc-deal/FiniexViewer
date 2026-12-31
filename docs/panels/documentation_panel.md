# Documentation Panel

FiniexTestingIDE's documentation, read inside the viewer (viewer#26): the index of what the server
carries, its search, and one document at a time. Read this before you change `DocumentationView.vue`,
`src/components/docs/` or `docs_store.ts`.

```
[≡ Documentation]
 [ Search the documentation                                  ]
 [Back]  Run summary                                  [Index]
 ─────── The R figures, and when they are null ───────
 `expectancy` is the mean R. It is null when no trade of the run has an R …
 See nulls for how to render the absence, and run kinds for why a unit is an account.
```

## Where it comes from

Three routes of contract 22, described in their own document (`/api/v1/docs/docs`):

- `GET /docs` — every document with its title, a summary and the routes it describes;
- `GET /docs/{name}` — one document as markdown, the API's only answer that is not JSON;
- `GET /docs/search?q=…` — *passages*, their word for the text under one heading, best first.

The index and each document are read once and kept until the page is loaded anew, which switching the
server does. The words are theirs, so they pass through no `t()`; the ones around them are ours.

## How a reader moves

- **One panel, opened from the Panels menu.** It follows no link and chooses none: the documentation
  is the server's, whatever run is on show.
- **The search asks the server** once the typing rests, and an answer to an older question is dropped.
  The order is theirs and the score is not shown, because it compares nothing between two questions.
  *No document uses: …* names their `terms_not_matched`: the documentation calls the thing something
  else. Where nothing matched, the count of passages searched says that something was.
- **A passage opens its document at its heading**, found by the line the passage names. The heading
  gets a dashed mark, since one near the end cannot be scrolled to the top.
- **A link is followed inside the panel** — to a document, the index, or a heading. A link that leaves
  the served set stands as its words alone; there was none on 2026-12-27.
- **Back** returns to where the reader stood, the question and the scroll included. **Index** lists
  every document again and clears the search.
- **The document on show is kept** as `document` in the panel's own view, so a reload finds it. It is
  the one thing there that says WHAT is shown: no link carries a document. A named layout leaves it out.

## How a document is drawn

`doc_markdown.ts` turns the markdown into HTML with markdown-it and marks what the panel needs;
`DocBody.vue` styles it.

- **One text size.** The title stands in the panel's line, `##` is a rule through the middle, `###` is
  in capitals.
- **A table and a block of code scroll in a box of their own**, never the panel.
- **HTML in a source shows as text.** Their prose writes placeholders such as `<run_id>`.
- **Every heading carries its line and its anchor**, the anchor built the way their own `#…` links are
  written.

markdown-it is loaded with the panel, not with the page.

## From a word

*More* on a word's help card asks for a place here, a document and a heading by its text
(`docs_store.want`), and brings the panel to the front, opened where the reader had closed it. The step
counts like any other, so *Back* returns to what was read before. A heading the document no longer has
opens it at its start. See
[What a word means](../interface/figures_and_words_on_screen.md#what-a-word-means--the-help-card-of-a-word).

The viewer's own [help articles](../interface/help_articles.md) will stand in the same index and search once
the server carries them.
