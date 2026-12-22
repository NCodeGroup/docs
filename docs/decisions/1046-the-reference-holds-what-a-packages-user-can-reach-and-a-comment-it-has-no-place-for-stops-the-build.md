# 1046. The reference holds what a package's user can reach, and a comment it has no place for stops the build

- **Status:** Accepted
- **Date:** 2026-12-21
- **Deciders:** NCode Group
- **Amends:** 1043

## Context

The reference model holds a package's public API as its source declares it, with its documentation as structured
content ([ADR-1041](1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md)),
and the build fails on a member without a `<summary>`
([ADR-1043](1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md)).
Neither says which members count as public API, what a positional record's members take as their summary, which
framework a project for several is read for, or what happens to a documentation tag the model has no place for. The
compiler checks a comment's tags only in part, and its findings are warnings.

## Decision

**The model holds what a package's user can reach and its author wrote, and the extractor stops the build on
documentation the model has no place for.**

1. The model holds public types and members, and the protected and `protected internal` ones of a type that isn't
   sealed, since a user's own class reaches them. It holds nothing the compiler adds, such as a record's equality or a
   default constructor, and no base type, interface, accessor or attribute its reader can't see, nor an attribute that
   is conditional on a symbol the build doesn't define.
2. A primary constructor takes its type's `<summary>` and `<param>` tags, and a positional record's property takes the
   `<param>` tag of its name as its summary, because neither can hold a comment of its own.
3. A project that targets several frameworks is read for the newest .NET one.
4. The build also stops, naming the file and the line, on a comment that isn't well-formed XML, a tag the model has no
   place for, such as `<include>`, a `<param>`, `<typeparam>`, `<returns>` or `<value>` that describes nothing the
   declaration has, a second tag of a kind that is given once, and text outside a tag.
5. The build also stops on a project that doesn't restore, load as a C# project or compile, on a `dotnet` command on
   a project that takes longer than five minutes, on a PublicAPI file that isn't valid UTF-8, and on a public type no
   file of the repository declares, since its entry has no source to name.

## Options considered

- **Only `public` members.** Rejected: a base class's protected members are the API its derived classes are written
  against, and the PublicAPI files list them.
- **Every member the compiled assembly holds.** Rejected: nobody wrote or documented what the compiler adds, so each
  would fail the build for a `<summary>` it can't have.
- **A tag the model has no place for is dropped, or kept as text.** Rejected: the page would lack what its author
  wrote, with nothing to say so, and the build fails, never warns
  ([ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md)).
- **A page for each framework.** Rejected: a library's frameworks differ by what an older one lacks, and a reference
  for each repeats the rest.
- **This** (chosen): what a reader sees is what they can use, and each word an author writes is shown or stops the
  build.

## Consequences

- A library whose comments use `<include>`, or a tag of its own, writes that documentation in the comment before its
  site turns the reference on.
- A member that only an older framework has is in no reference.
- `schema/api-reference.schema.json` describes each entry, and the tests in `extractor/` show each rule.

## References

- [ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md): A page includes a compiled sample by its key when the site is built
- [ADR-1041](1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md): The reference model is a versioned JSON format, and the renderer refuses a version it does not know
- [ADR-1043](1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md): The build fails an undocumented member, a reference to nothing and a public type the model lacks
- [#171](https://github.com/NCodeGroup/docs/issues/171)
