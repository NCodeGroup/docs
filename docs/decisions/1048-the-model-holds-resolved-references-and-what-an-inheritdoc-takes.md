# 1048. The model holds resolved references and what an inheritdoc takes

- **Status:** Accepted
- **Date:** 2026-12-22
- **Deciders:** NCode Group
- **Amends:** 1043

## Context

The renderer draws the reference model and knows no C#
([ADR-1041](1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md)),
so what a `cref` names has to be settled by the extractor, which has the compiler. The build fails on a `cref`,
`<seealso>` or `<inheritdoc>` that resolves to nothing
([ADR-1043](1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md)).
C# leaves `<inheritdoc>` to the tools that read it: the compiler copies the tag, and editors differ on what it takes.

## Decision

**A reference in the model is the documentation ID of what it names, with that symbol's name as text, and a comment
with an `<inheritdoc>` holds what the tag takes, so nothing after the extractor resolves either.**

1. A `cref` names an entry of the model, in any of the library's packages, or a .NET type or member with a page
   ([ADR-1047](1047-a-dotnet-types-page-comes-from-a-pinned-copy-of-microsofts-map.md)). One that
   names several members, such as a method's name without its parameters, stops the build and asks for the parameters.
   One that names the static method the compiler makes from an extension member names that member.
2. Without a `cref`, `<inheritdoc>` takes the documentation of the member its declaration overrides, else of the
   interface member it implements, and for a constructor of its base class's with the same parameters. A class takes
   its base class's, unless that is `object`, and any other type the first interface it lists. With a `cref` it takes
   that of the symbol named, and `path` selects some of it as an XPath, `/summary` being a tag of the comment.
3. The comment keeps each tag it has and takes those it lacks: a `<param>` or `<typeparam>` by its name, an
   `<exception>` or `<seealso>` by what it names, and any other tag by its kind.
4. What it takes is written in the names of the declaration that takes it: its own parameter names, and its type
   arguments in place of the base type's parameters. A `<paramref>` to a parameter the declaration lacks is code.
5. The build stops on an `<inheritdoc>` that has nothing to take from, takes from a symbol without documentation, or
   whose `path` selects nothing, and on a comment that has no `<summary>` with what it takes. It also stops when what
   it takes holds a tag or a reference the model has no place for, and names the `<inheritdoc>` and the symbol.
6. A `<see>` in a compiled package's comment that names something without a page is text, because the library's author
   can't correct that comment.
7. Each type lists the extension blocks, of every package, whose receiver it is.

## Options considered

- **The renderer resolves references and merges comments.** Rejected: it would need the rules of C# that the compiler
  already has.
- **The compiler's own expansion.** Rejected: Roslyn has one for editors, and offers it to no other program.
- **An `<inheritdoc>` that takes nothing leaves the entry empty.** Rejected: the page would show a member with nothing
  to say, and the build fails, never warns
  ([ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md)).
- **The extractor resolves both** (chosen): the model says what a page shows, and one program knows C#.

## Consequences

- A comment that inherits from a .NET member shows the text the library's SDK has for it.
- An `<inheritdoc>` inside another tag, such as in a `<summary>`, has no place in the model and stops the build.
- [#172](https://github.com/NCodeGroup/docs/issues/172) builds it, and the tests in `extractor/` show each rule.

## References

- [ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md): A page includes a compiled sample by its key when the site is built
- [ADR-1041](1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md): The reference model is a versioned JSON format, and the renderer refuses a version it does not know
- [ADR-1043](1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md): The build fails an undocumented member, a reference to nothing and a public type the model lacks
- [ADR-1047](1047-a-dotnet-types-page-comes-from-a-pinned-copy-of-microsofts-map.md): A .NET type's page comes from a pinned copy of Microsoft's map
- [#172](https://github.com/NCodeGroup/docs/issues/172)
