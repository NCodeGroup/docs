# 1035. An API map card names the page that explains its entry by the page's title

- **Status:** Accepted
- **Date:** 2026-12-13
- **Deciders:** NCode Group
- **Amends:** 1026

## Context

`ApiMap` draws each entry of a site's `_components/data/api-map.json` as a card whose Explained on field links the
page the entry's `page` names
([ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)). The
link's text is that path, such as `/start/which-buffer/`, which tells a reader nothing about where the link leads
([#149](https://github.com/NCodeGroup/docs/issues/149)). Every page has a title, which its frontmatter requires and its
head shows, and Starlight's `docs` collection holds each page with its title when the site is built. A link to a
decision record shows the record's title, read from the library's checkout, for the same reason
([ADR-1033](1033-a-link-to-a-decision-record-shows-the-records-title-read-from-the-librarys-repository.md)).

## Decision

**The Explained on link of an API map card shows the title of the page the entry's `page` names, and still leads to
that page.**

1. `ApiMap` reads each page's title from Starlight's `docs` collection, which holds a page by its slug: `/` is the
   page `index`, and `/<path>/` is the page `<path>`, a folder's `index.mdx` being the folder's page.
2. The link's target is the entry's `page` under the base path, and the file keeps its keys: an entry gives no text
   for the link.
3. An entry whose `page` `src/api-map.mjs` accepts but whose page the collection holds under another slug, as for a
   file whose name holds a `.`, stops the build, naming the `<ApiMap>`, the page it is drawn on, the entry and its
   `page`.

## Options considered

- **The path, as the entry writes it.** Rejected: a path says nothing to a reader about the page it leads to.
- **An optional `pageLabel` key, which every entry carries or none does.** Rejected: each site writes a second name
  for each page into its file, and nothing catches one that drifts from the page's title, as ADR-1033 rejects copying
  a record's title into each link.
- **The page's title, read when the site is built** (chosen): no key to add and no text to keep in step, and the link
  reads as the page's own head does.

## Consequences

- Every site's API map shows page titles with no change to its file, from the release that ships this.
- A retitled page changes the cards that link it with no edit to the map.
- A page whose file name Astro turns into another slug can't be named by an entry's `page` until its file is renamed.

## References

- `src/components/ApiMap.astro`, `test/api-map.test.mjs`
- `CONTRACT.md` section 7, `schema/api-map.schema.json`
- [ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md): A site's navigation has one shape, and a site cannot replace a part the toolchain ships
- [ADR-1033](1033-a-link-to-a-decision-record-shows-the-records-title-read-from-the-librarys-repository.md): A link to a decision record shows the record's title, read from the library's repository
- [#149](https://github.com/NCodeGroup/docs/issues/149)
