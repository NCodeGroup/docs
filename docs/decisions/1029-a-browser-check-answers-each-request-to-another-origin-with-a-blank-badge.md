# 1029. A browser check answers each request to another origin with a blank badge

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** NCode Group
- **Amends:** 1013

## Context

A page loads images from other origins in two places. The toolchain's landing page
([ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md)) draws the package's badges
(`src/badges.mjs`: img.shields.io, api.scorecard.dev, codecov.io, www.bestpractices.dev and github.com), and loads them
lazily. A library page may write a Markdown image from another origin, which loads eagerly: NCodeGroup/Buffers'
`docs/site/evidence/package.mdx` writes a shields.io dynamic XML badge.

Each check waits for a page differently. The layout check
([ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md))
waits for the load event, 30 s at most (`LOAD_TIMEOUT` in `src/layout/browser.mjs`), and the load event waits for an
eager image. The Playwright tests wait for `networkidle`, 30 s by default, and `networkidle` waits for every request.

img.shields.io answers some badges only after about 30 s, when the service behind them is slow. A probe of the landing
page on 2026-12-07 found `img.shields.io/nuget/v/NCode.Fixture` and the dynamic XML badge still open after 35 s in
three of four loads, while every request to the page's own origin finished in under 250 ms. On the same day, this
repository's CI failed three times: two browser tests timed out navigating to `/Fixture/`, the landing page,
`waiting until "networkidle"`, and the layout check of NCodeGroup/Buffers' site, which `tag-release.yml` builds, failed
on `evidence/package/ did not load in 30 s`. That check failed the same way on a development machine
([#120](https://github.com/NCodeGroup/docs/issues/120)). With every request to another origin answered locally, the
Buffers check passed and the browser tests passed.

`test/landing.test.mjs` answered its badges with an 80 by 20 px SVG image, the size a badge draws at.

## Decision

**The layout check and the repository's browser tests answer every http or https request a page makes to another
origin themselves, with a blank 80 by 20 px SVG image, the size of a badge, so a page loads without the network.**

1. `newPage({ origin })` in `src/layout/browser.mjs` enables the DevTools Fetch domain and fulfils each http or https
   request whose origin is not `origin` with `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"></svg>`
   as `image/svg+xml`. A `data:` URL and any other URL that is not http or https goes on untouched. `checkLayout` in
   `src/layout/check.mjs` passes the origin of the site it serves.
2. `visit(tab, url)` in `test/helpers.mjs` routes the tab's requests with Playwright's `route`, answers the same way,
   and goes to the URL. `test/browser.test.mjs`, `test/landing.test.mjs`, `test/product.test.mjs` and
   `scripts/screenshots.mjs` load their pages with it.
3. The 30-second budgets stay. A page of the site's own origin loads in under a second: with every request to another
   origin answered, the layout check of NCodeGroup/Buffers' site checked its 31 pages in 25 s (measured 2026-12-07).
4. An image from another origin is measured at 80 by 20 px.

## Options considered

- **Re-run a failed job once.** Rejected: a person re-runs it, a library's own release job fails too, and the
  cause stays.
- **Raise the budgets.** Rejected: a page of the site's own origin loads in under a second (Decision item 3), so a
  longer wait only waits on a third party.
- **Load a page once more when it times out.** Rejected: a slow badge stayed slow for every load in the probe.
- **Fail every request to another origin.** Rejected: a failed image is drawn as its alt text, whose width is not a
  badge's, so the check would measure a layout no reader sees.
- **Split `lets no page scroll sideways on a phone` into one test per page.** Rejected: each of its page loads has its
  own 30 s budget.
- **Answer each request with a stand-in image** (chosen): the page loads at the speed of its own origin and keeps a
  badge's size.

## Consequences

- No browser check asks another host for anything, so a 30 s page load points at the page or the change.
- A remote image larger than a badge is measured as 80 by 20 px. A library that needs an image measured serves it from
  its own site.
- The screenshots show blank badges.

## References

- `src/layout/browser.mjs`, `src/layout/check.mjs`, `test/helpers.mjs`, `test/layout.test.mjs`
- [ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md),
  [ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md)
- [#120](https://github.com/NCodeGroup/docs/issues/120)
