# Architecture Decision Records

How NCode Docs records its decisions: one short Markdown file per decision, kept in this folder and changed in
the same pull request as the code it explains.

## When to Write One

Write a record for a non-obvious choice that someone would otherwise question again: a design with real alternatives,
a trade-off that looks wrong without its reasons, or a departure from the project template. The conventions themselves
go in `AGENTS.md` or the instruction files it lists; a record explains why a convention is what it is.
`/analyze-decision` compares the options and writes one, in a worktree of its own, where it lands with the plan that
builds it. Work bigger than one plan starts as a design document in `docs/designs/`, from
[its template](../designs/_template.md), and each of its decisions becomes a record here when its phase lands.

## How to Write One

- Copy [0000-template.md](0000-template.md) to `NNNN-kebab-case-title.md`, starting from `1000`. Numbers below 1000
  are the project template's, in [project-template/](project-template/README.md), so an ADR number names one record
  across both folders. `.template/Test-AdrIndex.ps1` fails a new record numbered below 1000; records the project
  already had keep their numbers.
- Take a number no one else holds. Fetch first, then take the next number above both the highest record numbered 1000
  or more on `origin/<default branch>` and any record an open branch, pull request or worktree is writing. Check again
  after rebasing or merging the default branch, and when the number was taken meanwhile, renumber the file, its title,
  its index row and every link to it. Two records never share a number; `.template/Test-AdrIndex.ps1` fails when they
  do.
- Add the record to the index below, in the same change.

## Statuses

- `Proposed`: the decision is open.
- `Accepted`: the decision holds.
- `Deprecated`: the decision no longer applies, and nothing replaces it.
- `Superseded by NNNN`: a later record replaces it whole.

Never rewrite the decision of an accepted record; fixing a typo or a broken link is fine. A changed decision is a new
record, and the old record's status and index row say so. When the new record changes only part of the old one, the old
one stays `Accepted` with a note, "Accepted (amended by NNNN)", and the new one's index row says "(amends NNNN)". A
record amended again keeps each number in its note, in ascending order, such as "Accepted (amended by 0012 and 0015)",
and an index row whose record both amends one and is amended holds both notes, the amends first. The old record's text
is not edited beyond its status line. A record that one record replaces while another changes the rules it held, in the
same change, names both on its status line and index row, "Superseded by NNNN and MMMM", and drops its "(amended by
NNNN)" note: an earlier amendment stays recorded in the amending record's `Amends:` line and its index row.

A superseded record's Status names every record that replaces it, `Superseded by NNNN`, and drops any
`(amended by NNNN)` note: an earlier amendment stays recorded in the amending record's `Amends:` line and its index row.

## What a Record Is

A record is a decision the project made, not an authority. Where an external standard or current security practice
governs, it wins: a record that conflicts with one is superseded to align with it, never cited to justify the
deviation.

## Writing Rules

- Write every section in the present tense, so it reads the same a year later: what is, and why. Avoid words that
  date it, such as "now", "new", "currently", "previously", "originally", "we decided to change" or "the first
  version"; the history belongs in the commit log and in the records a record supersedes.
- Give a volatile fact from outside the project (a price, a quota, a limit, a supported version) its source and the
  date it was read, and mark an estimate as an estimate.
- State no count of something the project's own work changes, such as how many sites, pages, labels or files an
  effect reaches: say what the effect is, and name the issue or the file that lists them, since the next pull
  request can make any such count wrong.
- Name a pinned tool, package, action or template version by the file that pins it, such as a workflow or
  `.copier-answers.yml`, never by its version number, so a routine pin bump leaves the record true.
- Keep a record short, and link to the code, issues and records it depends on rather than restating them.

## The Template's Decisions

The project template's own decisions are in [project-template/](project-template/README.md). Template updates replace
that folder, so a template record is never edited here and keeps its status line whatever a record here decides. To
decide otherwise, write a record here and list the override in `AGENTS.md`. A record that sets a template decision
aside whole says "Supersedes: project-template ADR-NNNN". A record that changes part of one, while the rest of the
template's rule stands, says "Amends: project-template ADR-NNNN", followed by the part it changes when its decision
does not make that plain:
[ADR-1008](1008-the-brand-is-vendored-from-an-attested-release-and-the-theme-restyles-only-starlights-markup.md),
which takes a brand release without the template's three-day wait, says "Amends: 1000, and project-template ADR-0009
for releases of NCodeGroup/brand". The index row of either names no template record: its "(supersedes NNNN)" and
"(amends NNNN)" notes name this folder's records alone.

