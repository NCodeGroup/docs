# 1054. A build writes the site in its run's folder and copies it to the output folder

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** NCode Group
- **Amends:** 1017

## Context

The output folder of a build may be anywhere
([ADR-1017](1017-each-site-command-runs-astro-in-a-folder-of-its-own-so-one-toolchain-checkout-builds-several-sites-at-once.md)).
Astro builds the prerendered pages' files in `.astro/.prerender/` of its root when its output folder is outside that
root, and moves the images from there with `fs.promises.rename` (`ssrMoveAssets` in
`astro/dist/core/build/static-build.js`, Astro 7.4.14). A rename does not cross filesystems: with the toolchain on a
disk and `--out` in `/tmp` or `/dev/shm`, which Linux can keep on filesystems of their own, the build stops with
`EXDEV: cross-device link not permitted` ([#188](https://github.com/NCodeGroup/docs/issues/188)). No setting of Astro
names the folder it moves from.

## Decision

**`build` and `preview` have Astro build the site in `dist/` of the run's folder, and copy it to the output folder once
it is built.**

1. The run's folder holds both ends of each move Astro makes, so no move crosses a filesystem.
2. The site is copied file by file into the output folder, after everything that folder holds but `.git` is removed,
   which is what Astro removes from its own output folder. The output folder may be a link to a folder.
3. A build that fails copies nothing, so the output folder keeps the site of the build before.
4. The copy is made on every machine, whether or not the folders share a filesystem.

## Options considered

- **Stop first with a message that says the folder is on another filesystem.** Rejected: an author has to find a folder
  that works, and a runner's temporary folder is a sound place for a site.
- **Copy only when the two folders are on different filesystems.** Rejected: `stat` gives a bind mount the device of the
  filesystem it shows, and a rename into it fails all the same, and the path that copies would run on few machines.
- **Rename the built site into place, and copy when that fails.** Rejected: two paths, for a site of a few megabytes
  that copies in well under a second.
- **A run's folder beside the output folder.** Rejected: prerendered pages find the toolchain's packages from a folder
  inside the toolchain.
- **Build in the run's folder and always copy** (chosen).

## Consequences

- `--out` names a folder on any filesystem.
- A site is written twice, and its run's folder holds the first copy until the command ends.
- After a build that fails, `check` and a browser still read the older site in the output folder, so a script stops on
  the build's exit code.
- Astro's own messages name `dist/`, and the command's last line names the output folder.

## References

- `scripts/site.mjs`, `src/runs.mjs`, `test/runs.test.mjs`
- `CONTRACT.md` section 9
- [ADR-1017](1017-each-site-command-runs-astro-in-a-folder-of-its-own-so-one-toolchain-checkout-builds-several-sites-at-once.md):
  Each site command runs Astro in a folder of its own, so one toolchain checkout builds several sites at once
- [#188](https://github.com/NCodeGroup/docs/issues/188)
