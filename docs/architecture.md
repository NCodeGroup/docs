# Architecture

How NCode Docs is built. [assurance-case.md](assurance-case.md) explains why the design meets its security
requirements.

## Components

A library's `.github/workflows/docs.yml` calls `.github/workflows/site.yml` at a pinned commit of this repository. Its
build job checks out the library and the toolchain, installs the locked packages and runs `scripts/site.mjs`, which
copies the library's content folder into a folder of the run's own, has the extractor read the library's projects when
the site has an API reference, and runs Astro there. A maintainer runs the same script beside a clone of a library, with
`pnpm run dev` or `pnpm run site`, and from a library's checkout or any worktree of it with the launcher
`build/site.mjs`.

```mermaid
flowchart LR
  caller["Library's docs.yml"] --> build["build job of site.yml"]
  build --> install["pnpm install --frozen-lockfile --prod --ignore-scripts"] --> script["scripts/site.mjs"]
  local["pnpm run dev or pnpm run site"] --> script
  launcher["node build/site.mjs in a library"] --> script
  script --> extractor["The extractor, for a site with apiReference"] --> astro
  script --> astro["Astro and Starlight, with the toolchain's plugins"]
  astro --> artifact["github-pages artifact"]
  artifact --> deploy["deploy job of site.yml"] --> pages["The library's GitHub Pages"]
```

