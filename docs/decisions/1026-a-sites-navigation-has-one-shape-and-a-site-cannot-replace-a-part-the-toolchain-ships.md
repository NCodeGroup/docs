# 1026. A site's navigation has one shape, and a site cannot replace a part the toolchain ships

- **Status:** Accepted (amended by 1027, 1035, 1042, 1044, 1055)
- **Date:** 2026-12-07
- **Deciders:** NCode Group

## Context

Six sites (Buffers, LiveCollections, NCode.Disposables, PropertyBag, Randomness and Registration) each hold a copy of
`docs/site/_components/ApiMap.astro`, in four variants of one component. LiveCollections, NCode.Disposables and
Randomness hold the same file: it draws Member (`Type.Member`, or `Type` for a member that is null), Signature (one
`code` line per signature), What it does (the summary as inline text) and Explained on (a link to the page under the
base path). PropertyBag's copy differs in its usage comment only. Registration's adds a build error for an entry
without a `member` key. Buffers' adds a `T` column (the constraint, `Any` when null), Throws (`Nothing` when null) and
Source (a link resolved from the site's `evidence.json`), and imports its helpers from `lib/evidence.ts`. The other five
import `inline` and `sitePath` from an identical `lib/text.ts`, which eleven of their other components also import.

Sites also keep their own landing parts and copies of parts the toolchain ships, such as `Pitfalls`
([ADR-1019](1019-the-toolchain-ships-the-pitfalls-layout-and-contract-md-gives-the-calm-reading-guidance.md)), and
their navigations differ in shape: the first group is called Start, Start here or Overview, the quick start stands at
the root or in a folder, and the last group is not always the reference. The design is
[section 7 of the design sketch](https://github.com/NCodeGroup/docs/blob/153e37673df50da024d7a54fd0e10370d6f10558/sketch/DESIGN.md).

## Decision

**The toolchain ships `ApiMap` and the text helpers it draws with, the build refuses a site file named like a part the
toolchain ships, and the build refuses a `sidebar` that breaks the navigation's one shape.**

1. `ApiMap` draws one group of a site's `_components/data/api-map.json`, in file order, as one table whose rows are
   cards, each anchored by its entry's id. It always draws Member, Signature, What it does and Explained on. It adds
   `T` (the entry's `constraint`, `Any` when null), Throws (`Nothing` when null) and Source when the file's entries
   carry `constraint`, `throws` and `source`. Every entry of a file carries the same optional keys, so each card has
   the same fields and the hidden table head matches every row. Its labels are sentence case and its cards flat, and
   its styles stand in section 6 of `src/styles/theme.css` under the class `ncode-api-map`.
2. `schema/api-map.schema.json` describes the file, and `src/api-map.mjs` checks it before Astro starts: the schema;
   each entry's `group` names a group; group ids and entry ids are each unique; each `page` is a page of the site; each link
   from the site's root in an entry's `summary` and `throws` names a page of the site, in the form ADR-1003 gives; the
   optional keys are the same on every entry. A message names the entry by its id and its place, `entry "vault-rent"
   (entries[1])`. `source` is `{ "label", "href" }` with an `https://` href, because the toolchain cannot read a site's
   `evidence.json`. `api` and `package` are keys the site's own coverage check reads and nothing draws. The component
   reads the map from `virtual:ncode-docs/site`, which `astro.config.mjs` fills, and the file is watched, so the dev
   server restarts on an edit to it.
3. `inline` and `sitePath` stand in `src/components/text.ts` and are exported from `@ncodegroup/docs/components`, so a
   site's own drawings import them from there.
4. A file under a site's `_components/`, at any depth, is refused when its name before its first `.` is the name of an
   `.astro` file directly in `src/components/`, or starts with `Landing` or `Hero` (`src/shipped.mjs`). The list of
   shipped parts is read from `src/components/`, so a part added later is covered with no list to edit.
5. The navigation has one shape (`src/sidebar.mjs`, run when the configuration is read): the first group is labelled
   `Start`; its first entry is `{ "slug": "index", "label": "Overview" }`; its second is `start/quick-start`. For a
   library, a group labelled `Guides` exists, the last group is labelled `Reference`, and no top-level group is
   collapsed (a nested group may be). For a product the `Start` rules hold for its first section, and `Guides`,
   `Reference` and `collapsed` are not required. A top-level entry that is not a group fails the schema first.
6. Both fixtures follow the rules: their quick start stands at `start/quick-start`, their first group is `Start`, and
   the library fixture draws `ApiMap` on `reference/api-map` from its own `_components/data/api-map.json`. Each rule has
   a test that breaks a copy of a fixture (`test/api-map.test.mjs`, `test/shipped.test.mjs`, `test/sidebar.test.mjs`).
7. Release v0.23.0 is the release a site takes to move onto a master page
   ([ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md)).

## Options considered

- *One component drawn from the data file* (chosen). Every site gets the same table, and the build checks the data.
- *Each site keeps its copies.* Four variants of one component stay, and each fix is made six times.
- *A component whose columns a page names in props.* Each page restates its columns, and a table's head can disagree
  with its rows.
- *`source` resolved from a site's `evidence.json`.* The toolchain knows no such file.
- *A warning in place of a failure.* The build fails, never warns
  ([ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md) and
  [ADR-1003](1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md)).

## Consequences

- Each site drops its copies and takes its navigation's shape in an issue of its own, and its build stops until it
  does.
- Buffers writes each `source` as a label and a URL.
- The landing parts are the toolchain's
  ([ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md)), and `Pitfalls` is shipped
  ([ADR-1019](1019-the-toolchain-ships-the-pitfalls-layout-and-contract-md-gives-the-calm-reading-guidance.md)).
- A site's own check that its map covers its public API stays in the site.

## References

- `src/api-map.mjs`, `schema/api-map.schema.json`, `src/components/ApiMap.astro`, `src/components/text.ts`,
  `src/shipped.mjs`, `src/sidebar.mjs`, `src/styles/theme.css` section 6, `test/api-map.test.mjs`,
  `test/shipped.test.mjs`, `test/sidebar.test.mjs`; `CONTRACT.md` sections 1, 2, 3, 7 and 8.
- [ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md): A page includes a compiled sample by its key when the site is built
- [ADR-1003](1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md): Links are written from the site root, and the build proves none leaves the base path
- [ADR-1019](1019-the-toolchain-ships-the-pitfalls-layout-and-contract-md-gives-the-calm-reading-guidance.md): The toolchain ships the Pitfalls layout, and CONTRACT.md gives the calm-reading guidance
- [ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md): A site is laid out on one of two master pages
- [ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md): The landing page is the toolchain's, and a site supplies its words
- [#105](https://github.com/NCodeGroup/docs/issues/105)
