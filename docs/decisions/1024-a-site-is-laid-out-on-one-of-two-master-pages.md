# 1024. A site is laid out on one of two master pages

- **Status:** Accepted (amended by 1055)
- **Date:** 2026-12-06
- **Deciders:** NCode Group

## Context

A product made of several packages, hosts or images needs its navigation by section, while a library needs one list.
Starlight 0.43.2's header has no place for sections, and its sidebar shows every group. A library's built pages must
not move when a product's layout is added.

## Decision

**A site says its master page with `kind`: a library is laid out by Starlight's own site bar and navigation, and a
product by two overrides and a stylesheet that only a product loads.**

1. `kind` in `site.config.json` is `library` or `product`, and a site that leaves it out is a library.
2. On a product, each top-level group of `sidebar` is a section. The site bar names the sections after the brand, each
   linking its first page: the first slug, folder page or site-absolute `link` at any depth, never an external URL. The
   section that holds the current page is marked `aria-current="true"`.
3. `astro.config.mjs` registers the `Header` and `Sidebar` overrides and adds `src/styles/product.css` for a product
   only, so a library's module graph, markup and stylesheet are Starlight's and its pages are byte for byte the same
   with `kind: library` as without it.
4. The current section is drawn in the text colour at weight 600 over a bold line in the primary text colour; the other
   sections in the secondary text colour, all in the brand's nav role.
5. Below 50rem, where the site bar has no room, the menu lists the sections above the entries.
6. The navigation, which stands on the page beside the sheet
   ([ADR-1023](1023-the-sheet-holds-the-page-and-its-index-and-the-navigation-stands-on-the-page.md)), shows the
   current section's name and its entries. A page that no section holds, one the sidebar does not list, shows the whole
   navigation, and the 404 page, which has no navigation, marks no section.
7. A product section with no page, no slug, folder page or site-absolute `link`, stops the build before Astro starts,
   naming `site.config.json` and the section. A top-level `sidebar` entry that is not a group fails the schema on every
   site.
8. `test/product.test.mjs` builds `fixture-product/`, checks its markup and its layout in a browser at 1440, 800 and
   390 px, and breaks copies of it.

## Options considered

- *`kind` in the configuration* (chosen). The author states the master page.
- *Inferring the master page from the sidebar's shape.* An author cannot see which one they get.
- *One override with a library branch, always registered.* A library's module graph and stylesheet would differ from
  Starlight's own, so its pages would not be byte for byte the same with `kind: library` as without it.
- *A sidebar-topics plugin.* [ADR-1000](1000-library-sites-are-built-with-astro-starlight-core-only.md) builds with
  Starlight core only.

## Consequences

- A Starlight release that changes the header's or the sidebar's markup fails the product browser tests.
- A library's output does not move.
- A product page not in the sidebar shows the whole navigation.
- A section's own groups keep the saved-state index they have in the whole navigation through Starlight's private
  `Symbol.for('starlight-sidebar-group-index')` key in `Astro.locals`, which `SidebarRestorePoint.astro` in Starlight
  0.43.2 counts with and `src/sections.ts` names once as `groupIndexKey`: a Starlight release that changes it fails the
  saved-state index test in `test/product.test.mjs`.

## References

- `src/sections.ts`, `src/product.mjs`, `src/components/overrides/Header.astro`,
  `src/components/overrides/Sidebar.astro`, `src/styles/product.css`, `test/product.test.mjs`; `CONTRACT.md`
  sections 2 and 8.
- [ADR-1000](1000-library-sites-are-built-with-astro-starlight-core-only.md): Library sites are built with Astro Starlight, core only
- [ADR-1023](1023-the-sheet-holds-the-page-and-its-index-and-the-navigation-stands-on-the-page.md): The sheet holds the page and its index, and the navigation stands on the page
- [#103](https://github.com/NCodeGroup/docs/issues/103)