| Component | Role |
| --- | --- |
| Reusable workflow (`.github/workflows/site.yml`) | Two jobs: `build` checks out the library and the toolchain at the pinned commit, installs the packages and, for a site with an API reference, the .NET SDKs `scripts/reference-sdks.mjs` names, builds and uploads the site; `deploy` hands the artifact to GitHub Pages, from the library's default branch only |
| Site script (`scripts/site.mjs`) | Checks its arguments, resolves the library, checks the samples, the `requiredHeadings` rules and the components' tokens before Astro starts, takes its output folder's lock, makes a folder of its own under `.runs/` (`src/runs.mjs`), copies the content folder to `src/content/docs/` there, with the toolchain's 404 page when the library has none, has `src/reference/extract.mjs` write the reference model there for a site with `apiReference`, and runs `astro build --force`, `dev` or `preview` with that folder as Astro's root, so one checkout runs several commands at once ([ADR-1017](decisions/1017-each-site-command-runs-astro-in-a-folder-of-its-own-so-one-toolchain-checkout-builds-several-sites-at-once.md)); a build writes the site in that folder, and `src/runs.mjs` copies it to the output folder once it is built ([ADR-1054](decisions/1054-a-build-writes-the-site-in-its-runs-folder-and-copies-it-to-the-output-folder.md)); for `check` it serves the built site and loads each page in a browser instead of running Astro |
| Library launcher (`fixture/build/site.mjs`) | A library copies it into its `build/` folder; it finds the toolchain beside the library's main checkout, from the main checkout and from every worktree, and runs `scripts/site.mjs` for the checkout it is in ([ADR-1016](decisions/1016-a-library-runs-the-toolchain-through-a-launcher-it-copies-which-finds-the-toolchain-beside-its-main-checkout.md)) |
| Starter (`src/starter.mjs`, `starter/`) | `pnpm run site new` writes a new site into a library: `docs/site/` from `starter/`, the launcher and the caller workflow from `fixture/`, the workflow pinned to the nearest version tag reachable from the toolchain checkout's `HEAD`; it writes nothing over a site ([ADR-1027](decisions/1027-a-new-site-starts-from-the-starter-that-site-new-writes.md)) |
| Library settings (`src/library.mjs`, `src/json-schema.mjs`, `src/sidebar.mjs`, `schema/site.config.schema.json`) | Reads `DOCS_LIBRARY` and `DOCS_CONTENT`, checks `site.config.json` against the schema, resolves the sample globs to files inside the library, lists the pages (`listPages`, `pageSlug`), reads the commit the site is built from (`readCommit`), and dates each page with one `git log` |
| Astro project (`astro.config.mjs`, `src/integration.mjs`, `src/content.config.ts`, `src/pages/404.astro`) | Configures Starlight from the library's settings: the base path from `SITE_URL` or `site.url`, the Markdown plugins, the link checks, and the import aliases `@ncodegroup/docs/components`, `@site/components/` and `@site/assets/`; and renders the 404 page, the library's or the toolchain's, in place of Starlight's own 404 route ([ADR-1006](decisions/1006-the-toolchain-renders-the-404-page-and-supplies-one-when-a-library-has-none.md)). Astro hands a Sätteri plugin a Markdown page's text with its frontmatter removed, and an MDX page's with its frontmatter blanked by spaces and its line breaks kept, so a plugin that maps a position to a line of the page's file, as `src/diagrams/mermaid.mjs` does, can't search the file for the text it was given on an MDX page, whose positions are already the file's lines |
| Samples and repository files (`src/snippets/`, `src/includes/`) | Reads the regions of the sample files and fills each `snippet=Key` block, and reads the repository files pages name and fills each `file=` block with a link to its lines ([ADR-1002](decisions/1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md), [ADR-1010](decisions/1010-a-page-shows-a-repository-file-or-the-lines-between-two-texts-of-it-when-the-site-is-built.md)) |
| Required headings (`src/headings/`) | Checks the rules of `requiredHeadings` against the library's pages before Astro starts, and each rendered page's headings against them ([ADR-1011](decisions/1011-a-site-can-require-headings-on-the-pages-a-glob-names-and-the-build-fails-a-page-without-them.md)) |
| Component tokens (`src/brand/`) | Checks the brand tokens a library's components (`_components/`) read before Astro starts ([ADR-1012](decisions/1012-the-build-fails-a-library-component-that-reads-a-token-the-brand-does-not-offer.md)) |
| API map and shipped names (`src/api-map.mjs`, `schema/api-map.schema.json`, `src/shipped.mjs`) | Checks a site's API map file and the names of its components before Astro starts, and hands the map to `ApiMap` ([ADR-1026](decisions/1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)) |
| Extractor (`extractor/`, `schema/api-reference.schema.json`, `vendor/dotnet/`, `scripts/dotnet-pages.mjs`, `global.json`) | A .NET tool that reads the public API of a library's packages from their projects with Roslyn, extension blocks as declared, and writes it with its documentation as a JSON model ([ADR-1038](decisions/1038-the-references-extractor-is-a-dotnet-tool-written-in-csharp-on-roslyn.md), [ADR-1041](decisions/1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md)): `Library.cs` restores and loads each project with the SDK the library's `global.json` names, `ApiReader.cs` reads its types and members, `Declarations.cs` writes each declaration, `DocumentationReader.cs` reads each comment, with what `Inheritance.cs` finds for its `<inheritdoc>`, `References.cs` resolves each reference to an entry of the model or, through `DotnetPages.cs`, to a page of the .NET documentation, which it finds in the copy `pnpm run update:dotnet-pages` writes ([ADR-1047](decisions/1047-a-dotnet-types-page-comes-from-a-pinned-copy-of-microsofts-map.md), [ADR-1048](decisions/1048-the-model-holds-resolved-references-and-what-an-inheritdoc-takes.md)), and `PublicApiFiles.cs` compares the types with the PublicAPI files. `src/reference/extract.mjs` finds the .NET SDK each `global.json` names, builds the tool in the run's folder and runs it for a site with `apiReference` ([ADR-1051](decisions/1051-a-sites-build-runs-the-extractor-itself-and-the-workflows-install-the-sdks-it-needs.md)) |
| API reference (`src/reference/`, `src/components/reference/`, `src/pages/reference.astro`, `src/pages/reference-filter.ts`, `src/styles/reference.css`) | Draws the model the extractor wrote for the build, or the one `--reference` or `DOCS_REFERENCE` names, as pages of the site: `model.mjs` checks the file, its version and the links and code of its documentation before Astro starts, `pages.mjs` works out each page, its sections and its anchors, `tree.mjs` the rail's tree, a page's breadcrumb and the filter's index, `markup.mjs` writes names, declarations and sentences as HTML, a long name with a break between its words, the components write the markup the brand's `css/reference.css` draws, the rail among them, which `src/components/overrides/Sidebar.astro` shows in the place of the navigation, and the routes `src/integration.mjs` injects make the pages under `/reference/api/` and the filter's index beside them ([ADR-1042](decisions/1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md), [ADR-1045](decisions/1045-the-reference-pages-are-drawn-by-the-brands-stylesheet.md), [ADR-1049](decisions/1049-the-toolchain-gives-the-brands-reference-parts-their-place-and-the-layout-check-gives-them-one-bleed-before-the-text.md), [ADR-1050](decisions/1050-a-sites-build-takes-its-reference-model-as-a-file-and-draws-it-on-pages-of-the-toolchains-own.md), [ADR-1052](decisions/1052-long-reference-names-break-between-words-and-a-namespaces-label-may-wrap.md), [ADR-1055](decisions/1055-a-sites-api-reference-is-a-section-of-the-rail.md), [ADR-1056](decisions/1056-the-api-reference-is-browsed-by-a-tree-of-its-namespaces-and-types.md)) |
| Links (`src/links/`, `starlight-links-validator`) | Adds the base path to the links an author writes, shows the title of a link to a decision record, on a page and in the text `inline` marks up, fails the build on a broken link, and reads every built page for a link outside the base path, and each page of the API reference for a link to a heading its page lacks ([ADR-1003](decisions/1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md), [ADR-1033](decisions/1033-a-link-to-a-decision-record-shows-the-records-title-read-from-the-librarys-repository.md), [ADR-1036](decisions/1036-a-components-text-shows-a-decision-records-title-as-a-pages-link-does.md)) |
| Landing page (`src/landing.mjs`, `src/badges.mjs`) | The landing page's rules, which the route middleware checks as it renders, the package's badges `Badges` draws, and the check of the built landing page for a badge image `Badges` does not draw ([ADR-1025](decisions/1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md)) |
| Layout check (`src/layout/`) | Serves a built site under its base path, drives a Chromium-based browser over its DevTools pipe at 1440, 1280, 1024, 390 and 375 px, and reports each element of a page's content column that leaves it or hides part of its content sideways, each page that scrolls sideways, each label of the navigation or of the API reference's tree that takes more than one line, each label of that tree that is cut and that its focused row does not show whole, and each inline component marked `data-inline` that stands apart from its sentence, answering each request to another origin with a blank badge-sized image ([ADR-1013](decisions/1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md), [ADR-1053](decisions/1053-the-layout-check-loads-a-second-phone-and-fails-a-page-that-scrolls-sideways.md), [ADR-1018](decisions/1018-the-layout-check-fails-an-inline-component-that-stands-apart-from-its-sentence.md), [ADR-1034](decisions/1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md), [ADR-1056](decisions/1056-the-api-reference-is-browsed-by-a-tree-of-its-namespaces-and-types.md), [ADR-1029](decisions/1029-a-browser-check-answers-each-request-to-another-origin-with-a-blank-badge.md)) |
| Route middleware (`src/route-data.ts`) | Adds the base path to frontmatter links, sets each page's edit link and "last updated" date from the library's repository, and stops the build on a landing page that breaks one of its rules (`src/landing.mjs`) |
| Code blocks (`ec.config.mjs`, `src/highlighting/`) | Expressive Code's syntax theme, the brand's `syntax/instrument-code.json`, a frame on the brand's `code-*` roles, with an inserted or deleted line in its success or danger colours, and Shiki's C# grammar with two rules for C# 14 extension blocks ([ADR-1004](decisions/1004-the-csharp-grammar-is-patched-at-build-time-for-extension-blocks.md)) |
| Diagrams (`src/diagrams/`, `mermaid`) | Draws each `mermaid` code block as an SVG in its page with the `mermaid` package, in Node.js, before Expressive Code sees it, in the brand's sans-serif, measured with a table `mermaid font-table` makes from the brand's font file, and in the brand's colours through the `--mermaid-*` properties `src/styles/theme.css` sets, and stops the build on a diagram Mermaid cannot read, naming the page's file and line ([ADR-1058](decisions/1058-a-mermaid-diagram-is-drawn-when-the-site-is-built.md)); lays each diagram out to fit the content column and again to fit a phone, of which the figure's width shows one ([ADR-1059](decisions/1059-a-diagram-is-laid-out-to-fit-the-content-column-and-a-phone-when-the-site-is-built.md)) |
| Theme (`src/styles/theme.css`, `src/tables/`, `src/components/`, `vendor/brand/`) | The brand's tokens, fonts, Starlight mapping, syntax theme, marks and icons, vendored from a release of NCodeGroup/brand ([ADR-1008](decisions/1008-the-brand-is-vendored-from-an-attested-release-and-the-theme-restyles-only-starlights-markup.md)), the stylesheet that restyles Starlight's markup in the brand's type roles, with running text in the `reading` role on the brand's measure, and stacks a table on a phone, the Markdown plugin that labels each table cell with its column's name for that ([ADR-1007](decisions/1007-a-markdown-table-stacks-on-a-phone-with-its-cells-labelled-when-the-site-is-built.md)), the shared components and five Starlight overrides for every site, one of which lays out the text and its index as two columns ([ADR-1031](decisions/1031-a-sites-frame-is-the-window-the-navigation-and-the-index-are-rails-at-its-edges-and-the-text-stands-between-them.md)) and one of which draws the landing page's hero ([ADR-1025](decisions/1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md)), and two for a product's site bar and navigation, the navigation override also for a site with an API reference, where it shows the reference's own rail, with `src/styles/product.css`, which only a product loads ([ADR-1024](decisions/1024-a-site-is-laid-out-on-one-of-two-master-pages.md)) |
| Brand vendoring (`vendor/brand/vendoring/vendor-brand.mjs`, `vendor/brand/brand.lock.json`) | `pnpm run update:brand` writes the files the lock names, the script itself among them, from a release whose archive `gh attestation verify` proves; `pnpm run check:vendor` fails, with no network, when a vendored file differs from the SHA-256 the lock pins |
| Brand watch (`.github/workflows/brand-watch.yml`, `scripts/brand-watch.mjs`) | Every day, compares the release the lock pins with NCodeGroup/brand's newest release, keeps one open `brand-update` issue while the lock is behind, and closes it once the lock pins the newest release |
| Listed sites (`consumers.json`, `schema/consumers.schema.json`, `scripts/consumers.mjs`) | The NCode sites CI builds: the script checks the list against its schema and that it names each repository once, and prints the matrix of `ci.yml`'s `site` job, which builds each site's default branch with the commit under test and runs the layout check on it ([ADR-1028](decisions/1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md)) |
| Fixture and tests (`fixture/`, `fixture-product/`, `test/`, `scripts/screenshots.mjs`) | A stand-in library that `pnpm run build` builds; a stand-in product site the tests build; the `node:test` suites, which build both, build broken copies of them and run the extractor on the library's packages; and screenshots of its pages and of the API reference's rail, to check a theme change |
| Toolchain prelude (`scripts/Use-Toolchain.ps1`) | AGENTS.md's Landing prelude: puts the `.node-version` release of Node.js on `PATH` through `.template/Use-Node.ps1`, and, when the `dotnet` on `PATH` has no SDK `global.json` accepts, the user-profile install of the .NET SDK |

