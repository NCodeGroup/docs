### Added

- Each commit's first line and each pull request's title follow Conventional Commits, `type(scope): description`: `.githooks/commit-msg` refuses another first line once `git config core.hooksPath .githooks` runs, and `AGENTS.md#Pull requests` sets the title of the pull requests `/ship-plan` opens ([ADR-0978](docs/decisions/project-template/0978-commit-subjects-and-pull-request-titles-follow-conventional-commits.md)).
- `.template/check-instructions.mjs`, which CI's `Markdown checks` job runs, fails when the instruction files fill an agent's context: one over 65,000 characters, or more than 160,000 that every session loads ([ADR-0976](docs/decisions/project-template/0976-an-instruction-file-loads-with-the-files-its-rules-govern-within-a-size-limit.md)).
