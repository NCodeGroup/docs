# 1042. A site turns its API reference on in its configuration, and the reference's pages stand under /reference/api/

- **Status:** Accepted (amended by 1052, 1056)
- **Date:** 2026-12-21
- **Deciders:** NCode Group
- **Amends:** 1026

## Context

The renderer draws the reference model as pages of a library's site
([ADR-1037](1037-a-librarys-api-reference-is-generated-by-the-toolchains-own-extractor-and-renderer.md)), from the
projects the extractor loads
([ADR-1038](1038-the-references-extractor-is-a-dotnet-tool-written-in-csharp-on-roslyn.md)). A site's navigation has
one shape: for a library, a `Start` group first, a `Guides` group, and a last group labelled `Reference`
([ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)). An author
writes each link from the site's root, and the build adds the base path
([ADR-1003](1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md)). An API map
card links the page that explains its entry and shows that page's title
([ADR-1035](1035-an-api-map-card-names-the-page-that-explains-its-entry-by-the-pages-title.md)), and a label of the
navigation that takes more than one line fails the layout check
([ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md)). `site.url` in
`site.config.json` is where the site is served when the build is not told otherwise: the `SITE_URL` environment
variable takes its place.

## Decision

**A site turns its reference on with the `apiReference` key of `site.config.json`. The reference's pages stand under
`/reference/api/`, and the toolchain adds them to the navigation's last group, as a group labelled `API`.**

1. `apiReference` names the projects whose public API the reference shows, each a project file from the repository's
   root with forward slashes, as `package.project` is written, such as
   `{ "projects": ["src/NCode.Buffers/NCode.Buffers.csproj"] }`. A site without the key has no reference.
2. The reference's index, `/reference/api/`, lists the packages and their namespaces. A namespace's page is
   `/reference/api/<namespace>/` and a type's page `/reference/api/<namespace>/<type>/`, each name in lowercase with
   each `.` written as `-`, a nested type's name after its containing type's and a `-`, and a generic type's arity
   after a `-`, such as `/reference/api/ncode-buffers/vault-1/` for `NCode.Buffers.Vault<T>`. Two entries that get one
   address stop the build, naming both.
3. A member is a section of its type's page, its overloads together. An extension block is a section of the page of
   the class that declares it, and the page of its receiver's type lists it with a link to that section.
4. The toolchain adds a group labelled `API` as the last item of the navigation's last group: the reference's index,
   then one entry for each namespace, labelled with the namespace's name. A type's page is no entry of the navigation:
   its namespace's page lists it. A site writes no entry for the reference in its `sidebar`. This amends ADR-1026's
   navigation shape.
5. A type's page links the page that explains it from the type's XML documentation, as
   `<seealso href="/concepts/collections/"/>`: an `href` from the site's root leads to that page under the base path
   and shows the page's title, read as ADR-1035 reads it. An `href` from the site's root that names no page of the site
   stops the build, naming the type's file and line.

## Options considered

- **Pages at `/api/` at the site's root.** Rejected: a library's reference is its navigation's last group,
  `Reference`, and the address follows the navigation, as the API map's `reference/api-map` does.
- **Each type an entry of the navigation.** Rejected: a library's navigation would grow by every type it declares, and
  each type's name would be a label the layout check measures.
- **The explaining page named in a data file of the site**, as an API map entry's `page` names it. Rejected: a second
  list of the library's types, kept in step with the code by hand, which the reference exists to end.
- **The site's full address in the `href`**, such as `https://buffers.ncode.io/concepts/collections/`. Rejected: the
  address a site is served at is set for each build, since `SITE_URL` takes the place of `site.url`, and a link from
  the site's root is the form every link of a site takes (ADR-1003).
- **`<seealso href>` from the site's root** (chosen): the link lives with the type it explains, and the build checks it
  as it checks a page's link.

## Consequences

- A namespace's name is a navigation label, which the layout check fails when it takes more than one line.
- A page that moves breaks the build until each `href` that names it follows it.
- An editor's tooltip and the package's XML documentation file show such an `href` as a path from the site's root,
  which leads nowhere outside the site.
- [#173](https://github.com/NCodeGroup/docs/issues/173) renders the pages, and
  [#174](https://github.com/NCodeGroup/docs/issues/174) adds `apiReference` to `CONTRACT.md` and
  `schema/site.config.schema.json`.

## References

- [ADR-1003](1003-links-are-written-from-the-site-root-and-the-build-proves-none-leaves-the-base-path.md): Links are written from the site root, and the build proves none leaves the base path
- [ADR-1026](1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md): A site's navigation has one shape, and a site cannot replace a part the toolchain ships
- [ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md): The layout check fails a navigation label that takes more than one line
- [ADR-1035](1035-an-api-map-card-names-the-page-that-explains-its-entry-by-the-pages-title.md): An API map card names the page that explains its entry by the page's title
- [ADR-1037](1037-a-librarys-api-reference-is-generated-by-the-toolchains-own-extractor-and-renderer.md): A library's API reference is generated by the toolchain's own extractor and renderer
- [ADR-1038](1038-the-references-extractor-is-a-dotnet-tool-written-in-csharp-on-roslyn.md): The reference's extractor is a .NET tool written in C# on Roslyn
- [#170](https://github.com/NCodeGroup/docs/issues/170)
