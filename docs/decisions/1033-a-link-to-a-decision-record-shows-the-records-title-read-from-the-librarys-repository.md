# 1033. A link to a decision record shows the record's title, read from the library's repository

- **Status:** Accepted
- **Date:** 2026-12-13
- **Deciders:** NCode Group

## Context

A library's pages cite its decision records by number, as a link to the record on GitHub:
`[ADR-1540](https://github.com/NCodeGroup/Secrets/blob/main/docs/decisions/1540-<slug>.md)`. On 2026-12-13 the sites
`consumers.json` lists held 144 such links, in five of its seven sites, and every one of them had the text
`ADR-<number>` alone. 55 of them were all a list item held, most in a page's closing "Related" list, where they stand
beside links that carry a page's title, such as NCodeGroup/Secrets' `security/what-it-protects` page:

- Trace and measure remote key calls
- ADR-1540
- ADR-1575

A reader who doesn't know the project learns nothing from the number. The record's title says what was decided, and
every record of those seven libraries, 176 on 2026-12-13, starts with its heading, `# <number>. <title>`, as the project
template's record template writes it. The site is built from the library's checkout, which holds the records.

## Decision

**The build reads the title of each decision record a page links, from the library's own `docs/decisions/` folder,
and shows it: a link that is all its list item holds reads `ADR-<number>: <title>`, and any other keeps its words and
gets `ADR-<number>: <title>` as its `title` attribute.**

1. A link is a link to a decision record when its text is `ADR-<number>` and its URL is
   `<repository.url>/blob/<branch or tag>/docs/decisions/<number>-<slug>.md`, the letter case of the URL aside. Every
   other link, such as one to another repository's record or one whose text is other words, is left as it was written.
2. The title is the text after `# <number>. ` on the record's first line. Each span of it between backticks shows as
   code, and the `title` attribute leaves the backticks out.
3. A link is all its list item holds when the item holds nothing else but white space, directly or in its one
   paragraph, as in a loose list. Its text becomes `ADR-<number>: <title>`, so a "Related" list reads as a list of
   titles. A link in a sentence keeps its words, since the sentence was written around the number.
4. A link to a record the library doesn't have, to a record whose first line isn't `# <number>. <title>` with the
   link's number, or whose number isn't the number of the record its URL names, stops the build, naming the page and
   the link (ADR-1003).
5. `src/links/decision-titles.mjs` does it, as a Sätteri hast plugin after the base-path plugin.

## Options considered

- **Each library writes the title into its links.** Rejected: 144 links in five repositories to rewrite, a title
  copied into every page that cites a record, and nothing to catch a copy that drifts from its record.
- **Show the title in every link, in sentences too.** Rejected: a sentence such as "as ADR-1540 says" was written
  around a number, and a title of 20 words in its place breaks it.
- **A `<Decision number={1540} />` component.** Rejected: every page would have to change, and a Markdown link,
  which GitHub renders too, keeps working wherever the page is read.
- **Read the title from the record's page on GitHub.** Rejected: the build would need the network, and the checkout
  already holds the record at the commit being built.
- **Read the title from the library's checkout** (chosen): it adds no file to a library, keeps every link as it is
  written, and fails the build on a link that names a record the library doesn't have.

## Consequences

- A library's "Related" lists read as titles with no change to its pages, from the release that ships this.
- A record's title shows on every page that lists it, so a retitled record changes those pages with no edit to them.
- A link to a record that the library renamed or removed stops the build until the page is fixed.
- Repository Markdown, such as a `README.md`, isn't built by this toolchain, so its links keep their bare numbers.

## References

- `src/links/decision-titles.mjs`, `test/decisions.test.mjs`
- `CONTRACT.md` section 5
- [ADR-1003](1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md):
  the build fails, never warns, on a link it cannot place