## Design Rules

- A library holds its content only. The toolchain, its packages and the workflow live here, and one pinned commit
  selects them together
  ([ADR-1001](decisions/1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md));
  [CONTRACT.md](../CONTRACT.md) is the interface between the two.
- The job that runs the packages and a library's pages holds no write permission, and the job that deploys runs no code
  of the library or the toolchain
  ([ADR-1001](decisions/1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md)).
- No job restores or saves a cache, and every build is a full build
  ([ADR-1001](decisions/1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md),
  [ADR-1002](decisions/1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md)).
- A sample, an included file, a required heading, a component token or a link the build cannot place fails the build,
  never a warning, and the message names the file as its author knows it
  ([ADR-1002](decisions/1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md),
  [ADR-1010](decisions/1010-a-page-shows-a-repository-file-or-the-lines-between-two-texts-of-it-when-the-site-is-built.md),
  [ADR-1011](decisions/1011-a-site-can-require-headings-on-the-pages-a-glob-names-and-the-build-fails-a-page-without-them.md),
  [ADR-1012](decisions/1012-the-build-fails-a-library-component-that-reads-a-token-the-brand-does-not-offer.md),
  [ADR-1003](decisions/1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md)).
- A reference model of another version, or one whose documentation links nothing the site has, stops the build before
  Astro starts, and no page of the reference is a file
  ([ADR-1041](decisions/1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md),
  [ADR-1050](decisions/1050-a-sites-build-takes-its-reference-model-as-a-file-and-draws-it-on-pages-of-the-toolchains-own.md)).
