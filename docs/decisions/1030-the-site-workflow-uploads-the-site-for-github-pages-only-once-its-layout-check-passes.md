# 1030. The site workflow uploads the site for GitHub Pages only once its layout check passes

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** NCode Group
- **Amends:** 1013

## Context

The build job of `.github/workflows/site.yml` uploads the built site with `actions/upload-pages-artifact`, as an
artifact named `github-pages`, and the deploy job hands that artifact to GitHub Pages with `actions/deploy-pages`.
[ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md)
item 5 runs the layout check after the upload, so the site of a failing pull request can still be downloaded.

A run whose layout check failed is retried by re-running its failed jobs. The build job then uploads the site again,
and the run holds two artifacts named `github-pages`. `actions/deploy-pages` v5.0.1 lists the run's artifacts by name
and fails when it finds more than one: `Multiple artifacts named "github-pages" were unexpectedly found for this
workflow run` (its `src/internal/api-client.js`, read 2026-12-08). So the re-run that fixes the check can't deploy
([#124](https://github.com/NCodeGroup/docs/issues/124)).

`actions/upload-pages-artifact` v5.0.0 names its artifact with a `name` input, `github-pages` by default (its
`action.yml`, read 2026-12-08). A job that re-runs runs in a new attempt, which `github.run_attempt` numbers.

## Decision

**The build job checks the layout before it uploads the site, and uploads it as `github-pages` only once the check
has passed. A site that fails the check is uploaded under a name of its own for each attempt, so it can still be
browsed.**

1. `Check the layout`, with `id: layout`, runs right after `Build`.
2. `Upload the site` follows it with no condition of its own, so it runs only when every earlier step passed, and
   keeps the name `github-pages`, which the deploy job reads.
3. `Upload the site that failed the layout check` runs when `failure() && steps.layout.outcome == 'failure'`, and
   names its artifact `site-failing-layout-check-${{ github.run_attempt }}`. Both uploads are kept for 7 days.
4. Items 1 to 3 amend ADR-1013's item 5, which runs the layout check after the upload. A failed check still fails the
   build job, which the deploy job needs, so a site that fails it is not published.

## Options considered

- **Upload after the check, and nothing when it fails.** Rejected: a failing pull request's site could not be
  downloaded and browsed, which is why ADR-1013 uploads first.
- **Name the `github-pages` artifact by attempt, and have the deploy job read that name.** Rejected: re-running only a
  failed deploy job runs it in a later attempt than the upload, so it would look for a name no artifact has.
- **Delete the earlier attempt's artifact before the upload.** Rejected: it needs `actions: write` in the build job,
  which runs the library's pages with a read-only token
  ([ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md)).
- **Upload `github-pages` only after the check passes, and a failing site under a name of its own** (chosen): a run
  holds one `github-pages` artifact, and a failing site can still be browsed.

## Consequences

- Re-running the failed jobs of a run whose layout check failed deploys the site once the check passes.
- A failing pull request's site is the artifact `site-failing-layout-check-<attempt>`, not `github-pages`.
- A library takes the change with the toolchain release that ships it, through its pin.

## References

- `.github/workflows/site.yml`, `test/workflow.test.mjs`
- [ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md),
  [ADR-1013](1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md)
- [#124](https://github.com/NCodeGroup/docs/issues/124)
