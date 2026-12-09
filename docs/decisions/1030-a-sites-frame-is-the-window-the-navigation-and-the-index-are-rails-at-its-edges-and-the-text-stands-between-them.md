# 1030. A site's frame is the window: the navigation and the index are rails at its edges, and the text stands between them

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** NCode Group
- **Supersedes:** 1023
- **Amends:** 1025

## Context

With the calm style of [ADR-1023](1023-the-sheet-holds-the-page-and-its-index-and-the-navigation-stands-on-the-page.md)
live, a site set beside Ghostty's documentation and Claude Code on the web read large and cramped at once: the frame
was capped at 90rem and centred, so a wide window was mostly margin; the sheet was a second surface with margins of
its own; and the landing page's head named the product again above a 52 px headline. NCode Brand v0.27.0 sets
Starlight's measures for a compact frame: a site bar 3.5rem high, a navigation 16rem wide, a content column of 50rem,
the `sheet` colour for Starlight's backgrounds, and a long-form scale a step smaller, with text at 16 px.

## Decision

**The frame is the window: the site bar spans it, the navigation is a rail at its start and the "On this page" index a
rail at its end, the text column stands midway between them on one surface, and the landing page's head is a page's
head.**

1. Nothing caps the frame. `src/styles/theme.css` sets no `--ncode-frame`, `--ncode-gutter` or `--ncode-index-width`:
   the site bar takes Starlight's `--sl-nav-pad-x` at its sides, and the navigation stands at the window's start with
   a hairline at its end.
2. `src/components/overrides/TwoColumnContent.astro` puts a `div.ncode-columns` around the index's `aside` and the
   `.main-pane`. From 72rem, on a page with the navigation, it is a grid of the text's column and a rail as wide as
   the navigation, `--sl-sidebar-width`, kept on a page with no index, so the text column stands in one place on every
   page. Starlight's own margin centres the text in its column; below 72rem the text starts beside the navigation.
3. One surface: the theme sets no background for the site bar, the navigation, the columns or the index's bar on a
   narrow window, so the colour `css/starlight.css` gives Starlight's backgrounds, the brand's `sheet`, shows through.
   No part is framed; hairlines and space set the parts apart.
4. The landing page's head has no package line: its headline is the page's title, set as any title, its line is a
   lead, and the site bar names the product. No page of a documentation site takes the brand's `headline` role, the
   page-not-found page's hero included. This amends ADR-1025's second decision, which put the package's ID first.
5. Every part is set in the brand's compact scale, and the theme states no size of its own: a link button is
   `--nc-control-md` high and `--nc-control-lg` on a phone; a group inside a group in the navigation takes the `nav`
   role, as high as an entry, with its caret; the site bar's mark is 1.5rem high and the product's name takes the
   `minor` role; from 50rem the brand keeps its width in the site bar and the search field gives way first.
6. What ADR-1023 decided and this record keeps: `ec.config.mjs` takes `syntax/instrument-code.json`; a page's head is
   its title and its description as the lead, with no breadcrumb; the index's first entry is drawn current by CSS
   alone; a hero with no `img`, `picture` or `.hero-html` child is one column; and a navigation entry is
   `--nc-control-sm` high.
7. `test/browser.test.mjs` measures the frame at 1440 px and in a 2400 px window, the site bar at 820 px, a group
   inside a group, a page with no index, and the content column at each width the layout check loads, which
   `CONTRACT.md` section 7 states.

## Options considered

From the approved design, which gives each with its reason:

- *The frame is the window, with the rails at its edges* (chosen). A wide window is used, and each rail has one place.
- *A cap of 90rem, centred.* A wide window is mostly margin.
- *A cap at a wider width.* In a still wider window the rails leave the edges again.
- *The text and the index centred together after the navigation.* At 1878 px the index and the band after it read as
  one column about 520 px wide.
- *The index beside the text, or the text beside the navigation.* The room left over ends up between the text and the
  index.
- *A grid only on a page with an index.* The text moves by half a rail between pages.
- *The `page` colour for every part.* It is grey in the light theme; the `sheet` colour is white.
- *A fluid text column.* A longer line is harder to read, so running text keeps the 42rem measure.
- *A content column of 48rem.* Six listings of the live sites that fit at 50rem would scroll sideways.
- *A smaller headline role of its own for the landing page.* One title size on every page is calmer.
- *Rows of 28 px in the navigation.* Cramped: an entry keeps its padding, so a row is 32 px.

## Consequences

- The content column follows the window, `--sl-sidebar-width` and `--sl-content-width`: about 50rem from a window of
  1392 px up, and about 35rem beside the index at 72rem. `CONTRACT.md` section 7 states the measured widths, and the
  browser test fails, naming each number, when a brand release moves them.
- A site changes nothing: it takes the frame with the toolchain's release through its pin.
- A Starlight release that renames `.right-sidebar-container`, `.main-pane`, `.sidebar-pane` or the index's markup
  fails the browser tests.

## References

- `src/styles/theme.css`, sections 2 to 7 and 9; `src/components/overrides/TwoColumnContent.astro`;
  `src/components/overrides/Hero.astro`; `test/browser.test.mjs`; `test/landing.test.mjs`; `CONTRACT.md` section 7.
- [The compact frame's design](https://github.com/NCodeGroup/docs/blob/f62f08032702e23665a350102b2a174ffdbd6a92/sketch/compact/DESIGN.md),
  sections 2 and 3: every option with what it rejected, and every measure.
- [ADR-1023](1023-the-sheet-holds-the-page-and-its-index-and-the-navigation-stands-on-the-page.md): the sheet this
  record supersedes.
- [ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md): the landing page's head this
  record amends.
- [#127](https://github.com/NCodeGroup/docs/issues/127)
