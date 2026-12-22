# 1050. A site's build takes its reference model as a file, and draws it on pages of the toolchain's own

- **Status:** Accepted
- **Date:** 2026-12-22
- **Deciders:** NCode Group

## Context

The extractor writes a library's public API as a JSON model, which the renderer reads
([ADR-1041](1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md)),
and [ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md)
gives the pages their addresses, their place in the navigation and their links to the pages that explain a type. It does
not say how the model reaches Astro or what makes the pages. A library holds content only, and a build writes nothing to
it ([ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md)). The link
validator knows a page that is a Markdown file, and no other.

## Decision

**`scripts/site.mjs` takes the model's file as `--reference <file>`, or `DOCS_REFERENCE`. The build checks it before
Astro starts and draws its pages with one route the toolchain injects, from the model itself. No page of the reference
is ever a file.**

1. `src/reference/model.mjs` reads the file. It refuses a version other than the one it draws, a model that does not
   match its schema, a page of the site under `/reference/api/`, which is the reference's alone, a link of the
   documentation that leads to no page, and code in a language the code blocks do not highlight. A message about the
   documentation names the source file and line.
2. `src/reference/pages.mjs` works out each page, its sections and its anchors, and reads no file, so the
   configuration, the route and the tests share it. A section takes its anchor before a member does, and the second of
   two equal anchors ends in `-2`.
3. A member's anchor is made from its name and its parameters' types, such as `rent-int-out-span-byte`. An operator's
   symbol has no letters, so its anchor is made from the name its documentation ID holds, such as
   `operator-addition-vault-vault`.
4. A type is linked by its documentation ID: to its page in the model, to the page the model's `links` gives for it on
   learn.microsoft.com, or, for any other type of the `System` namespace, such as the one a C# keyword names, to the
   address learn.microsoft.com forms from its ID. A type with none of these is code with no link. A `cref` shows the
   name its target has in the model, in code, or the words its author gave it. It is linked in the same way, and one
   that names a member of the library leads to the member's anchor on its type's page. A link, or a `cref`, among the
   words of another link is its own words, or its name or its address when it has none, since a link cannot stand
   inside another.
5. A page of the site links into the reference as it links any page, and one that names a page or an anchor the
   reference does not have stops the build. After the build, each link on a reference page that names a heading is
   checked against the page it leads to.

## Options considered

- **An MDX file for each page, written into the run's folder.** Rejected: each name, declaration and comment would have
  to be escaped as MDX, and a message about a page would name a file nobody wrote.
- **A second content collection whose loader reads the model.** Rejected: Starlight reads its pages from one
  collection, so the pages would still need a route of their own.
- **The build running the extractor by itself.** Not decided here:
  [#174](https://github.com/NCodeGroup/docs/issues/174) runs it for a site whose configuration names its projects, and
  hands its model over this way.
- **A file named on the command, and a route the toolchain injects** (chosen), as it injects the 404 page
  ([ADR-1006](1006-the-toolchain-renders-the-404-page-and-supplies-one-when-a-library-has-none.md)).

## Consequences

- The renderer is built and tested without the .NET SDK, from the model the extractor's test expects.
- A change of the model's version changes `MODEL_VERSION` in `src/reference/model.mjs` with the schema and the
  extractor, and a test fails until they agree.
- A renamed member or parameter type changes its anchor, and the build names each page of the site that links the
  old one.
- The pages show what each `cref` names as its name in code, or as the words its author gave it, and the extractor
  resolves what it names
  ([ADR-1048](1048-the-model-holds-resolved-references-and-what-an-inheritdoc-takes.md)), so a reader sees a name as C#
  writes it.

## References

- [ADR-1001](1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md): The toolchain lives in this repository, and a library calls it by one pinned commit
- [ADR-1006](1006-the-toolchain-renders-the-404-page-and-supplies-one-when-a-library-has-none.md): The toolchain renders the 404 page, and supplies one when a library has none
- [ADR-1041](1041-the-reference-model-is-a-versioned-json-format-and-the-renderer-refuses-a-version-it-does-not-know.md): The reference model is a versioned JSON format, and the renderer refuses a version it does not know
- [ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md): A site turns its API reference on in its configuration, and the reference's pages stand under /reference/api/
- [ADR-1048](1048-the-model-holds-resolved-references-and-what-an-inheritdoc-takes.md): The model holds resolved references and what an inheritdoc takes
- [#173](https://github.com/NCodeGroup/docs/issues/173)
