# 1047. A .NET type's page comes from a pinned copy of Microsoft's map

- **Status:** Accepted
- **Date:** 2026-12-22
- **Deciders:** NCode Group

## Context

A reference that names a .NET type or member links to its page on learn.microsoft.com, and the build stops on one that
names nothing
([ADR-1043](1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md)).
Microsoft publishes a cross-reference map of its .NET documentation,
`https://learn.microsoft.com/en-us/dotnet/.xrefmap.json`, which gives the address of each page by documentation ID,
the ID the compiler gives a symbol. It is hundreds of megabytes of JSON for every version of .NET and .NET Framework,
and it changes whenever the documentation is published. No job of a site's build uses a cache
([ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md)).

## Decision

**The toolchain holds a copy of the map, cut down to what a link needs and pinned by its SHA-256, and the extractor
reads that copy and nothing from the network.**

1. `vendor/dotnet/pages.tsv.br` holds, for each namespace, type and member of .NET 5 or later and of the packages
   documented with it, such as `Microsoft.Extensions.Logging`, its documentation ID and its page's address, sorted by
   ID and compressed with Brotli. It leaves out what no `cref` can name, such as an explicit interface implementation.
2. `vendor/dotnet/pages.lock.json` names the map's address, when Microsoft last changed it, the number of pages and the
   copy's SHA-256, which a test checks.
3. `pnpm run update:dotnet-pages` makes both again from the map Microsoft serves at that moment, and stops, writing
   nothing, on a map whose form it doesn't know. It is run when the build refuses a type or member that
   learn.microsoft.com documents, as after a new version of .NET. The map is data and no program, so it is taken
   without the three days a package waits
   ([ADR-0009](project-template/0009-new-dependency-versions-wait-a-cooldown.md)).
4. The copy is built into the extractor, so the program and the map it was tested with are one commit.
5. The model lists the page of each .NET type and member it names, once each. A type of another package, which has no
   page there, has no link where a declaration names it, and stops the build where a comment refers to it, so its
   author writes `<c>` instead.

## Options considered

- **A fetch of the map in each build.** Rejected: each build would load and read hundreds of megabytes, and would fail,
  or change, with the network and with Microsoft's next publication, while the toolchain's commit stayed the same.
- **Addresses made from the ID by a rule.** Rejected: the pages of overloads, generic members and operators follow
  rules of their own with exceptions, and a rule can't tell a member that has a page from one that has none, so a link
  to nothing would pass.
- **The documentation files of the .NET SDK, to tell which members exist.** Rejected: they hold no addresses, and their
  members change with the SDK a library pins.
- **The whole map, compressed.** Rejected: most of it is versions no library targets and names no link shows.
- **A pinned copy of what a link needs** (chosen): about a megabyte, the same in every build of a commit, and a copy
  that has aged stops the build where it matters instead of drawing a wrong link.

## Consequences

- A library that uses a type newer than the copy can't refer to it from a comment until the toolchain has a new copy.
- Dependabot can't see the copy. Nothing watches the map, because a page it lacks stops a build and names itself.
- [#172](https://github.com/NCodeGroup/docs/issues/172) builds it.

## References

- [ADR-0009](project-template/0009-new-dependency-versions-wait-a-cooldown.md): New dependency versions wait a cooldown
- [ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md): The toolchain lives in this repository, and a library calls it by one pinned commit
- [ADR-1043](1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md): The build fails an undocumented member, a reference to nothing and a public type the model lacks
- [#172](https://github.com/NCodeGroup/docs/issues/172)
