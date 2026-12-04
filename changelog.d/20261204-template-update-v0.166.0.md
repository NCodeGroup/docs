### Added

- `./.template/Publish-Release.ps1 -Notes <version> -OutFile <file>` writes a release's notes from `CHANGELOG.md` and the entry files in `changelog.d/`, the same notes `.github/workflows/tag-release.yml` publishes, and tags and publishes nothing, so a release made by hand gets them too ([ADR-0087](docs/decisions/project-template/0087-notes-come-from-publish-release-and-release-none-folds-every-entry-file.md)).
