# 1049. The toolchain gives the brand's reference parts their place, and the layout check gives them one bleed before the text

- **Status:** Accepted (amended by 1052)
- **Date:** 2026-12-22
- **Deciders:** NCode Group
- **Amends:** 1013, 1045

## Context

A reference page is drawn by the brand's `css/reference.css`, and the toolchain states no style of its own for it
([ADR-1045](1045-the-reference-pages-are-drawn-by-the-brands-stylesheet.md)). That file gives each part its look and no
place: a page's frame, headings, text and listings are the surface's own, as
[NCodeGroup/brand ADR-1033](https://github.com/NCodeGroup/brand/blob/main/docs/decisions/1033-the-brand-ships-api-reference-pages-as-a-stylesheet-and-a-class-contract.md)
says. The brand's specimen
starts a declaration, a table, a list of names and a listing one bleed, `--nc-bleed`, before the text, so that what the
part holds lines up with the text around it, and on a phone it runs a declaration to the window's edges.

The layout check fails an element that starts before its content column
([ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md)),
and it loads the pages the library's content folder holds, where a reference page has no file.

## Decision

**`src/styles/reference.css` says where the brand's reference parts stand on a page, how far before the text each starts
and how much room is around it, and nothing else. The layout check loads the reference's pages too, and measures each of
those parts against a column that starts one bleed earlier.**

1. `src/styles/reference.css` holds margins, paddings and what follows from a listing that reaches the window's edges,
   read from the brand's tokens. It sets no colour, no type and no border of a part the brand draws. This amends
   ADR-1045, under which the toolchain has no stylesheet for the reference.
2. A site without a reference loads neither that file nor the brand's.
3. The layout check lists each page the build wrote under `/reference/api/`, by its address, after the library's own.
   It needs no model for this, so the site workflow's check covers a library's reference as it stands.
4. The room before the text is for four parts alone, by their classes in a page's content: a declaration, a list of
   names, a table and a listing marked `wide`. On a phone it is on both sides. Any other element, and a part that starts
   earlier than one bleed, fails as ADR-1013 says. This amends ADR-1013.

## Options considered

- **Parts that start at the text.** Rejected: what a part holds would then start one bleed after the text it belongs to,
  which is not how the brand's specimen draws the page.
- **The places in the brand's file.** Rejected: that file styles only the elements with its classes, for any surface,
  and a place depends on Starlight's frame and markup.
- **The reference's pages left out of the layout check, or its parts marked as exceptions.** Rejected: a long
  declaration or a wide table is what the check exists to find.
- **A stylesheet of places, and a column one bleed wider for the parts it places** (chosen).

## Consequences

- A brand release that renames one of those classes changes `src/styles/reference.css` and `src/layout/check.mjs` in the
  change that takes it, and the fixture's reference fails the layout check until they follow.
- A namespace's name that takes more than one line in the navigation fails the check
  ([ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md)).

## References

- [ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md): The site workflow loads each page in a browser and fails an element that leaves its content column
- [ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md): The layout check fails a navigation label that takes more than one line
- [ADR-1045](1045-the-reference-pages-are-drawn-by-the-brands-stylesheet.md): The reference pages are drawn by the brand's stylesheet
- [#173](https://github.com/NCodeGroup/docs/issues/173)
