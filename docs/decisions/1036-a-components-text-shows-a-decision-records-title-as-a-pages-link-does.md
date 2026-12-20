# 1036. A component's text shows a decision record's title as a page's link does

- **Status:** Accepted
- **Date:** 2026-12-13
- **Deciders:** NCode Group
- **Amends:** 1033

## Context

`inline`, which `@ncodegroup/docs/components` exports, marks up the text of the API map's cards and of a site's own
components, such as a matrix drawn from a data file under `_components/data/`
([ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)). A page's
link to one of the library's decision records shows the record's title
([ADR-1033](1033-a-link-to-a-decision-record-shows-the-records-title-read-from-the-librarys-repository.md)), but the
plugin that reads it sees only a page's Markdown, so `inline` renders the same link, `[ADR-<number>](<record>)`, as
the bare number. A site that wants the title in its component's data copies it into each link and checks each copy
itself, as NCodeGroup/Randomness does for its beacon matrix ([#150](https://github.com/NCodeGroup/docs/issues/150)).
A component is rendered by the same build as a page, from the library's checkout, which holds the records.

## Decision

**`inline` shows the title of each decision record its text links, read as a page's link reads it: a link that is
all the text holds reads `ADR-<number>: <title>`, and any other keeps its words and gets `ADR-<number>: <title>` as
its `title` attribute.**

1. A link is a link to a record, and its title is read and marked up, as ADR-1033's first two rules say.
2. A text stands for a list item: a link is all the text holds when the text, trimmed of white space, is that link,
   such as a matrix's cell that names a record. A link in a sentence keeps its words.
3. A link the build cannot place, as ADR-1033's fourth rule lists them, stops the build. The message names the text
   by `inline`'s optional second argument, `where`, such as the API map's file, entry and field, or quotes the text
   when a component gives none.
4. `src/links/decision-titles.mjs` reads the record for a page's links and for `inline` alike, and
   `virtual:ncode-docs/site` gives `inline` the library's folder.

## Options considered

- **Export the record-title helpers, for each site's component to call.** Rejected: each component would decide how
  a link reads, so one record could show two ways on one site, and the API map's text would still show numbers.
- **Keep the number, and let each site copy the title into its data.** Rejected for the reason ADR-1033 rejects it
  for pages: each copy drifts from its record, and each site writes a check of its own.
- **Read the title in `inline`** (chosen): every component's text shows a record as a page does, from data that
  links the record by its number alone.

## Consequences

- A site's component data and its API map link a record by its number and show its title, from the release that
  ships this.
- A link whose text already holds the title, such as `[ADR-1003: <title>](<record>)`, isn't `ADR-<number>` alone,
  so it is left as written.
- `inline` reads the library's files, so it runs where the site is built, in a component's frontmatter or markup,
  and never in a script sent to the browser.

## References

- `src/components/text.ts`, `src/links/decision-titles.mjs`, `test/decisions.test.mjs`, `test/api-map.test.mjs`
- `CONTRACT.md` sections 5 and 7
- [ADR-1033](1033-a-link-to-a-decision-record-shows-the-records-title-read-from-the-librarys-repository.md): A link to a decision record shows the record's title, read from the library's repository
- [ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md): A site's navigation has one shape, and a site cannot replace a part the toolchain ships
- [#150](https://github.com/NCodeGroup/docs/issues/150)
