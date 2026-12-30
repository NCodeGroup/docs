### Added

- Each agent tool loads `AGENTS.md` and the template's rules once: `CLAUDE.md` imports no file, `.claude/rules/agents.md` holds Claude Code's imports, and `AGENTS.md` names each instruction file by its path ([ADR-0970](docs/decisions/project-template/0970-each-agent-tool-loads-each-instruction-file-once.md)).
- `/run-issues` and `/run-issues-all-in` make a check that changes no file in their own session when the request names its issue, record the result on the issue and file each fault ([ADR-0967](docs/decisions/project-template/0967-a-session-makes-a-check-that-changes-no-file.md)).
- A follow-up only a session on the maintainer's computer can do has the label `needs-local-session`, and a hosted session leaves it alone ([ADR-0959](docs/decisions/project-template/0959-work-only-a-session-on-the-maintainers-computer-can-do-has-a-mark-of-its-own.md)).
- A plan snapshot marked `Withdrawn:` claims no record number, release or file, so its issue can be planned again ([ADR-0966](docs/decisions/project-template/0966-a-withdrawn-plan-snapshot-claims-nothing.md)).
- The tag workflow queues every waiting run, so a merge that lands while another releases keeps its run ([ADR-0962](docs/decisions/project-template/0962-the-tag-workflow-queues-every-push-run.md)).

### Security

- The landing check refuses a pull request while another one that is landing names the same `Release:` version ([ADR-0969](docs/decisions/project-template/0969-the-landing-check-refuses-a-release-another-landing-pull-request-names.md)).
