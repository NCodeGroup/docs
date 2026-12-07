# 1028. CI builds every listed site with a pull request's toolchain

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** NCode Group

## Context

A library builds its site with the toolchain commit its caller workflow pins
([ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md)), and
Dependabot moves that pin to each release. The tests here build `fixture/` and `fixture-product/`, which stand in for
the libraries but hold none of their pages, components, samples or API maps. A toolchain change that breaks a real
site, such as a rule the fixture already meets or a component a site uses in a way the fixture does not, shows only
when that site's Dependabot pull request takes the release, after the release is published. The NCode sites live in
public repositories, build from `docs/site` with the same commands and pass the same layout check
([ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md)).

## Decision

**`consumers.json` at the repository's root lists the NCode sites, and CI builds each one at its default branch with
the toolchain of every pull request, push to `main` and merge queue entry, and runs the layout check on it.**

1. `consumers.json` holds one entry per site: the repository, as `owner/name`, and its content folder, `docs/site`
   when the entry names none. `schema/consumers.schema.json` describes it. It names repositories only and holds none
   of their content, so a library holds its content alone, as ADR-1001 says.
2. `scripts/consumers.mjs` checks the file against the schema, with the validator the site configuration uses
   (`src/json-schema.mjs`), and that it lists each repository once, ignoring case as GitHub does, and prints the
   matrix. The `consumers` job of `.github/workflows/ci.yml` runs it, so the file is the one list: the workflow names
   no site.
3. The `site` job, one entry per site, checks out this repository at the commit under test and the site's repository
   at its default branch, installs the toolchain as `site.yml`'s build job does,
   `pnpm install --frozen-lockfile --prod --ignore-scripts`
   ([ADR-1022](1022-the-toolchain-installs-with-pnpm-and-the-site-workflow-installs-its-production-packages-without-scripts.md)),
   and runs `pnpm run site build` and `pnpm run site check` with the library, the content folder and the output folder
   in `env`. The check uses the runner's Google Chrome, which `CHROME_BIN` names, as the site's own workflow does, so
   the job installs no browser. A site that fails stops no other (`fail-fast: false`).
4. The job holds `contents: read` and no secret, and neither checkout keeps the token: the sites' repositories are
   public, so the job's own read token checks them out. Every action is pinned by commit, and nothing is cached.
5. The `sites` job, `Every NCode site builds`, fails unless the list was read and every site job passed. The default
   branch's ruleset requires that one check, so a site added to or taken from the list changes no ruleset. A
   maintainer adds it to the ruleset once it has passed on the default branch
   ([#115](https://github.com/NCodeGroup/docs/issues/115)).
6. A new site joins the list once its default branch builds with the toolchain's newest release, as the README's
   "Adopting it in a library" says. A pull request here that breaks a listed site on purpose, because the site has to
   change after the release, takes that site out of `consumers.json` in the same pull request and files a follow-up
   here to list it again once the site has taken the release.

## Options considered

- **Build the fixtures only.** No network and no other repository in CI, but the fixtures never hold everything the
  sites do, so a break shows only after the release. Rejected: catching that before the release is the point.
- **The sites written into the workflow's matrix.** One file less, but the list then lives in YAML that no schema or
  test reads, and a site's entry is harder to check. Rejected for a JSON file with a schema and a test.
- **Each site's own workflow, run against a pull request's commit.** It would need a token that starts workflows in
  other repositories, and its result would land there, not on the pull request here. Rejected.
- **Install Playwright's Chromium, as the `build-and-test` job does.** `CHROME_BIN` names the runner's Google Chrome,
  which the layout check takes before Playwright's browser, so the install would go unused and the check would differ
  from a site's own. Rejected.

## Consequences

- A toolchain change is built on every listed site before it merges and before `tag-release.yml`, which runs CI
  again on a release's commit, tags it.
- A site whose default branch breaks on its own fails this repository's CI too, until the site is fixed or taken out
  of the list in a pull request here.
- Each pull request runs one more job per site.

## References

- [#107](https://github.com/NCodeGroup/docs/issues/107)
- [#115](https://github.com/NCodeGroup/docs/issues/115)
- [ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md),
  [ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md),
  [ADR-1022](1022-the-toolchain-installs-with-pnpm-and-the-site-workflow-installs-its-production-packages-without-scripts.md)
- `consumers.json`, `schema/consumers.schema.json`, `scripts/consumers.mjs`, `.github/workflows/ci.yml`