## Index

One row per record of NCode Docs's own, numbered from 1000; an empty table means it has none. The template's
records are indexed in [project-template/](project-template/README.md).

| ADR | Decision | Status |
| --- | --- | --- |
| [ADR-1000](1000-library-sites-are-built-with-astro-starlight-core-only.md) | Library sites are built with Astro Starlight, core only | Accepted (amended by 1008, 1037, 1058) |
| [ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md) | The toolchain lives in this repository, and a library calls it by one pinned commit | Accepted (amended by 1022) |
| [ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md) | A page includes a compiled sample by its key when the site is built | Accepted |
| [ADR-1003](1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md) | Links are written from the site root, and the build proves none leaves the base path | Accepted |
| [ADR-1004](1004-the-csharp-grammar-is-patched-at-build-time-for-extension-blocks.md) | The C# grammar is patched at build time for extension blocks | Accepted |
| [ADR-1005](1005-biome-lints-astro-components-without-formatting-them.md) | Biome lints the Astro components without formatting them | Accepted (amended by 1022) |
| [ADR-1006](1006-the-toolchain-renders-the-404-page-and-supplies-one-when-a-library-has-none.md) | The toolchain renders the 404 page, and supplies one when a library has none | Accepted |
| [ADR-1007](1007-a-markdown-table-stacks-on-a-phone-with-its-cells-labelled-when-the-site-is-built.md) | A Markdown table stacks on a phone, with its cells labelled when the site is built | Accepted (amended by 1014) |
| [ADR-1008](1008-the-brand-is-vendored-from-an-attested-release-and-the-theme-restyles-only-starlights-markup.md) | The brand is vendored from an attested release, and the theme restyles only Starlight's markup (amends 1000) | Accepted (amended by 1009, 1022, 1023, 1045) |
| [ADR-1009](1009-brands-vendoring-script-is-vendored-and-pinned-in-the-brand-lock.md) | Brand's vendoring script is vendored and pinned in the brand lock (amends 1008) | Accepted (amended by 1022) |
| [ADR-1010](1010-a-page-shows-a-repository-file-or-the-lines-between-two-texts-of-it-when-the-site-is-built.md) | A page shows a repository file, or the lines between two texts of it, when the site is built | Accepted |
| [ADR-1011](1011-a-site-can-require-headings-on-the-pages-a-glob-names-and-the-build-fails-a-page-without-them.md) | A site can require headings on the pages a glob names, and the build fails a page without them | Accepted (amended by 1022) |
| [ADR-1012](1012-the-build-fails-a-library-component-that-reads-a-token-the-brand-does-not-offer.md) | The build fails a library component that reads a token the brand does not offer | Accepted (amended by 1022) |
| [ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md) | The site workflow loads each page in a browser and fails an element that leaves its content column | Accepted (amended by 1015, 1018, 1022, 1029, 1030, 1034, 1049, 1053) |
| [ADR-1014](1014-a-markdown-table-wraps-its-cells-to-fit-the-content-column-and-scrolls-inside-it-when-it-cannot.md) | A Markdown table wraps its cells to fit the content column, and scrolls inside it when it cannot (amends 1007) | Accepted (amended by 1015, 1021) |
| [ADR-1015](1015-a-markdown-table-must-fit-its-content-column-and-the-layout-check-names-one-that-does-not.md) | A Markdown table must fit its content column, and the layout check names one that does not (amends 1013, 1014) | Accepted |
| [ADR-1016](1016-a-library-runs-the-toolchain-through-a-launcher-it-copies-which-finds-the-toolchain-beside-its-main-checkout.md) | A library runs the toolchain through a launcher it copies, which finds the toolchain beside its main checkout | Accepted |
| [ADR-1017](1017-each-site-command-runs-astro-in-a-folder-of-its-own-so-one-toolchain-checkout-builds-several-sites-at-once.md) | Each site command runs Astro in a folder of its own, so one toolchain checkout builds several sites at once | Accepted (amended by 1054) |
| [ADR-1018](1018-the-layout-check-fails-an-inline-component-that-stands-apart-from-its-sentence.md) | The layout check fails an inline component that stands apart from its sentence (amends 1013) | Accepted |
| [ADR-1019](1019-the-toolchain-ships-the-pitfalls-layout-and-contract-md-gives-the-calm-reading-guidance.md) | The toolchain ships the Pitfalls layout, and CONTRACT.md gives the calm-reading guidance | Accepted |
| [ADR-1020](1020-the-sidebar-the-page-and-the-page-index-stand-together-in-the-middle-of-a-wide-window-and-a-hero-with-no-image-is-one-column.md) | The sidebar, the page and the page index stand together in the middle of a wide window, and a hero with no image is one column | Superseded by 1023 |
| [ADR-1021](1021-code-in-a-markdown-table-cell-breaks-only-between-its-words.md) | Code in a Markdown table cell breaks only between its words (amends 1014) | Accepted |
| [ADR-1022](1022-the-toolchain-installs-with-pnpm-and-the-site-workflow-installs-its-production-packages-without-scripts.md) | The toolchain installs with pnpm, and the site workflow installs its production packages without scripts (amends 1001, 1005, 1008, 1009, 1011, 1012, 1013) | Accepted |
| [ADR-1023](1023-the-sheet-holds-the-page-and-its-index-and-the-navigation-stands-on-the-page.md) | The sheet holds the page and its index, and the navigation stands on the page (supersedes 1020, amends 1008) | Superseded by 1031 |
| [ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md) | A site is laid out on one of two master pages | Accepted (amended by 1055) |
| [ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md) | The landing page is the toolchain's, and a site supplies its words (amends 1023) | Accepted (amended by 1031) |
| [ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md) | A site's navigation has one shape, and a site cannot replace a part the toolchain ships | Accepted (amended by 1027, 1035, 1042, 1044, 1055) |
| [ADR-1027](1027-a-new-site-starts-from-the-starter-that-site-new-writes.md) | A new site starts from the starter that site new writes (amends 1026) | Accepted (amended by 1044) |
| [ADR-1028](1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md) | CI builds every listed site with a pull request's toolchain | Accepted |
| [ADR-1029](1029-a-browser-check-answers-each-request-to-another-origin-with-a-blank-badge.md) | A browser check answers each request to another origin with a blank badge (amends 1013) | Accepted |
| [ADR-1030](1030-the-site-workflow-uploads-the-site-for-github-pages-only-once-its-layout-check-passes.md) | The site workflow uploads the site for GitHub Pages only once its layout check passes (amends 1013) | Accepted |
| [ADR-1031](1031-a-sites-frame-is-the-window-the-navigation-and-the-index-are-rails-at-its-edges-and-the-text-stands-between-them.md) | A site's frame is the window: the navigation and the index are rails at its edges, and the text stands between them (supersedes 1023, amends 1025) | Accepted (amended by 1056) |
| [ADR-1033](1033-a-link-to-a-decision-record-shows-the-records-title-read-from-the-librarys-repository.md) | A link to a decision record shows the record's title, read from the library's repository | Accepted (amended by 1036) |
| [ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md) | The layout check fails a navigation label that takes more than one line (amends 1013) | Accepted (amended by 1052, 1056, 1057) |
| [ADR-1035](1035-an-api-map-card-names-the-page-that-explains-its-entry-by-the-pages-title.md) | An API map card names the page that explains its entry by the page's title (amends 1026) | Accepted |
| [ADR-1036](1036-a-components-text-shows-a-decision-records-title-as-a-pages-link-does.md) | A component's text shows a decision record's title as a page's link does (amends 1033) | Accepted |
| [ADR-1037](1037-a-librarys-api-reference-is-generated-by-the-toolchains-own-extractor-and-renderer.md) | A library's API reference is generated by the toolchain's own extractor and renderer (amends 1000) | Accepted |
| [ADR-1038](1038-the-references-extractor-is-a-dotnet-tool-written-in-csharp-on-roslyn.md) | The reference's extractor is a .NET tool written in C# on Roslyn | Accepted |
| [ADR-1039](1039-the-extractors-code-lives-in-this-repository-beside-the-renderer.md) | The extractor's code lives in this repository, beside the renderer | Accepted |
| [ADR-1040](1040-the-extractor-runs-wherever-the-site-is-built-with-the-dotnet-sdk-the-librarys-global-json-pins.md) | The extractor runs wherever the site is built, with the .NET SDK the library's global.json pins | Accepted |
| [ADR-1041](1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md) | The reference model is a versioned JSON format, and the renderer refuses a version it does not know | Accepted |
| [ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md) | A site turns its API reference on in its configuration, and the reference's pages stand under /reference/api/ (amends 1026) | Accepted (amended by 1052, 1056) |
| [ADR-1043](1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md) | The build fails an undocumented member, a reference to nothing and a public type the model lacks | Accepted (amended by 1046, 1048) |
| [ADR-1044](1044-a-site-shows-its-api-reference-or-its-api-map-never-both-and-site-new-writes-the-reference-into-a-librarys-site.md) | A site shows its API reference or its API map, never both, and site new writes the reference into a library's site (amends 1026, 1027) | Accepted |
| [ADR-1045](1045-the-reference-pages-are-drawn-by-the-brands-stylesheet.md) | The reference pages are drawn by the brand's stylesheet (amends 1008) | Accepted (amended by 1049) |
| [ADR-1046](1046-the-reference-holds-what-a-packages-user-can-reach-and-a-comment-it-has-no-place-for-stops-the-build.md) | The reference holds what a package's user can reach, and a comment it has no place for stops the build (amends 1043) | Accepted |
| [ADR-1047](1047-a-dotnet-types-page-comes-from-a-pinned-copy-of-microsofts-map.md) | A .NET type's page comes from a pinned copy of Microsoft's map | Accepted |
| [ADR-1048](1048-the-model-holds-resolved-references-and-what-an-inheritdoc-takes.md) | The model holds resolved references and what an inheritdoc takes (amends 1043) | Accepted |
| [ADR-1049](1049-the-toolchain-gives-the-brands-reference-parts-their-place-and-the-layout-check-gives-them-one-bleed-before-the-text.md) | The toolchain gives the brand's reference parts their place, and the layout check gives them one bleed before the text (amends 1013, 1045) | Accepted (amended by 1052) |
| [ADR-1050](1050-a-sites-build-takes-its-reference-model-as-a-file-and-draws-it-on-pages-of-the-toolchains-own.md) | A site's build takes its reference model as a file, and draws it on pages of the toolchain's own | Accepted |
| [ADR-1051](1051-a-sites-build-runs-the-extractor-itself-and-the-workflows-install-the-sdks-it-needs.md) | A site's build runs the extractor itself, and the workflows install the .NET SDKs it needs | Accepted |
| [ADR-1052](1052-long-reference-names-break-between-words-and-a-namespaces-label-may-wrap.md) | Long reference names break between words, and a namespace's label may wrap (amends 1034, 1042, 1049) | Accepted (amended by 1055, 1056) |
| [ADR-1053](1053-the-layout-check-loads-a-second-phone-and-fails-a-page-that-scrolls-sideways.md) | The layout check loads a second phone and fails a page that scrolls sideways (amends 1013) | Accepted |
| [ADR-1054](1054-a-build-writes-the-site-in-its-runs-folder-and-copies-it-to-the-output-folder.md) | A build writes the site in its run's folder and copies it to the output folder (amends 1017) | Accepted |
| [ADR-1055](1055-a-sites-api-reference-is-a-section-of-the-rail.md) | A site's API reference is a section of the rail (amends 1024, 1026, 1052) | Accepted |
| [ADR-1056](1056-the-api-reference-is-browsed-by-a-tree-of-its-namespaces-and-types.md) | The API reference is browsed by a tree of its namespaces and types (amends 1031, 1034, 1042, 1052) | Accepted |
| [ADR-1057](1057-the-layout-check-names-the-file-that-sets-a-navigation-label-and-fails-one-with-less-than-8-px-to-spare.md) | The layout check names the file that sets a navigation label, and fails one with less than 8 px to spare (amends 1034) | Accepted |
| [ADR-1058](1058-a-mermaid-diagram-is-drawn-when-the-site-is-built.md) | A Mermaid diagram is drawn when the site is built, as an SVG in the page (amends 1000) | Accepted (amended by 1059) |
| [ADR-1059](1059-a-diagram-is-laid-out-to-fit-the-content-column-and-a-phone-when-the-site-is-built.md) | A diagram is laid out to fit the content column and a phone when the site is built (amends 1058) | Accepted |
