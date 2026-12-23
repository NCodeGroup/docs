# 1053. The layout check loads a second phone and fails a page that scrolls sideways

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** NCode Group
- **Amends:** 1013

## Context

The layout check compares the box of each element of a page with its content column at 1440, 1280, 1024 and 390 px
([ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md)).
A word wider than its box, such as a URL, does not widen a box whose overflow is visible: the box keeps its place, the
word runs out of it, and the check passes. [#160](https://github.com/NCodeGroup/docs/issues/160) is such a page: a URL
31 px wider than its cell of an API map passes at 390 px, and at 375 px, the width of a common phone, it reaches past
the window and the whole page scrolls sideways.

A page scrolls sideways when the `scrollWidth` of its root element is more than its `clientWidth`. The browser counts
text that runs out of its box in the first, whatever element holds it, and leaves out what a scroll container holds.
Measured 2026-12-22 on the sites of five libraries built with this toolchain, that finds one page at 375 px and none
at 390 px: the title of a callout on NCode.Buffers' site, a part this toolchain draws, whose code did not break.

## Decision

**The layout check also loads each page at 375 px, and at each width it fails a page that scrolls sideways by more
than 1 px, naming the text that reaches farthest.**

1. A page is loaded at 1440, 1280, 1024, 390 and 375 px. Each measurement of ADR-1013 is made at 375 px too.
2. A page fails when `scrollWidth - clientWidth` of its root element is more than 1 px, the tolerance of ADR-1013.
3. The message names the element whose text ends farthest past the window, with the heading it is under. Text inside an
   element whose `overflow-x` is not `visible` is passed over, since it moves no page. When no text is past the window,
   the message names the page.
4. A page whose farthest text is inside an element already reported for leaving its column is not reported again, so
   one cause gives one problem.

## Options considered

- **Only a narrower phone.** Rejected: the box of a word that runs out of it stays inside its column at any width.
- **Every text measured against its box or its column, at every width.** Rejected: it fails a word that overhangs a box
  by a few px inside the page's own margin, which no reader sees, and it needs an exemption for each part that lets its
  text run out on purpose.
- **Failing the page without naming a text.** Rejected: an author would look for one word on a long page.
- **The page's own width, with the farthest text named** (chosen).

## Consequences

- A long word that would make a phone's page scroll sideways fails its pull request, and the message says where it is.
- A site that passes at 390 px can fail at 375 px when it takes the release that has this check.
- Each page loads five times.
- A word that runs out of its box but stays inside the window is not reported.

## References

- `src/layout/check.mjs`, `scripts/site.mjs`, `test/layout.test.mjs`
- `CONTRACT.md` sections 7 and 8
- [ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md):
  The site workflow loads each page in a browser and fails an element that leaves its content column
- [#160](https://github.com/NCodeGroup/docs/issues/160)
