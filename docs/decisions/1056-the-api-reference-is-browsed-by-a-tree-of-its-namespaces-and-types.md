# 1056. The API reference is browsed by a tree of its namespaces and types

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** NCode Group
- **Amends:** 1031, 1034, 1042, 1052

## Context

A page of a site's API reference has the reference's own rail
([ADR-1055](1055-a-sites-api-reference-is-a-section-of-the-rail.md)). NCodeGroup/brand draws that rail and the
breadcrumb above a page's title in `css/reference.css`: a tree of `details` elements and links, a mark of each type's
kind, a filter, the rail's heading and the breadcrumb, whose markup its specimen `specimens/reference-navigation.html`
gives, and leaves to the renderer what the tree holds and what the filter searches
([NCodeGroup/brand ADR-1034](https://github.com/NCodeGroup/brand/blob/HEAD/docs/decisions/1034-the-api-reference-is-browsed-by-a-tree-of-disclosures-and-a-breadcrumb.md)).
A library's namespaces mostly share a start, nest several levels deep, and can be declared by more than one package,
and its names, a type's above all, can be longer than the rail.

The toolchain adds the reference's namespaces to the navigation as a group `API`, and no type is an entry of it
([ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md)).
The layout check fails a navigation label that takes more than one line
([ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md)), and lets a namespace's
label wrap
([ADR-1052](1052-long-reference-names-break-between-words-and-a-namespaces-label-may-wrap.md)).

## Decision

**The toolchain draws the reference's rail with the brand's parts, a tree that follows the namespaces' names, a
filter of types and members and a breadcrumb, and states no style of its own for them.**

1. The tree follows the namespaces' names. A namespace stands under the longest other namespace of the reference
   whose name it extends, labelled with the rest of its name, so `NCode.Secrets.AwsKms.Facades` is `Facades` under
   `AwsKms` under `NCode.Secrets`. The namespaces under no other stand under their longest common start, in whole
   segments, labelled with it in full, a branch with no page when no namespace has that name; without a common start,
   each of them is a branch of the top, labelled in full. The global namespace is the last branch.
2. A namespace is a branch whose first row, `Overview`, leads to its page, then its namespaces, then its types, each
   group in the order the reference's index and a namespace's page give names: alphabetical, ignoring case, then as
   written. A type is a link with the brand's mark of its kind: `class`, `struct`, `interface`, `record` for a record
   class or a record struct, `enum`, `delegate`, or `extensions` for a class that declares extension blocks. A
   namespace that several packages declare is one branch, whose types come from each.
3. On a page's first load the branches that hold the page are open and the rest are closed. A reader's changes are
   kept as a group's of the navigation are.
4. The filter narrows the tree by the names of types and of members as the reader types, ignoring case, and its note
   says how many match. It searches `/reference/api/filter.json`, which the build writes from the reference model
   beside the pages and the browser loads when the field is first focused. A member that matches is a row of its own
   under its type, which leads to its type's page at the member's anchor. `/` focuses the field. The filter needs a
   script, so without one it is hidden, and the tree still opens and closes.
5. A page of a namespace or a type opens with a breadcrumb: its package, which leads to the package's section of the
   index, its namespace and its type. A namespace that several packages declare names each of them in its first
   item. The index has none. This amends ADR-1031, whose sixth decision gives a page's head no breadcrumb.
6. A label of the tree never wraps. One too long for the rail ends in an ellipsis and holds its whole name, which a
   hovered or focused row shows, and a page's heading always shows the whole name. The layout check fails a label of
   the tree that takes more than one line, and one that is cut and does not show its whole name while its row has
   the focus. This amends ADR-1034, and withdraws the third and fourth decisions of ADR-1052, as ADR-1055 does.
7. The brand's `css/reference.css` draws every part, and `src/styles/theme.css` keeps its rules for Starlight's
   navigation to Starlight's own list, so they leave the rail alone. The marks of the kinds and the rail's icons are
   symbols of the brand's `icons/sprite.svg`, vendored with the release, and each page of the reference holds the
   ones it draws. This amends ADR-1042: the toolchain draws the tree in the place of the group `API`, a type is an
   entry of it, and a site still writes no entry for the reference.

## Options considered

- **The namespaces nested, the types left to their namespace's page.** Rejected: a reader on a type's page sees none
  of its neighbours, and the brand's tree has a row for each type.
- **A tree whose levels are the packages.** Rejected: a namespace that several packages declare would stand twice,
  and the breadcrumb names a type's package already.
- **Names in ordinal order, by their code units.** Rejected: the brand's guide, the reference's index and a namespace's
  page list names alphabetically, and a reader finds one order in every part.
- **A filter over the site's search index.** Rejected: Pagefind finds words in pages, not a member's name, and
  answers a query with pages rather than the tree's rows.
- **A tree that follows the namespaces' names, a filter of its own index, and the breadcrumb** (chosen).

## Consequences

- The filter's index grows with the members of a library, and loads once, when the field is first focused.
- A label too long for the rail is cut, so its end shows only while its row is hovered or focused, and on the page.
- A library's namespaces, types and members need no change for its reference to pass the layout check.

## References

- `src/reference/tree.mjs`, `src/components/reference/Rail.astro`, `src/components/reference/Branch.astro`,
  `src/components/reference/filter.ts`, `src/pages/reference-filter.ts`, `src/components/reference/Head.astro`,
  `src/layout/check.mjs`, `src/styles/theme.css`
- `CONTRACT.md` sections 5 and 8
- [ADR-1031](1031-a-sites-frame-is-the-window-the-navigation-and-the-index-are-rails-at-its-edges-and-the-text-stands-between-them.md):
  A site's frame is the window: the navigation and the index are rails at its edges, and the text stands between them
- [ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md): The layout check fails a
  navigation label that takes more than one line
- [ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md):
  A site turns its API reference on in its configuration, and the reference's pages stand under /reference/api/
- [ADR-1052](1052-long-reference-names-break-between-words-and-a-namespaces-label-may-wrap.md): Long reference names
  break between words, and a namespace's label may wrap
- [ADR-1055](1055-a-sites-api-reference-is-a-section-of-the-rail.md): A site's API reference is a section of the rail
- [NCodeGroup/brand ADR-1034](https://github.com/NCodeGroup/brand/blob/HEAD/docs/decisions/1034-the-api-reference-is-browsed-by-a-tree-of-disclosures-and-a-breadcrumb.md):
  The API reference is browsed by a tree of disclosures and a breadcrumb
- [#189](https://github.com/NCodeGroup/docs/issues/189)
