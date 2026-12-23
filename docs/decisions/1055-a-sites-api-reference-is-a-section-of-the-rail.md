# 1055. A site's API reference is a section of the rail

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** NCode Group
- **Amends:** 1026, 1052

## Context

A site's navigation has one shape
([ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)), and the
toolchain adds a site's API reference to its last group as a group `API`: the reference's index, then one entry for
each namespace
([ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md)).
A namespace's entry leaves out the start it shares with the namespace above it, and its label may wrap
([ADR-1052](1052-long-reference-names-break-between-words-and-a-namespaces-label-may-wrap.md)).

In a library of six packages, nineteen namespaces and eighty types
([#189](https://github.com/NCodeGroup/docs/issues/189)), a package's namespaces and their sub-namespaces stand among
the core ones, no type is in the navigation, and a reader sees neither where a page is nor where its package is.
NCodeGroup/brand gives a reference a rail of its own: a link back to the guides and concepts, the reference's name, a
filter and a tree of namespaces and types, and a breadcrumb above each page's title, all drawn by its
`css/reference.css`
([NCodeGroup/brand ADR-1034](https://github.com/NCodeGroup/brand/blob/HEAD/docs/decisions/1034-the-api-reference-is-browsed-by-a-tree-of-disclosures-and-a-breadcrumb.md)).
A product's navigation already shows one of its sections at a time
([ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md)).

## Decision

**On a page of the API reference the rail is the reference's own; on every other page it is the site's navigation,
whose last group ends with one entry, `API reference`, that leads to the reference's index.**

1. A page of the reference shows in the rail the reference's rail alone: the link back to the site's guides and
   concepts, the reference's name, its filter and its tree
   ([ADR-1056](1056-the-api-reference-is-browsed-by-a-tree-of-its-namespaces-and-types.md)).
2. Every other page shows the site's navigation. Its last group ends with the entry `API reference`, which leads to
   `/reference/api/`. A site writes no entry for the reference in its `sidebar`, and the last group of a site with
   `apiReference` may be empty. This amends ADR-1026, whose navigation ends with the group `API`.
3. The section scopes the rail as a product's sections do: `src/components/overrides/Sidebar.astro`, the override of
   Starlight's sidebar for a product and for a site with a reference, shows the reference's rail on its pages, and a
   product's section or Starlight's own navigation elsewhere. A branch of the tree keeps the state a reader gives it
   as a group of the navigation does, through Starlight's `SidebarPersister`.
4. Every page stays reachable from every other: the link back leads to the landing page, the entry leads to the
   index, and the index and the tree lead to each page of the reference.
5. The third and fourth decisions of ADR-1052 are withdrawn: the navigation has no entry for a namespace, so no label
   leaves out the start of a namespace's name, and none wraps or carries `data-wraps`. Its first two decisions, the
   breaks inside a long name in a page's text, stand. This amends ADR-1052.

## Options considered

- **The tree as the last group of the site's navigation, on every page.** Rejected: a guide's rail would hold a row
  for each namespace and type, a hundred rows under the guides, and the reference's scope, filter and breadcrumb
  would have no place.
- **The namespaces in the navigation, as ADR-1042 has them, and the types on their namespace's page.** Rejected: it is
  the navigation #189 reports, where a reader sees neither where a page is nor where its package is.
- **The reference's own rail on its pages, and one entry for it elsewhere** (chosen). A reader who opens the reference
  sees only the reference, and one step leads back to the guides.

## Consequences

- No page of the reference but its index is an entry of the navigation, so Starlight gives it no link to a previous
  or a next page: the tree leads from page to page.
- A link to a previous or next page keeps the label of its entry, which is never a shortened name.
- A product with a reference shows its list of sections on a page of the reference too, below 50rem.

## References

- `src/components/overrides/Sidebar.astro`, `src/sections.ts`, `src/reference/pages.mjs`, `astro.config.mjs`
- `CONTRACT.md` sections 2 and 5
- [ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md): A site is laid out on one of two master pages
- [ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md): A site's
  navigation has one shape, and a site cannot replace a part the toolchain ships
- [ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md):
  A site turns its API reference on in its configuration, and the reference's pages stand under /reference/api/
- [ADR-1052](1052-long-reference-names-break-between-words-and-a-namespaces-label-may-wrap.md): Long reference names
  break between words, and a namespace's label may wrap
- [ADR-1056](1056-the-api-reference-is-browsed-by-a-tree-of-its-namespaces-and-types.md): The API reference is browsed
  by a tree of its namespaces and types
- [NCodeGroup/brand ADR-1034](https://github.com/NCodeGroup/brand/blob/HEAD/docs/decisions/1034-the-api-reference-is-browsed-by-a-tree-of-disclosures-and-a-breadcrumb.md):
  The API reference is browsed by a tree of disclosures and a breadcrumb
- [#189](https://github.com/NCodeGroup/docs/issues/189)
