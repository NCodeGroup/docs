# 1027. A new site starts from the starter that site new writes

- **Status:** Accepted (amended by 1044)
- **Date:** 2026-12-07
- **Deciders:** NCode Group
- **Amends:** 1026

## Context

A library that adopts the toolchain needs a content folder that meets every rule the build enforces: the navigation's
one shape ([ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)),
the landing page's sections
([ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md)) and the master page its kind
names ([ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md)), and beside it the launcher it copies
([ADR-1016](1016-a-library-runs-the-toolchain-through-a-launcher-it-copies-which-finds-the-toolchain-beside-its-main-checkout.md))
and a caller workflow pinned to a release's commit
([ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md)). Put together
by hand from `fixture/` and `CONTRACT.md`, a first build fails on each rule the author missed, and the fixture's pages
describe a stand-in library, not the author's. A new site has no type to list yet, so its API map file must be able to
hold no groups and no entries.

## Decision

**`pnpm run site new <library folder>` writes a new site that builds and passes the layout check as written: the content
folder from `starter/`, and the launcher and the caller workflow from `fixture/`, the workflow pinned to the nearest
version tag reachable from the toolchain checkout's `HEAD`.**

1. `docs/site/` is `starter/shared/` and `starter/<kind>/` together. `starter/shared/docs/site/` holds the guide
   `guides/first-guide.mdx`, the API map page `reference/api-map.mdx` and an empty
   `_components/data/api-map.json`; `starter/library/docs/site/` and `starter/product/docs/site/` each hold
   `site.config.json`, `index.mdx` and `start/quick-start.mdx` for their master page. Each page says in placeholder
   sentences what the site writes there.
2. `build/site.mjs` is a byte-for-byte copy of `fixture/build/site.mjs`, and `.github/workflows/docs.yml` is
   `fixture/.github/workflows/docs.yml` with its placeholder pin set to the commit of the nearest `vX.Y.Z` tag
   reachable from the checkout's `HEAD`, which `git describe` finds, with the version in its comment, as a library's
   Dependabot keeps it. A checkout with no such tag keeps the placeholder pin, and the command says so.
3. The values come from the library folder's name: the product is the name, the package `NCode.<name>`, the repository
   `https://github.com/NCodeGroup/<name>` and the site `https://<name in lower case>.ncode.io`. `--package`,
   `--repository` and `--site-url` give others, and `--kind library|product` picks the master page, `library` by
   default. A library's configuration always names its package; a product's only when `--package` is given. The
   command asks nothing.
4. Before it writes anything, the command checks the folder's name against `^[A-Za-z0-9][A-Za-z0-9._-]*$`, because it
   goes into page frontmatter, and the filled `site.config.json` against `schema/site.config.schema.json`, which also
   checks the package ID's pattern and both URLs.
5. It refuses, writing nothing, when the folder is missing or has `docs/site/`, `build/site.mjs` or
   `.github/workflows/docs.yml`, and the message names each path it found. `new` is the one command of
   `scripts/site.mjs` that writes to the library, from `src/starter.mjs`.
6. An API map file may hold no groups and no entries, which amends decision 2 of ADR-1026, and a page draws no
   `<ApiMap>` until the file has a group.
7. `test/starter.test.mjs` writes each kind, builds it, runs the layout check on it, and compares the launcher's bytes
   with `fixture/build/site.mjs`.

## Options considered

- *Copies of the launcher and the workflow under `starter/`.* Two copies drift, and only a test would catch it; copying
  from `fixture/` keeps one file the fixture's tests already run.
- *A folder named `template/`.* In this repository "template" names the project template and its `.template/` folder.
- *Pinning the checkout's own commit.* A library's Dependabot keeps the pin on release tags, and a commit no release
  names starts the library off that track.
- *Reading the newest release from GitHub.* It needs the network and a signed-in `gh`, and can name a release newer
  than the checkout whose starter it writes.
- *Asking for each value, or a `--force` that writes over a site.* A prompt cannot run in a script or a test, the
  folder's name gives the values NCodeGroup uses, and a command that never writes over a site cannot lose an author's
  pages.
- *A starter API map with a sample entry.* A site would publish an entry for a type it does not have until its author
  deletes it.

## Consequences

- A new site builds on its first run, and its author edits words, not structure.
- A change to a rule the build enforces changes the starter in the same pull request, or `test/starter.test.mjs`
  fails.
- A starter written from a checkout between two releases pins the older release, which may not hold every rule the
  starter meets.
- A library whose folder name is not its product's name gives the values with the options.

## References

- [#106](https://github.com/NCodeGroup/docs/issues/106)
- [ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md): The toolchain lives in this repository, and a library calls it by one pinned commit
- [ADR-1016](1016-a-library-runs-the-toolchain-through-a-launcher-it-copies-which-finds-the-toolchain-beside-its-main-checkout.md): A library runs the toolchain through a launcher it copies, which finds the toolchain beside its main checkout
- [ADR-1024](1024-a-site-is-laid-out-on-one-of-two-master-pages.md): A site is laid out on one of two master pages
- [ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md): The landing page is the toolchain's, and a site supplies its words
- [ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md): A site's navigation has one shape, and a site cannot replace a part the toolchain ships
- [README.md](../../README.md) and [CONTRACT.md](../../CONTRACT.md)
