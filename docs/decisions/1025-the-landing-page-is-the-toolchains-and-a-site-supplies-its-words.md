# 1025. The landing page is the toolchain's, and a site supplies its words

- **Status:** Accepted (amended by 1031)
- **Date:** 2026-12-07
- **Deciders:** NCode Group
- **Amends:** 1023

## Context

Each NCode site drew its own landing page: four heroes in four sites, no two the same, and three sets of badges (the
design's survey of 2026-12-06). Starlight 0.43.2's hero is a picture beside its copy, made for a page with no
navigation, while every other page stands in the sheet with its index
([ADR-1023](1023-the-sheet-holds-the-page-and-its-index-and-the-navigation-stands-on-the-page.md)).

## Decision

**The toolchain draws the landing page's hero, its badges and the layout of its situations; a site writes its headline,
its line, its keys and its sections' text, and the build stops on a landing page that draws anything else.**

1. `package` in `site.config.json` names the NuGet package the site documents: `id`, and optionally `project`,
   `workflow`, `coverage` and `bestPractices` (`CONTRACT.md` sections 2 and 3). `resolveLibrary` fills the defaults in
   one place: the project `src/<id>/<id>.csproj`, the workflow `ci.yml` and no coverage.
2. The `Hero` override, in `src/components/overrides/Hero.astro`, draws the landing page's five parts in the sheet,
   beside the page's index: the package's ID (the site's title without `package`), the headline from `hero.title`,
   the line from `hero.tagline` (else the site's `description`), the keys from `hero.actions`, and
   `dotnet add package <id>`, ended by a hairline. Every other page with a hero, such as the 404 page, renders
   Starlight's own hero.
3. `Badges` draws the package's badges in one fixed order, and nothing without `package`; `Situations` lays out the
   page's Markdown list of sentence stems, each completed by the guides that answer it, in section 6 of
   `src/styles/theme.css`. The links stay Markdown, where the link check reads them. `CONTRACT.md` section 7 lists both
   components.
4. The landing page is the `index.mdx` at the root of the content folder, which Starlight gives the id `''`. A folder's
   `index.mdx` is that folder's own page, under the rules of any other page.
5. `src/landing.mjs` checks the landing page from `src/route-data.ts` as it renders: no `hero.image`, its index kept
   (no `tableOfContents: false`, no `template: splash`), a `hero.title`, a `hero.tagline` of one paragraph, at most two
   `hero.actions`, and second-level headings from the list of sections, in order, each at most once, with
   `## Start here` among them. `src/badges.mjs` checks the built landing page for a badge image `Badges` does not draw.
   One message names the page and every rule it breaks.
6. The amendment: no landing page widens its hero or its card grids past the content column, so decision 5 of ADR-1023
   keeps only its rule for a hero with no image. Decision 7 of ADR-1023 keeps its checks of the sheet, the index, the
   404 page's hero and the heights of an entry and a key; `test/landing.test.mjs` measures the landing page's hero,
   index and badges.
7. The rules hold on both master pages ([ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md)): a product's
   landing page is drawn the same way, with no `package` unless it documents one. `CONTRACT.md` section 8 lists the
   failures.
8. `test/landing.test.mjs` and both fixtures test the rules, the badges and the page in a browser.

## Options considered

- *An override drawn from the frontmatter and `site.config.json`* (chosen). The toolchain owns the layout and the build
  checks the words.
- *A hero component each site imports.* A site could leave it out, and the build could not check the page.
- *Starlight's hero restyled.* Its picture column stays, with no place for the package's ID or the install command.
- *Every rule read from the built page.* A message could not name the frontmatter key; only an image can come from a
  site's own component, so only badge images are read there.

## Consequences

- Each library's landing page moves in an issue of its own, and its build stops on each rule it breaks until it does.
- The landing tests rest on three internals of Starlight 0.43.2: `dist/components/Page.astro`, which renders `Hero`
  for a page with `hero`; `dist/components/Hero.astro`, the component the override imports for other pages and whose
  `id="_top"` and `data-page-title` it repeats; and the route's `headings`. A Starlight release that moves one fails
  the landing tests.
- The badges load from their services, which the tests answer locally.
- A heading written as HTML or drawn by a component is not one of the page's sections.

## References

- `src/landing.mjs`, `src/badges.mjs`, `src/components/overrides/Hero.astro`, `src/components/Badges.astro`,
  `src/components/Situations.astro`, `src/route-data.ts`, `src/styles/theme.css` section 6, `test/landing.test.mjs`;
  `CONTRACT.md` sections 2, 3, 7 and 8.
- `node_modules/@astrojs/starlight/dist/components/Page.astro` and `Hero.astro`, Starlight 0.43.2's components the
  override and the landing tests rest on.
- [ADR-1023](1023-the-sheet-holds-the-page-and-its-index-and-the-navigation-stands-on-the-page.md): The sheet holds the page and its index, and the navigation stands on the page
- [ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md): A site is laid out on one of two master pages
- [#104](https://github.com/NCodeGroup/docs/issues/104)