- The extractor stops on a public type or member without a `<summary>`, a `cref`, `<seealso>` or `<inheritdoc>` that
  names nothing, a type the PublicAPI files declare and the model lacks, a project without those files, and
  documentation the model has no place for, never with a warning, and the message names the file, and the line where it
  has one
  ([ADR-1043](decisions/1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md),
  [ADR-1046](decisions/1046-the-reference-holds-what-a-packages-user-can-reach-and-a-comment-it-has-no-place-for-stops-the-build.md),
  [ADR-1048](decisions/1048-the-model-holds-resolved-references-and-what-an-inheritdoc-takes.md)).
- Sites use Starlight's core with one add-on, the link validator, and a package is added only for what every library's
  site needs
  ([ADR-1000](decisions/1000-library-sites-are-built-with-astro-starlight-core-only.md)). Biome is a devDependency,
  which the workflow's install leaves out
  ([ADR-1005](decisions/1005-biome-lints-astro-components-without-formatting-them.md)).
- The C# grammar patch steps aside when the grammar has a rule of its own for extension blocks, and stops the build
  when a rule it builds on is missing
  ([ADR-1004](decisions/1004-the-csharp-grammar-is-patched-at-build-time-for-extension-blocks.md)).
- The build writes nothing to the library: it reads a copy of the content folder in a folder of the run's own, which git
  ignores and which is removed when the command ends.
- Vendored files are never edited here: a release of NCodeGroup/brand replaces them whole. `src/styles/theme.css` and
  `ec.config.mjs` read only the brand's public tokens and the Starlight properties `css/starlight.css` sets, never a
  step of a colour ramp or of the type scale, and state no colour of their own.
- Decisions the design rests on are recorded in [decisions/](decisions/README.md).

## Build and Release

CI runs the project's commands on every pull request (`.github/workflows/ci.yml`), and builds each NCode site that
`consumers.json` lists, at the site's default branch, with the pull request's toolchain, then runs the layout check on
it; the check `Every NCode site builds` passes only when every site does
([ADR-1028](decisions/1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md)). CI's job `Test on Windows`
runs `pnpm run test` on a Windows runner as well, so a test that fails only on Windows fails CI. `AGENTS.md`'s Landing
section sets `release: tag+release`, so `.github/workflows/tag-release.yml` runs CI again on a release's commit, then
tags and publishes the release as its pull request merges, as
[ADR-0016](decisions/project-template/0016-releases-are-tagged-and-published-when-their-pull-request-merges.md) records.
