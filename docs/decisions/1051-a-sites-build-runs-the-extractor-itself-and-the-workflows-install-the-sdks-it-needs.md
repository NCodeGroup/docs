# 1051. A site's build runs the extractor itself, and the workflows install the .NET SDKs it needs

- **Status:** Accepted
- **Date:** 2026-12-22
- **Deciders:** NCode Group

## Context

A site turns its reference on with `apiReference` in `site.config.json`
([ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md)),
the extractor runs wherever the site is built
([ADR-1040](1040-the-extractor-runs-wherever-the-site-is-built-with-the-dotnet-sdk-the-librarys-global-json-pins.md)),
and a build takes the model it draws as a file, `--reference` or `DOCS_REFERENCE`
([ADR-1050](1050-a-sites-build-takes-its-reference-model-as-a-file-and-draws-it-on-pages-of-the-toolchains-own.md)).
What is left open is which part of the toolchain runs the extractor, what a build says where the .NET SDK is missing,
and how a workflow knows which SDKs to install.

Facts that shape the answers:

- A checkout of the toolchain holds the extractor's source and no built tool. Building it takes 4 to 8 seconds, and
  running it on the fixture's two packages 8 more (measured 2026-12-22, .NET SDK 10.0.405).
- One checkout runs several site commands at once
  ([ADR-1017](1017-each-site-command-runs-astro-in-a-folder-of-its-own-so-one-toolchain-checkout-builds-several-sites-at-once.md)),
  and `dotnet build` writes `bin/` and `obj/` beside a project unless it is told otherwise.
- `dotnet` picks its SDK from the nearest `global.json`, from the folder it runs in upward, and exits non-zero when it
  finds none that fits.
- `actions/setup-dotnet` 6.1.0 installs the SDK one `global.json` asks for, given by its path. It fails on a path that
  leads to no file.
- The library's `global.json` names the SDK that loads its projects. The extractor targets one version of .NET, which
  the toolchain's own `global.json` names, and the two files can ask for different SDKs.

## Decision

**`scripts/site.mjs` runs the extractor itself, before Astro, for a site whose configuration has `apiReference`. It
stops, naming the SDK and the `global.json` that asks for it, where the SDK is missing. The workflows install the SDKs
that `scripts/reference-sdks.mjs` prints for the site.**

1. `build`, `dev` and `preview` run it. `src/reference/extract.mjs` builds the extractor into the run's folder under
   `.runs/`, so two commands share no build, has it write the model there, and gives the model to Astro as
   `DOCS_REFERENCE`. `check` loads a site that is built already, and needs no .NET.
2. A model the command names with `--reference` or `DOCS_REFERENCE` takes the extractor's place, and the build then
   needs no .NET SDK.
3. The build needs a `global.json` that names an SDK's version, in the library's folder or a folder above it. It asks
   `dotnet --version` in the library's folder, and in the toolchain's when that `global.json` asks for another SDK,
   before it copies a page. Where either fails, the message names the version, the `global.json` and what `dotnet`
   says.
4. The extractor is built without NuGet's audit, and a warning does not fail its build. This repository's own CI builds
   it with both, so an advisory or a newer SDK's warning stops a change here and never a library's site.
5. `dev` reads the library's code once, as it starts.
6. `scripts/reference-sdks.mjs` prints the library's `global.json`, and the toolchain's when it asks for another SDK,
   and nothing for a site without `apiReference`. `site.yml`'s build job and `ci.yml`'s `site` job install what it
   prints, with `actions/setup-dotnet` pinned by commit and no cache, so a site without a reference is built with no
   .NET step
   ([ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md),
   [ADR-1028](1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md)).
7. `.github/workflows/fixture-site.yml` calls `site.yml` on `fixture/` for each pull request, and fails when the site it
   uploads has no reference pages. `site.yml` takes the library's folder as its `library-path` input, the repository's
   root by default. The workflow is one of its own because `site.yml`'s jobs ask for Pages and OIDC permissions, which
   `tag-release.yml` does not give the workflow it calls, `ci.yml`.

## Options considered

- **A step of each workflow, and a command of its own for a developer, that write the model and pass `--reference`.**
  Rejected: `pnpm run site build <library folder>` would build a site without its reference unless its reader knew
  another command, and three places would hold one order of steps.
- **The extractor built once into the checkout and reused.** Rejected: two commands could write that build at once, and
  a checkout moved to another release would run the old tool until something noticed.
- **The extractor published as a .NET tool on nuget.org.** Rejected: the toolchain is pinned by one commit, and a
  package would be a second pin.
- **Both SDKs installed on every run of `site.yml`.** Rejected: a site with no reference would wait for a download it
  does not use, and a library without a `global.json` would fail there.
- **The runner's own SDK when the library has no `global.json`.** Rejected: the SDK would change with the runner's
  image, and ADR-1040 takes the version the library pins.
- **The site script runs the extractor, and a script names the SDKs to install** (chosen).

## Consequences

- One command builds a site with its reference in a workflow, on a developer's machine and in a cloud session, and
  takes about 15 seconds longer for it.
- Loading the library's projects writes each one's `obj/` folder, as `dotnet restore` does. A build writes nothing else
  to the library.
- A library that turns the reference on without a `global.json` stops with a message that asks for one.
- The tests build with the model the extractor's own test expects, and `test/extract.test.mjs` runs the extractor from
  a site's build.

## References

- [ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md): The toolchain lives in this repository, and a library calls it by one pinned commit
- [ADR-1017](1017-each-site-command-runs-astro-in-a-folder-of-its-own-so-one-toolchain-checkout-builds-several-sites-at-once.md): Each site command runs Astro in a folder of its own, so one toolchain checkout builds several sites at once
- [ADR-1028](1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md): CI builds every listed site with a pull request's toolchain
- [ADR-1040](1040-the-extractor-runs-wherever-the-site-is-built-with-the-dotnet-sdk-the-librarys-global-json-pins.md): The extractor runs wherever the site is built, with the .NET SDK the library's global.json pins
- [ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md): A site turns its API reference on in its configuration, and the reference's pages stand under /reference/api/
- [ADR-1050](1050-a-sites-build-takes-its-reference-model-as-a-file-and-draws-it-on-pages-of-the-toolchains-own.md): A site's build takes its reference model as a file, and draws it on pages of the toolchain's own
- [setup-dotnet at v6.1.0](https://github.com/actions/setup-dotnet/tree/v6.1.0)
- [Select which .NET version to use: global.json](https://learn.microsoft.com/dotnet/core/tools/global-json)
- [#174](https://github.com/NCodeGroup/docs/issues/174)
