# 1022. The toolchain installs with pnpm, and the site workflow installs its production packages without scripts

- **Status:** Accepted
- **Date:** 2026-12-06
- **Deciders:** NCode Group
- **Amends:** 1001, 1005, 1008, 1009, 1011, 1012, 1013

## Context

Project-template ADR-0202 sets pnpm as the package manager of every Node.js project. The toolchain's records name npm's
install (`npm ci --ignore-scripts --omit=dev`), its lock file (`package-lock.json`) and its commands
(`npm run <script> '--'`).

## Decision

**The toolchain installs, locks and runs its packages with pnpm, and `site.yml` installs only the production packages
and runs no script.**

1. The toolchain takes ADR-0202: `package.json` pins pnpm in `packageManager`, `pnpm-lock.yaml` locks the packages, and
   `pnpm-workspace.yaml` sets `minimumReleaseAge: 4320`, `strictDepBuilds: true`, `saveExact: true` and an
   `allowBuilds` entry for each dependency with a build script (`fsevents: false`: it runs on macOS only and ships its
   binary built). It hoists `@bruits/satteri-*` to the root `node_modules` with `publicHoistPattern`, because Astro
   bundles `satteri` into the build's chunks, which load its platform binding from there.
2. Every install is `pnpm install --frozen-lockfile`. `site.yml` adds `--prod --ignore-scripts`, so a library's build
   installs no devDependency and runs no script, and it installs pnpm with `pnpm/action-setup`, pinned by commit and
   reading `toolchain/package.json`.
3. A command is written `pnpm run <script> <arguments>`, with no `--` separator: pnpm passes every argument after the
   script's name to the script (pnpm.io/cli/run, read 2026-12-06).
4. Where ADR-1001, 1005, 1008, 1009, 1011, 1012 or 1013 names `npm ci --ignore-scripts --omit=dev`,
   `package-lock.json` or `npm run <script>`, the install, the lock file and the command are those of items 1 to 3.

## Options considered

- **npm.** Rejected: ADR-0202 sets pnpm; npm lays out a flat `node_modules`, and runs every install script unless told
  not to.
- **pnpm with the quoted `'--'` kept.** Rejected: no shell needs it with pnpm.

## Consequences

- Each machine installs pnpm once with `npm install --global pnpm`.
- A dependency with a build script fails the install until its `allowBuilds` entry is written.
- A library's launcher and contributing guide name pnpm in their own issues.

## References

- [ADR-0202](project-template/0202-nodejs-packages-are-installed-with-pnpm.md): Node.js packages are installed with
  pnpm.
- The amended records: ADR-1001, 1005, 1008, 1009, 1011, 1012 and 1013.
- [#95](https://github.com/NCodeGroup/docs/issues/95)
