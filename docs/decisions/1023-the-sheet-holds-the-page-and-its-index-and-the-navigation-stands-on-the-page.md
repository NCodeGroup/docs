# 1023. The sheet holds the page and its index, and the navigation stands on the page

- **Status:** Accepted (amended by 1025)
- **Date:** 2026-12-06
- **Deciders:** NCode Group
- **Supersedes:** 1020
- **Amends:** 1008

## Context

NCode Brand v0.17.0 draws documentation in its calm style (brand ADR-1019 and ADR-1020, the "scene: documentation, in
the calm style" of its `css/base.css`): one framed part, the sheet, with a hairline edge; a site bar and a navigation
of words on the page; flat keys; quiet listings. The brand's stylesheets set no rule for Starlight's markup
([ADR-1008](1008-the-brand-is-vendored-from-an-attested-release-and-the-theme-restyles-only-starlights-markup.md)),
so the theme draws that scene on Starlight's classes.

Starlight fixes the "On this page" index to the window's edge, outside the page (`TwoColumnContent.astro` of
`@astrojs/starlight` 0.43.2, read 2026-12-06), and marks a section in the index only once its heading is within 53 px
of the top of the band it observes, so the index's first entry is not marked while the page's first heading is in
view. Starlight's hero is a grid of two columns from 50rem up, whether or not the page has a hero image.

## Decision

**The theme draws one sheet that holds the page and, at its end, the page's index; the navigation stands on the page
beside it, and a hero with no image is one column.**

`ec.config.mjs` takes `syntax/instrument-code.json`, so a code block is drawn in the page's own theme and not on the
screen, which amends the part of ADR-1008's third decision that names `syntax/instrument-screen.json`.

1. The frame is no wider than `--ncode-frame`, 90rem, in the middle of a wider window: `--ncode-gutter` is the larger of
   `--nc-space-6` and half of what the window leaves. The navigation stands at the gutter, `--sl-sidebar-width` wide;
   the sheet starts `--nc-space-6` after it and `--nc-space-6` under the site bar, and ends at the gutter.
2. `src/components/overrides/TwoColumnContent.astro` puts a `div.ncode-sheet` around the index's `aside` and the
   `.main-pane`, keeping Starlight's class names. From 72rem the sheet is a grid of the page and a 13rem index, which
   is sticky under the site bar.
3. A page's head is its title and its description as the lead, with no breadcrumb: the navigation says where the page
   is.
4. The index's first entry is drawn current by CSS alone, `starlight-toc:not(:has(a[aria-current='true']))
   li:first-child > a`, so no script is added.
5. A hero with no `img`, `picture` or `.hero-html` child is one column at every width. On a landing page beside the
   sidebar, the hero and a `CardGrid` take the width of the page, and every other part keeps to `--sl-content-width`
   by a rule of no specificity, so the brand's measure and a component's own width win.
6. A navigation or index entry is `--nc-control-sm` high; a key, and a link button, is `--nc-control-lg` high.
7. `test/browser.test.mjs` measures the content column at each width the layout check loads and fails when the table
   in `CONTRACT.md` section 7 differs, and checks the sheet, the index, the hero, the landing page's widths and the
   heights of an entry and a key.

## Options considered

- *The sheet in the theme, with a `TwoColumnContent` override* (chosen). The rules name Starlight's
  `.right-sidebar-container`, `.right-sidebar` and `.main-pane`, which is what the theme is for: the rules that
  depend on one Starlight version's markup.
- *Starlight's layout, with the index at the window's edge.* The index stands in an empty column apart from the page it
  belongs to, and the page has no sheet.
- *The brand's `.docs` scene copied as markup.* The brand sets no rule for Starlight's markup (ADR-1008), and a copy
  would leave Starlight's own search, index and menus unstyled.
- *A script that marks the first index entry.* CSS draws the same state with nothing to load and nothing to fail.

## Consequences

- The content column follows the frame, `--sl-sidebar-width`, `--sl-content-pad-x` and the index's width, so beside the
  index it stops at about 51rem, under the 53rem `--sl-content-width`. `CONTRACT.md` section 7 states the measured
  widths, and the browser test fails, naming each number, when a brand release moves them.
- A Starlight release that renames `.right-sidebar-container`, `.main-pane` or the index's markup fails the browser
  tests.
- A page with no index, `tableOfContents: false`, has a column up to the 53rem `--sl-content-width`.

## References

- `src/styles/theme.css`, sections 2 to 7; `src/components/overrides/TwoColumnContent.astro`;
  `test/browser.test.mjs`; `CONTRACT.md` section 7.
- [ADR-1020](1020-the-sidebar-the-page-and-the-page-index-stand-together-in-the-middle-of-a-wide-window-and-a-hero-with-no-image-is-one-column.md):
  the frame and the hero rules this record supersedes.
- [#102](https://github.com/NCodeGroup/docs/issues/102)
