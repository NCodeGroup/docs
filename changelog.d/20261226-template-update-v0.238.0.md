### Added

- A plan can hold its pull request for a person's check: a `- Hold:` line under its Decisions has `/ship-plan` open the pull request as a draft, and no run under `merge: auto` lands it, so the person makes the check, marks the pull request ready and merges it ([ADR-0943](docs/decisions/project-template/0943-a-plan-can-hold-its-pull-request-for-a-persons-check.md)).
- `/run-issues-all-in` takes `max-issues:<n>` with a filter, which bounds a run to its first `<n>` ready issues and names the command that takes the next batch ([ADR-0939](docs/decisions/project-template/0939-a-word-bounds-the-issues-an-all-in-filter-run-takes.md)).

### Security

- A project with `code_review` gets `.github/workflows/code-review-pin.yml`: a pull request that pins a newer NCode Review release has its `Code review pin` job load that release before it merges, so a release whose action file doesn't load can't merge itself ([ADR-0944](docs/decisions/project-template/0944-a-pin-update-of-ncode-review-loads-the-release-before-it-merges.md)).
- The landing check refuses a pull request whose `Release:` line names another version than its `version.json`, or isn't `major.minor.patch` alone ([ADR-0945](docs/decisions/project-template/0945-the-landing-check-compares-a-pull-requests-release-line-with-its-heads-version.md)).
