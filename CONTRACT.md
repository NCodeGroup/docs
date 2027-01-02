# The content contract

What a library repository holds for its documentation site, and what the toolchain in this repository does with it.
Write pages against this file; [README.md](README.md) explains the setup, and the records in
[docs/decisions/](docs/decisions/README.md) explain why the rules are what they are.

A library is any repository whose site this toolchain builds. Paths below are relative to the library's repository
root unless they start with `src/`, `scripts/` or `schema/`, which are in this repository.

## 1. Files

```text
docs/site/                                the content folder (the workflow's content-path input names another)
  site.config.json                        required: the site's settings (section 2)
  index.mdx                               the landing page, served at the site's root
  start/quick-start.mdx                   the quick start, served at /start/quick-start/
  guides/derive-a-key.mdx                 a page, served at /guides/derive-a-key/
  404.mdx                                 optional: the page a missing URL gets (or 404.md)
  _components/Diagram.astro               optional: the library's own components
  _components/data/api-map.json           optional: the API map's data, for a site without `apiReference` (section 7)
  _assets/lifecycle.png                   optional: the library's own images
tests/**/*.cs                             the sample files (the samples setting names other globs)
src/**/*.csproj, global.json              the projects of the API reference, and the .NET SDK that loads them (section 2)
Directory.Build.props, BannedSymbols.txt  any file of the repository a page shows (section 4)
.github/workflows/docs.yml                the workflow that calls the toolchain (README.md)
build/site.mjs                            optional: runs the toolchain from any checkout (section 9)
```

- A page is an `.mdx` file. Its URL is its path under the content folder, lower-cased, without the extension, with a
  trailing slash. `index.mdx` in a folder is that folder's URL. A `.md` file also builds, as plain Markdown: it
  cannot import or use a component, and HTML written in it is published as written (section 5).
- A file or folder whose name starts with `_` is never a page. `_components/` and `_assets/` are the two such folders
  with a meaning.
- `404.mdx`, or `404.md`, at the root of the content folder is the page a missing URL gets, served as `/404.html`.
  A content folder with both fails the build. It is no page of its own: it has no `/404/` URL, no edit link and no
  "last updated" date, search leaves it out, and a sidebar slug cannot name it. A library without one gets the
  toolchain's page: "Page not found", the header's search box and a link to the site's start.
- `site.config.json`, dotfiles and `node_modules` in the content folder are not part of the site.
- The library holds no `package.json`, no lockfile and no Astro or Starlight configuration.
- A library whose site stands in a folder of its repository, as this toolchain's `fixture/` does, gives that folder to
  the workflow's `library-path` input, relative to the repository's root, `.` by default. The paths the build reads,
  the content folder (`content-path`) and the sample files among them, are then relative to that folder, and a
  `global.json` is looked for from it upward.
- `pnpm run site new <library folder>`, run in this toolchain's folder, writes these files for a new site, filled with the library's names (section 9).
- Avoid a folder name the repository's `.gitignore` ignores (`release/`, `debug/`, `packages/`, `publish/`, `log/` in
  the .NET template's): `git check-ignore -v <path>` says whether a new page will be committed.

## 2. `site.config.json`

JSON, checked against `schema/site.config.schema.json` before anything is built. An unknown key, a missing key or a
wrong value stops the build with a message that names the key. For editor support, start the file with
`"$schema": "https://raw.githubusercontent.com/NCodeGroup/docs/main/schema/site.config.schema.json"`.

| Key | Required | Meaning |
| --- | --- | --- |
| `title` | Yes | The site's name: browser titles, search, link previews. For a library, its package name |
| `description` | Yes | One sentence: the meta description of a page that has none |
| `repository.url` | Yes | The repository's URL, no trailing slash: the header's link and every edit link |
| `repository.branch` | No | The default branch, which edit links open. Default `main` |
| `site.url` | Yes | The site's URL with its base path, no trailing slash, such as `https://buffers.ncode.io`, or `https://ncodegroup.github.io/Buffers` for a site under a base path |
| `sidebar` | Yes | The navigation: groups, in the order shown (below) |
| `product` | No | The name beside the mark in the header, such as `Buffers`. Default: `title` |
| `mark` | No | `ncode` (default) or `ncode-identity`: which lockup the header shows |
| `kind` | No | `library` (default) or `product`: the master page the site is laid out on (below) |
| `package` | No | The NuGet package the site documents: the landing page's install command and badges (below) |
| `apiReference` | No | The projects whose public API the site's API reference shows (below). Default: no reference |
| `version` | No | The label on the header's readout, such as `v5`; at most 16 characters |
| `social` | No | The header's links, each `{ "label", "href" }`. Default: one, `GitHub`, to the repository |
| `samples` | No | Globs of the files that hold sample regions, under the repository root. Default `["tests/**/*.cs"]` |
| `editLinks` | No | Whether each page links to its source. Default `true` |
| `lastUpdated` | No | Whether each page shows the date of the last commit that changed it. Default `true` |
| `requiredHeadings` | No | Headings the pages a glob names must have, in order (below). Default: none |

The "last updated" date comes from the library's git history: `git log` for the content folder. A page shows a date
once its file is committed, and the date is that of the newest commit that changed the file. A page that is not
committed yet shows none, an edit that is not committed does not move the date, and a library folder that is not a
git repository shows no dates. The workflow checks out the library's full history for this; a shallow clone would
give every page the date of its one commit. When the folder is in a repository but `git log` fails, because git is
not installed, the repository belongs to another user, or its `.git` file points to a folder that is gone, no page
shows a date and the build prints a warning with the folder and git's message, as an annotation in GitHub Actions.
The build still passes.

`site.url` is a fallback. The workflow sets the `SITE_URL` environment variable from the repository's Pages settings
on a deploying run, and that value wins; a pull request build and a local build use `site.url`. The base path is the
path of whichever URL is used: `/Buffers` for the example above, `/` for a custom domain.

### `sidebar`

An array of groups. A group is `{ "label", "items" }`, with optional `"collapsed": true` and `"badge"`. An item is one
of:

| Item | Example | Shows |
| --- | --- | --- |
| A page, by slug | `"guides/derive-a-key"` | The page's title |
| A page with a label | `{ "slug": "reference/behaviour", "label": "Behaviour" }` | The label |
| A link | `{ "label": "Changelog", "link": "https://…" }` | A site-absolute path or an absolute URL |
| A folder | `{ "autogenerate": { "directory": "guides" } }` | Every page of the folder |
| A group | `{ "label": "Advanced", "items": [ … ] }` | A nested group |

A slug is a page's path under the content folder without the extension. The landing page's slug is `index`:
`{ "slug": "index", "label": "Overview" }` lists it. A folder's pages are ordered by each page's
`sidebar.order` frontmatter, then by file name. A `badge` is a string, or `{ "text", "variant" }` with variant `note`,
`tip`, `caution`, `danger`, `success` or `default`. A slug that names no page stops the build.

The navigation has one shape, and the build stops on a `sidebar` that breaks it, naming each rule:

- Every top-level entry is a group.
- The first group is `Start`. Its first entry is `{ "slug": "index", "label": "Overview" }` and its second is
  `start/quick-start`.
- A library has a `Guides` group, ends with a `Reference` group, and collapses no top-level group (a nested group may be
  `"collapsed": true`). The groups between `Guides` and `Reference` are the site's own.
- Every group has an entry, but for the last group of a site with `apiReference`, which may have none: the toolchain
  adds to it the entry `API reference`, which leads to the reference's index.

On a product site the rules of `Start` hold for its first section, and each section may have groups of its own. A
library's `sidebar` looks like this, and `src/sidebar.mjs` checks it
([ADR-1026](docs/decisions/1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)):

```json
"sidebar": [
  {
    "label": "Start",
    "items": [{ "slug": "index", "label": "Overview" }, "start/quick-start"]
  },
  { "label": "Guides", "items": [{ "autogenerate": { "directory": "guides" } }] },
  { "label": "Concepts", "items": ["concepts/lifecycle"] },
  { "label": "Reference", "items": ["reference/behaviour"] }
]
```

### `kind`

A library's site, `"kind": "library"` or no `kind`, is laid out by Starlight's own site bar (brand, search, links,
theme switch) and navigation, which shows every group.

On `"kind": "product"`, each top-level group of `sidebar` is a section. The site bar names the sections after the
brand, each linking its first page (the first slug, folder page or site-absolute `link` in it, never an external URL),
and marks the section being read. The navigation shows that section's name and its entries. Below 50rem, where the site
bar has no room, the menu lists the sections above the entries. A page no section holds shows the whole navigation, and
the 404 page marks no section. Each section needs a page, by its slug, a site-absolute `link` or a folder of pages with
`autogenerate`.

On a page of the API reference, which a site with `apiReference` has, the rail is the reference's own, on a library and
on a product alike (section 5).

### `package`

```json
"package": { "id": "NCode.Buffers", "coverage": true, "bestPractices": "16727" }
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | Yes | The package's ID on nuget.org: `dotnet add package <id>` on the landing page, and its version and downloads badges |
| `project` | No | The project or props file, from the repository root, whose `TargetFramework` or `TargetFrameworks` the target framework badge shows. Default `src/<id>/<id>.csproj` |
| `workflow` | No | The file in `.github/workflows/` whose status on the default branch the CI badge shows. Default `ci.yml` |
| `coverage` | No | `true` when the repository publishes its coverage to Codecov: the coverage badge. Default `false` |
| `bestPractices` | No | The project's number at bestpractices.dev, as a string of digits: the OpenSSF Best Practices badge |

### `apiReference`

```json
"apiReference": { "projects": ["src/NCode.Buffers/NCode.Buffers.csproj"] }
```

| Field | Required | Meaning |
| --- | --- | --- |
| `projects` | Yes | At least one C# project file, from the repository root with forward slashes and no hyphen at its start: one for each package the reference shows |

The build reads the public API of these projects and its XML documentation from the library's code, and adds the
reference's pages to the site (section 5). It loads the projects with the .NET SDK that the library's `global.json`
names, so the site needs that file, in the library's folder or a folder above it, and the SDK on the machine that builds
it; the workflow installs it. Each project documents every public type and member and lists its public API in
`PublicAPI.Shipped.txt` and `PublicAPI.Unshipped.txt`, as the public API analyzer writes them
([ADR-1043](docs/decisions/1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md)).
A site with `apiReference` has no API map: with `_components/data/api-map.json` too, the build stops, naming both
([ADR-1044](docs/decisions/1044-a-site-shows-its-api-reference-or-its-api-map-never-both-and-site-new-writes-the-reference-into-a-librarys-site.md)).

### requiredHeadings

An array of rules, for a library whose pages of one kind keep one skeleton:

```json
"requiredHeadings": [
  { "pages": ["guides/*"], "headings": ["## The usual code", "## Checklist"], "except": ["guides/review-checklist"] },
  { "pages": ["guides/ban-leaky-apis"], "headings": ["## Check your work"] }
]
```

| Field | Required | Meaning |
| --- | --- | --- |
| `pages` | Yes | At least one glob of page slugs: the pages the rule covers |
| `headings` | Yes | At least one heading: `##` to `######`, a space, and the text a reader sees |
| `except` | No | At least one slug of a page the rule leaves out |

- A slug is a page's path under the content folder without the extension, lower-cased, as in the sidebar:
  `guides/derive-a-key`. A glob is matched against the slug: `*` stands for any characters but `/`, `?` for one
  character but `/`, and `**` for any number of folders, so `guides/*` covers the pages directly in `guides/` and
  `guides/**` every page below it. Every page of the content folder has a slug, whether or not the sidebar lists it;
  the 404 page has none.
- A covered page has every heading of the rule, and their first appearances come in the listed order. Other headings
  may come between them. A heading is matched by its level and its text, exactly and case-sensitively, as the page
  shows it: `## Checklist` is not `### Checklist` or `## checklist`.
- A heading written in a fenced code block, rendered by a component or written as HTML does not count. A heading
  written in Markdown inside a component's children does.
- Rules are independent: a page may be covered by several, and each checks its own headings. `except` leaves a page out
  of its own rule only.
- The build stops, naming the page, the rule and `site.config.json`, on a covered page that lacks a heading (the
  message says to add it, or to add the page's slug to the rule's `except`) and on a covered page whose headings
  are out of order. It stops before the pages are built on a rule with a glob that matches no page, on an `except`
  that is not a page the rule's globs match, and on a heading a rule lists twice. When several of these are wrong, the
  one message lists each.

## 3. Frontmatter

| Key | Required | Meaning |
| --- | --- | --- |
| `title` | Yes | The page's heading, its browser title and its label in the navigation |
| `description` | No | Shown under the title as the lede, and used as the meta description |
| `numbered` | No | `true` numbers the page's second-level headings in the margin, for a procedure |
| `sidebar` | No | `order`, `label`, `badge`, `hidden`: the page's entry in an autogenerated group |
| `template` | No | `splash` for a page with no navigation and a wide layout, such as the 404 page; a hero with no `image` there is one column, so its title has the width of the page. The landing page keeps the default template (below) |
| `hero` | No | The landing page's headline, line and keys: `title`, `tagline` and `actions` (below). On another page, such as a 404 page, Starlight's hero |
| `tableOfContents` | No | `false`, or `{ minHeadingLevel, maxHeadingLevel }` |
| `prev`, `next` | No | `false`, or `{ link, label }`, to replace the previous and next page |
| `editUrl`, `lastUpdated` | No | `false` to leave one out; a URL or a date to replace it |
| `pagefind`, `draft` | No | `pagefind: false` leaves the page out of search; `draft: true` out of production builds |

These are Starlight's frontmatter keys plus `numbered`.
[Starlight's frontmatter reference](https://starlight.astro.build/reference/frontmatter/) has the full form of each
key and the ones this table leaves out. A key with a wrong value stops the build; an unknown key is ignored without a
word, so check its spelling.

### The landing page

`index.mdx` at the root of the content folder is the landing page, and a folder's `index.mdx` is that folder's page,
under the rules of any other page. The toolchain draws the landing page's head, the hero, in the text column; the page
keeps its navigation and its "On this page" index. A site writes the words:

```mdx
---
title: NCode.Buffers
description: Rent, use and zero buffers that hold secrets.
hero:
  title: Keep secrets out of the garbage collector's reach
  tagline: >-
    Buffers rents memory that is zeroed when you are done with it.
  actions:
    - text: Quick start
      link: /start/quick-start/
      icon: right-arrow
    - text: API reference
      link: /reference/api/
      variant: secondary
---
```

The hero is a page's head, in order: the headline, `hero.title`, at most two lines, set as the page's title; the line,
`hero.tagline`, one paragraph, else the site's `description`, set as a lead; the keys, `hero.actions`, a primary one to
the quick start and at most one secondary; and `dotnet add package <id>` with `package`. A hairline ends it. The site
bar names the product, so the hero does not.

Its sections are second-level headings from this table, in order. A page leaves out one it has nothing for and adds
none:

| Heading | Holds |
| --- | --- |
| `## Start here` | Required: two to four `LinkCard`s in a `CardGrid`, such as the quick start, the page that picks a type, "Find your situation" and the API reference |
| `## At a glance` | One sentence and one sample |
| `## What it does, and what it does not` | Two `Card`s of short lines |
| `## Find your situation` | `<Situations>`: sentence stems, each completed by guides |
| `## In the package` | `<Badges />`, then facts about the package |

Third-level headings may stand under any of them. The build stops, naming the page, on a landing page that:

- has a `hero.image`;
- sets `tableOfContents: false` or `template: splash`;
- has no `hero.title`, or a `hero.tagline` of more than one paragraph (a line break in its value, which a folded `>-`
  value has only where a blank line separates two paragraphs);
- has more than two `hero.actions`;
- has a second-level heading not in the table, out of its order or twice, or no `## Start here`;
- shows an image from `img.shields.io`, `api.scorecard.dev`, `codecov.io` or `www.bestpractices.dev`, or a workflow's
  `badge.svg`, that `<Badges />` does not draw.

A heading written as HTML or drawn by a component is not one of the page's sections.

## 4. Samples and repository files

### Samples

A page never holds a copy of library code that must compile. It includes a region of a sample file by key:

````mdx
```cs snippet=QuickStart
```

```cs snippet=QuickStart title="Signatures.cs" {4} ins={7-8}
```
````

The fence is empty; its language, `cs`, comes first; `snippet=Key` names the region. The key is written without
quotes: `snippet=QuickStart`. In `snippet="QuickStart"` the quotes are read as part of the key, which then names no
region and stops the build. A fence with no language before `snippet=Key` stops the build.

Everything else in the info string is passed on to the code block: `title="…"`, marked lines `{4}` or `{1, 4-6}`,
`ins={…}`, `del={…}`, `"marked text"` and `wrap`. Line numbers and collapsed sections are not installed. In the
sample file:

```cs
// begin-snippet: QuickStart
using var keyOwner = BufferFactory.Rent(32, isSensitive: true, out Span<byte> key);
// end-snippet
```

- The marker lines are exactly `// begin-snippet: Key` and `// end-snippet`, alone on their line apart from
  indentation. Nothing follows the key.
- A key is letters, digits, `_`, `.` and `-`, starting and ending with a letter or digit. Use PascalCase. Keys are
  unique across every sample file.
- The page shows the region as MarkdownSnippets would write it into a README: marker lines dropped, the first line's
  indentation removed from every line, runs of blank lines collapsed to one, trailing blank lines trimmed.
- Regions may nest; an inner region's marker lines are dropped from the outer one.
- No other comment line starts with `// begin-snippet` or `// end-snippet`, in any case or spacing: it is reported as
  a malformed marker. The same text inside a line of code, such as in a string, is left alone.
- A tab in a sample is shown as two spaces; indent sample files with spaces, as `.editorconfig` says.
- `#region` is not a sample marker.
- A `samples` glob names files under the repository root. Each file it matches is checked by its real path, with
  every symbolic link on its path followed, against the root's real path: a file that `..`, another pattern or a
  symbolic link puts outside the repository stops the build, naming the glob and the file, and so does a symbolic
  link that leads nowhere or around in a loop. A file reached through symbolic links that stay inside the repository
  is read like any file, and a root reached through a symbolic link, such as a checkout under a linked folder,
  builds.
- `*` and `**` never descend into a folder that is a symbolic link, so such a folder is read only where a glob
  writes out its path, such as `tests/shared/*.cs` or `tests/shared/**/*.cs`.
- Only symbolic links are followed: a hard link, or a folder mounted inside the repository, is read where it
  appears. A git checkout holds neither.
- Folders named `bin`, `obj`, `node_modules`, `TestResults` and `.git` are never read, whatever the globs say: a file
  in one is left out, also where a symbolic link leads into the folder, and a symbolic link in one is never
  followed, so it cannot stop the build.

To show the marker syntax itself on a page, put it in an ordinary fenced block: only the `snippet=` attribute makes a
block a sample.

### Repository files

A page never holds a hand copy of a file of the library's repository either. It names the file, and the lines it
shows by their text, in an empty fenced block, and the build fills the block, titles it with the path, and puts a
caption under it that links those lines on GitHub:

````mdx
```txt file=BannedSymbols.txt
```

```xml file=Directory.Build.props from="<ItemGroup Condition=" to="</ItemGroup>"
```
````

| Info string | Shows |
| --- | --- |
| `txt file=BannedSymbols.txt` | The whole file |
| `txt file=BannedSymbols.txt to="P:System.Text.Encoding.Default;"` | From the first line to the line that holds the `to` text |
| `xml file=Directory.Build.props from="<ItemGroup Condition=" to="</ItemGroup>"` | From the line that holds `from` to the first line from there that holds `to` |
| `yaml file=.github/workflows/docs.yml from="jobs:"` | From the line that holds `from` to the end |

- The fence is empty; its language comes first. The language is one that the code blocks highlight (a language's name
  or alias in Shiki's list, written as Shiki spells it, in lower case), or `txt`, `text`, `plaintext` or `plain` for
  plain text.
- A value is bare, with no white space and no quote (`file=BannedSymbols.txt`), or quoted with `"`, holding no `"`,
  or with `'`, holding no `'`. A value that holds white space is quoted. `from` and `to` are written once each.
- `from` and `to` match as a case-sensitive substring of one line. `from` is on exactly one line of the file: when its
  text is on several, give longer text. `to` is the first line at or after the `from` line, or at or after the first
  line without `from`, that holds it; when it is on the `from` line, the page shows that one line. Without `from` the
  page starts at the first line, and without `to` it runs to the end of the file.
- `lines=` does not exist. A range of line numbers shows other lines once the file changes, and the build still
  passes; the text a page names is text the file holds, and a change to it stops the build, naming it.
- The path is relative to the library's repository root: no leading `/` or `\`, no drive, no backslash, and no empty,
  `.` or `..` segment. It names a file that exists and is neither a folder nor in `.git`, whatever the letter case of
  the folder's name; its real path, with every symbolic link followed, is under the repository's real path, and a link
  that leads out stops the build. `bin`, `obj`, `node_modules` and `TestResults` are allowed here, unlike in a
  `samples` glob. The file is at most 1 MiB, is UTF-8 text without a null character, and is not empty.
- The page shows the file's lines from the first to the last selected, without the blank lines at either end, and
  with the longest run of spaces and tabs that starts every non-blank line removed from each of them. Blank lines
  inside are kept, and a selection of blank lines only stops the build.
- Everything else in the info string is passed on to the code block: `title="…"`, marked lines `{4}`, `ins={…}`,
  `del={…}`, `"marked text"` and `wrap`. The line numbers of marked lines count from the first line shown. A block
  with no `title=` is titled with the path as written.
- The caption is a link under the block, `<repository url>/blob/<commit>/<path>`, with `#L7-L10` for lines 7 to 10 of
  the file, `#L4` for line 4 alone and no fragment for the whole file; the numbers are the file's own, not the
  block's. Its label is the path, the lines and the commit's first seven characters, such as
  `Directory.Build.props, lines 7–10 at 589501c`, `src/X.cs, line 4 at 589501c` and `BannedSymbols.txt at 589501c`.
- The commit is the library's `HEAD` when the site is built. A pull request's build links the merge commit GitHub
  makes for it, which is the commit its checkout is at. An edit that is not committed shows on the page and not at the
  link. When git cannot read the commit, the caption links the default branch, labelled `on main` where the branch is
  `main`, and the build prints a warning with the reason once, as an annotation in GitHub Actions; the build still
  passes.
- A block takes `snippet=` or `file=`, not both, and `from=` and `to=` only with `file=`.

`file=` is for build files, banned-symbol lists and data files, which no test compiles. Code that must compile stays
a sample, so the page shows what the library's tests ran.

## 5. Links

Write every internal link site-absolute, from the site's root, with a trailing slash: `/guides/derive-a-key/`, with a
fragment `/guides/derive-a-key/#salt`. Never write the base path (`/Buffers/…`) and never a relative link (`../x/`).
The build adds the base path, so the same page works under `/Buffers/` and at the root of a custom domain. A link
that already starts with the base path stops the build, naming the page and the link as it should be written. A link
to another site, such as another library's, is a full URL: `https://other.ncode.io/`.

| Where the link is written | Base path added |
| --- | --- |
| Markdown link or image: `[text](/x/)`, `![alt](/x.png)` | Yes |
| In an `.mdx` page: `<a href="/x/">`, `<img src="/x.png">`, `<LinkCard href="/x/">`, `<LinkButton href="/x/">` as plain text | Yes |
| In a `.md` page: `<a href="/x/">` and `<img src="/x.png">` written as HTML | Yes |
| Frontmatter: `hero.actions[].link`, `prev.link`, `next.link` | Yes |
| `sidebar` in `site.config.json`: slugs and `link` | Yes |
| An attribute written as an expression, `href={…}`, or a link inside another component's props | No: the build fails |
| In a `.md` page: a link on any other HTML element, such as `<video poster="/x.png">` | No: the build fails |
| HTML inside `hero.tagline` or `banner.content` | No: the build fails |

A link the build cannot fix is not published: after the build the `href`, `src`, `srcset`, `action` and `poster`
attributes of every tag of every built page are read, and a site-absolute URL without the base path stops the build,
naming the page and the link. A link shown as code, such as `<a href="/x/">` in a code block or a line of code, is
text and is not checked. A component that must compute a link builds it from
`import.meta.env.BASE_URL`, which ends with a slash: `` href={`${import.meta.env.BASE_URL}guides/x/`} ``.

A link to a page or a heading that does not exist stops the build, wherever it is written: the link validator reports
one in a page's body or frontmatter by page and line, and a check of the built pages reports any other, such as a
`link` of the sidebar, by the built pages that have it. A heading (`#salt`) is checked in a page's body and
frontmatter only. External links (`https://…`) are left as written and are not checked.

A link to one of the library's decision records shows the record's title. Write the number alone as the link's text,
`ADR-<number>`, and link the record, `<repository.url>/blob/<branch or tag>/docs/decisions/<number>-<slug>.md`,
such as `- [ADR-1540](https://github.com/NCodeGroup/Secrets/blob/main/docs/decisions/1540-<slug>.md)`. The build reads
the title from the record's first line, `# <number>. <title>`, in the library's checkout. A link that is all its list
item holds, as in a page's closing "Related" list, reads `ADR-<number>: <title>`, with each span of the title between
backticks shown as code. A link in a sentence keeps its words, and gets `ADR-<number>: <title>` as its `title`
attribute. Any other link, such as one to another repository's record or one with other words, is left as written. A
link to a record the library does not have, to a record whose first line is not that heading, or whose number is not
its record's stops the build, naming the page and the link
([ADR-1033](docs/decisions/1033-a-link-to-a-decision-record-shows-the-records-title-read-from-the-librarys-repository.md)).

A page links into the site's API reference (below) as it links any page, `/reference/api/ncode-buffers/vault-1/`, and
to a member by its anchor, which is made from the member's name and the types of its parameters:
`/reference/api/ncode-buffers/vault-1/#rent-int`. A page or an anchor the reference does not have stops the build.

A component's text that `inline` marks up, such as an API map card's `summary` or a site's own data, shows a record's
title the same way, the whole text standing for the list item, and a link there that the build cannot place stops
the build too, naming the text (section 7,
[ADR-1036](docs/decisions/1036-a-components-text-shows-a-decision-records-title-as-a-pages-link-does.md)).

### The API reference's pages

A site with `apiReference` (section 2) has a page for each namespace and each public type of its projects, drawn from
the library's code and its XML documentation, and no file in the content folder
([ADR-1042](docs/decisions/1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md),
[ADR-1050](docs/decisions/1050-a-sites-build-takes-its-reference-model-as-a-file-and-draws-it-on-pages-of-the-toolchains-own.md)):

- The index is `/reference/api/`, a namespace's page `/reference/api/<namespace>/` and a type's
  `/reference/api/<namespace>/<type>/`, each name in lowercase with each `.` written as `-`, a generic type's arity
  after a `-`. The types of no namespace stand under `/reference/api/global/`. The folder is the reference's alone: a
  page of the content folder with an address in it stops the build.
- The navigation's last group ends with one entry, `API reference`, which leads to the index. On a page of the
  reference, the rail is the reference's own: a link back to the guides and concepts, the reference's name, a filter
  and a tree of its namespaces and types
  ([ADR-1055](docs/decisions/1055-a-sites-api-reference-is-a-section-of-the-rail.md)). A namespace stands under the
  namespace whose name it extends, labelled with the segments it adds, and the namespaces that extend no other stand
  under the longest start their names share, labelled with it in full: `NCode.Secrets.AwsKms.Facades` is `Facades`
  under `AwsKms` under `NCode.Secrets`. A namespace's row opens to its `Overview`, its namespaces and its types, each
  type with the mark of its kind, in alphabetical order. The branches that hold the page are open on its first load,
  and a reader's changes are kept from page to page. The filter narrows the tree by the name of a type or a member as
  the reader types, and `/` focuses it; it needs a script, and without one the tree still opens and closes. A page of
  a namespace or a type opens with a breadcrumb of its package, its namespace and its type. A label too long for the
  rail ends in an ellipsis and shows its whole name on hover and focus, so no namespace or type has to be renamed for
  the rail's sake
  ([ADR-1056](docs/decisions/1056-the-api-reference-is-browsed-by-a-tree-of-its-namespaces-and-types.md)).
- A name too long for its column, in a heading, a table, a list or a link, breaks between its words: after a
  dot, after an opening bracket and between `Key` and `Provider`, so no type or member has to be renamed for the layout
  check's sake.
- A type's documentation links a page of the site with `<seealso href="/concepts/lifecycle/"/>`, which the type's head
  shows as its guide, by the page's title, and with `<see href="/concepts/lifecycle/"/>` in a sentence. An `href` is a
  path from the site's root, or a full `http`, `https` or `mailto` URL. One that leads to no page stops the build,
  naming the source file and line, and one that names a heading its page does not have stops it after the build, naming
  the built page.
- A `<code>` element is C# unless it has a `language` the code blocks highlight.

The build stops, naming the source file and line, on a public type or member without a `<summary>`, on a `cref` that
names nothing, on an `<inheritdoc>` with nothing to take, on a documentation tag the reference has no place for, and on
a public type the PublicAPI files declare and the reference lacks
([ADR-1043](docs/decisions/1043-the-build-fails-an-undocumented-member-a-reference-to-nothing-and-a-public-type-the-model-lacks.md)).

## 6. Images and other assets

An image lives in `_assets/` and is referenced through the alias, or by a path relative to the page's own file
(`./_assets/x.png` from a page in the content folder, `../_assets/x.png` from a page one folder down). Both are
optimized and served from under the base path, and an image that does not exist stops the build. For example:

```mdx
![A vault is rented, used, then disposed](../_assets/lifecycle.png)
![The same image](@site/assets/lifecycle.png)

import { Image } from 'astro:assets';
import lifecycle from '@site/assets/lifecycle.png';

<Image src={lifecycle} alt="A vault is rented, used, then disposed" width={360} />
```

There is no folder of files served as they are: a library cannot add a file at a fixed URL (a download, a `CNAME`).
The favicons are the toolchain's.

### Diagrams

A code block in the `mermaid` language is a diagram: the build draws it with Mermaid, as an SVG in the page, and no
script ships with it
([ADR-1058](docs/decisions/1058-a-mermaid-diagram-is-drawn-when-the-site-is-built.md)). A block Mermaid cannot read
stops the build, named by the page's file and the line Mermaid stopped at (section 8).

````mdx
```mermaid
sequenceDiagram
    accTitle: The life of a vault
    accDescr: A caller rents a vault, writes its secret into it, and disposes of it.
    Caller->>Vault: Rent(length)
    Caller->>Vault: Dispose()
```
````

Give a diagram an `accTitle` and an `accDescr`: a screen reader names and describes it by them. Without them it is
named "Diagram" and described by its own text, which "The diagram as text", under it, opens for anyone. A diagram
takes the brand's colours, in the light and the dark theme, and its text is set in the brand's sans-serif, as the
page's is, measured with that font's own widths, so it fits the boxes drawn for it. A page can write every diagram
type of the `mermaid` package that `package.json` pins.

The build lays a diagram out to fit, so its reader sees it whole
([ADR-1059](docs/decisions/1059-a-diagram-is-laid-out-to-fit-the-content-column-and-a-phone-when-the-site-is-built.md)).
It draws one for the content column and, when that one is too wide for a phone, one more for a phone, each in the
roomiest layout that fits: it wraps labels and messages, sets the parts closer together, and lays out from top to
bottom what does not fit from side to side. So write no spacing into a diagram, and let the text around it name its
parts, never their place, such as "on the left". What makes a diagram wide is the number of parts side by side and
their longest words: give it fewer, or shorter ones, when its text is small on a phone. Only a diagram that no layout
makes narrow enough scrolls sideways inside its figure.

## 7. What a page may import

| Import | What it is |
| --- | --- |
| `@ncodegroup/docs/components` | The shared components (below) |
| `@site/components/<file>` | The library's own component, `_components/<file>` |
| `@site/assets/<file>` | The library's own image, `_assets/<file>` |
| `astro:assets` | Astro's `Image` and `Picture` |

Nothing else. A page cannot import an npm package of the library's choosing, because the library has no manifest; a
library that needs one asks for it in this repository. `@astrojs/starlight/components` resolves too, but pages name
`@ncodegroup/docs/components`, which re-exports it.

`@ncodegroup/docs/components` exports Starlight's `Aside`, `Badge`, `Card`, `CardGrid`, `Code`, `FileTree`, `Icon`,
`LinkButton`, `LinkCard`, `Steps`, `TabItem` and `Tabs`, seven of this toolchain's own, and the text helpers `inline` and
`sitePath`:

| Component | Use |
| --- | --- |
| `<ApiMap group="vaults" />` | One group of the API map, drawn from `_components/data/api-map.json` (below) |
| `<Status state="success">Yes</Status>` | A lamp and a word. `state`: `on` (default), `off`, `success`, `warning`, `danger` |
| `<Readout>32 bytes</Readout>` | One value in the mono face, on the listing's surface |
| `<Braces>32 bytes</Braces>` | A value between the braces of the NCode mark |
| `<Pitfalls>` … `</Pitfalls>` | A guide's pitfalls: a Markdown list inside it, one titled entry per pitfall (below) |
| `<Badges />` | The package's badges in one row, from `package` and `repository` in `site.config.json`, under the landing page's `## In the package` (section 3) |
| `<Situations>` … `</Situations>` | "Find your situation" on the landing page: a Markdown list inside it, one item per sentence stem in bold, each with a nested list of links (section 3) |

`inline(text, where)` escapes the text and marks up `` `code` `` and `[label](/x/)`, a site-absolute link that gets the
base path. A link to one of the library's decision records, `[ADR-<number>](<record>)`, shows the record's title as a
page's does (section 5): it reads `ADR-<number>: <title>` when it is all the text holds, as in a matrix's cell that
names a record, and a link in a sentence keeps its words and gets that title as its `title` attribute. `where`, which
is optional, names the text in the message of such a link the build cannot place, such as the data file and the entry
the text comes from; without it, the message quotes the text. `sitePath(path)` gives a site-absolute path under the
base path. A library's own component imports both from `@ncodegroup/docs/components`.

A file under `_components/`, at any depth, whose name before its first `.` is a component in the table above or starts
with `Landing` or `Hero` stops the build, naming the file and the import that takes its place (`src/shipped.mjs`,
[ADR-1026](docs/decisions/1026-a-sites-navigation-has-one-shape-and-a-site-cannot-replace-a-part-the-toolchain-ships.md)).

Callouts need no import: `:::note`, `:::tip`, `:::caution` and `:::danger`, with an optional title, `:::tip[Title]`.

A table written in Markdown needs no import either. In a window narrower than 40rem (640 px), such as a phone's, it
is shown as a stack of rows: each cell on a line of its own, under its column's name, which the build copies from the
head cell. Keep head cells short, since each is repeated on every row there; a column whose head cell is empty, such
as a column of row names, shows its cells without a name. A table written as HTML, or one a library's component
renders, is not stacked.

A Markdown table must fit the content column. Its cells wrap, so most tables do. One that still cannot fit, because it
has too many columns or long words in them, scrolls sideways inside the column, so a published page stays readable,
but the layout check (section 8) fails it: give it fewer columns, or lay its data out as a card per entry, as below. A
table kept wide on purpose is a library's own component whose root is marked `data-scrolls`.

Code in a body cell of a Markdown table wraps only between its words. The build marks a break after a `.`, `_`, `:`,
`-` or `/` that follows a letter or digit, where a lowercase letter or a digit meets a capital, as between `Pulse`,
`Not` and `Found`, and before the word that follows an acronym, as between `XML` and `Http`. A run of more than 20
characters with no such break, such as a hash, breaks every 20 characters. So a column of code is never narrower than
its longest word: a name with no break in it, such as `Disposed`, keeps its line, a long one, such as a test name,
breaks at its words, and one of several words beside a column of prose may break between them. Code in a head cell,
in a table written as HTML or outside a table is not marked.

A library's own component is an `.astro` file in `_components/`. It may import from the same four places, styles
itself with the brand's public tokens, each prefixed `--nc-`: the colour roles, the type roles, the font families,
elevation and the measures (`var(--nc-color-screen)`, `font: var(--nc-type-value)`, `var(--nc-space-4)`). It never
states a colour of its own, and never reads a step of a colour ramp or of the type scale, such as `--nc-blue-600` or
`--nc-text-sm`, which a brand release may change. It puts the class `not-content` on its root element so the page's
text styles stay off it. It ships no client-side script that loads from another origin. The build reads every `.astro`
and `.css` file under `_components/` before it starts, and stops on a `--nc-` token the brand does not define or on a
step of a ramp or scale, naming the file and the token.

A page's content column is as wide as the window leaves it between the navigation, a rail at the window's start, and,
from 72rem (1152 px), the page's "On this page" index, a rail at the window's end as wide as the navigation. Measured
on the fixture in headless Chromium, 2026-12-23, at the widths the layout check loads; `pnpm run test` measures them
again and fails when this table differs:

| Window | Content column |
| --- | --- |
| 1440 px | about 50rem (800 px), beside the index |
| 1280 px | about 43rem (688 px), beside the index |
| 1024 px | about 43rem (688 px); the index is a menu under the site bar |
| 390 px | about 22rem (350 px) |
| 375 px | about 21rem (335 px) |

The column is never wider than about 50rem (800 px), the width the brand gives a listing: it stands midway between the
two rails, and in a wider window the room on each side of it grows. A page with an index reaches it in a window about
1390 px wide. A page with no index, `tableOfContents: false`, keeps the index's rail, so its column is as wide and
starts in the same place. The column is narrowest beside the index in a window of 72rem, about 35rem (560 px).
Design a component for a column of about 35rem that still reads at 20rem. Lay out data with more than three or four
columns, or with long identifiers, as a card per entry with its fields labelled, not as a wide table. Never give an
element a `min-width` wider than the column.

NCode.Buffers lays out its data this way, and its components at release v5.3.2 are examples to copy:

- [`EntryCard.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/EntryCard.astro) and
  [`EntryField.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/EntryField.astro):
  cards written in the page, one per entry, whose fields are a `<dl>` with each label beside its value, and above it
  in a window narrower than 40rem. They are on
  [Objections and alternatives](https://buffers.ncode.io/evidence/objections-and-alternatives/).
- The toolchain's `ApiMap` draws a table built from a data file as cards: its head is hidden from sight but read by a
  screen reader, and each cell is shown under its label, in a grid of as many columns as the card has room for. It is
  on the [API map](https://buffers.ncode.io/reference/api-map/).
- [`BufferBehaviorMatrix.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/BufferBehaviorMatrix.astro):
  a matrix of twelve columns drawn the same way, a card per row, with its yes-or-no facts side by side where they
  fit. It is on [Buffer behavior, sizes and pooling](https://buffers.ncode.io/reference/buffer-behavior/).

A component's elements fit the page's content column. An element that must scroll sideways by design, such as a long
strip of bytes, scrolls inside the column, with `overflow-x: auto`, and carries the attribute `data-scrolls`. The
layout check (section 8) then measures its box, which still fits the column, but not its content. A code block
scrolls the same way, unmarked. A Markdown table is not exempt: it must fit.

### The API map

A site without `apiReference` can list its public API by hand. `_components/data/api-map.json` lists the public types
and members a site's pages explain, and `<ApiMap group="id" />` draws one group of it as cards.
`schema/api-map.schema.json` describes the file; start it with
`"$schema": "https://raw.githubusercontent.com/NCodeGroup/docs/main/schema/api-map.schema.json"`. Its shape is
`{ "groups": [ { "id", "title" } ], "entries": [ ... ] }`, and an entry has these keys:

| Key | Required | Meaning |
| --- | --- | --- |
| `id` | Yes | The entry's name and the anchor of its row: lower-case words joined by hyphens, unique in the file |
| `group` | Yes | The id of the group the entry belongs to |
| `type` | Yes | The type's name, such as `Vault` |
| `member` | Yes | The member's name, such as `Rent`; `null` for the type's own entry |
| `signatures` | Yes | The declarations, one line of code each |
| `summary` | Yes | What it does, in a sentence that may hold `` `code` ``, `[links](/x/)` from the site's root and `[ADR-<number>](<record>)` links to the library's decision records, which show the record's title (`inline`, above) |
| `page` | Yes | The page that explains it, by its path from the site's root with its trailing slash, such as `/guides/derive-a-key/`; its card links it under the page's title |
| `constraint` | No | The constraint on the type parameter `T`; `null` draws `Any` |
| `throws` | No | What it throws, in the same text as `summary`; `null` draws `Nothing` |
| `source` | No | The entry's source file, `{ "label", "href" }` with an `https://` address |
| `package` | No | The package that holds the type; the site's own check of its public API reads it |
| `api` | No | The public API names the entry covers; the site's own check of its public API reads them |

`$schema` and `$comment` are allowed at the top level of the file, and any other key fails. Each card has the columns
Member (`Type.Member`, or `Type` for a `null` member), Signature, What it does and Explained on, and, when the file's
entries carry their keys, `T`, Throws and Source. Every entry carries the same optional keys, so each card has the same
fields. Each row is anchored by its entry's `id`. The Explained on link shows the title of the page the entry's `page`
names ([ADR-1035](docs/decisions/1035-an-api-map-card-names-the-page-that-explains-its-entry-by-the-pages-title.md)).

A file whose `groups` and `entries` are both empty is a map with nothing in it yet, as `pnpm run site new --kind product` writes it: a page draws no `<ApiMap>` until the file has a group.

Before Astro starts, `src/api-map.mjs` stops the build, naming each entry by its id and place, such as
`entry "vault-rent" (entries[1])`, on a file that is not JSON or does not match the schema, a group id or entry id that
comes twice, an entry whose `group` the file does not have, an entry whose `page` the site does not have (`/` is the
landing page), a link from the site's root in an entry's `summary` or `throws` to a page the site does not have (named
by entry and field, such as `entry "vault" (entries[0]).summary`; a fragment is not checked and an external link is
left alone), and an optional key that some entries carry and others lack. The build also stops on an `<ApiMap>` whose
group the file lacks, on one drawn by a site with no file, and on one with an entry whose page Astro builds at another
path, such as a page whose file name holds a `.`, naming the entry. A site's own check that the map covers its public
API stays in the site.

### Inline components

An inline component belongs inside a sentence, such as an evidence mark at the end of the sentence it supports. MDX
decides from the page's lines whether it stays in its paragraph, and it does not always:

- A line that holds only JSX tags, starting at column 0, becomes a block of its own, so a mark on the line under its
  sentence renders alone.
- A component written right after a block component, such as a card, renders below it, alone.
- In a list item that also holds a code block, a component on a line of its own renders under the code block.
- Wrapping a line between two inline components pushes the second one out of the paragraph.

So write an inline component on the text line it belongs to, never on a line of its own. Never write it right after a
block component. Never wrap a line between two of them, and keep such a line long. A row that stands alone on purpose,
such as marks under a code sample, is a paragraph of its own: `<p>Evidence <Proof … /> <Proof … /></p>`.

A library opts its inline component into the layout check with `data-inline` on its root element. The check fails one
when the nearest node before it, past white space and other `data-inline` elements, is an element that is not
inline-level, or when there is none and it comes first in an `li`, `div` or `section`. The fixture's
`_components/Proof.astro` is an example.

### Calm reading

[NCodeGroup/Buffers#114](https://github.com/NCodeGroup/Buffers/pull/114) and
[NCodeGroup/Buffers#118](https://github.com/NCodeGroup/Buffers/pull/118) read 31 pages and found what makes a page
loud. The toolchain draws every page in the brand's calm style by itself: text at 16 px on a 42rem measure, headings
at normal width, a navigation of words on a hairline, the navigation and the index as rails at the window's edges with
the text between them on one surface, flat keys, quiet listings whose head names the file or the language, and sentence
case everywhere but the index's name. What stays with an author is what a page says and how it is organised, and a page
reads calmly when it keeps to these:

- No page-kind plate: no label such as "GUIDE · reach a goal" above a title. The sidebar group says what kind of page
  it is.
- No "You'll use …" line under a guide's title.
- A short sidebar: every label fits on one line, while page titles may stay long, and a long run of guides may sit in a
  nested group with `"collapsed": true`. A library's top-level groups stay open, as section 2's `sidebar` says. The
  layout check (section 8) fails a label that takes more than one line, or that fits on one line with less than 8 px to
  spare. A label of the API reference's tree, which the toolchain writes, ends in an ellipsis when it is too long for
  the rail (section 5).
- Pitfalls as a list, not packed bullets: `<Pitfalls>` around a Markdown list, each entry a bold title, then one line
  each for *You write*, *What happens:* and *Write instead:*, with italic labels. A pitfall that has a heading of its
  own uses the same labels, each starting its own paragraph.
- Italic run-in labels, not bold ones, which made reference pages the loudest.
- Evidence marks inline: each at the end of the sentence it supports, showing only its glyph. A row that has to stand
  alone, such as under a code sample, starts with a muted "Evidence" caption.

A short example block of the pitfalls list:

```mdx
<Pitfalls>

- **Deriving into an array.**
  - *You write* `Rfc2898DeriveBytes.Pbkdf2(password, salt, 600_000, HashAlgorithmName.SHA256, 32)`, which returns a
    `byte[]`.
  - *What happens:* the key sits in an array the garbage collector may copy, and nothing zeroes it.
  - *Write instead:* derive into the span a vault rents.

</Pitfalls>
```

Buffers' release v5.3.2 has both components:
[`Pitfalls.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/Pitfalls.astro) and
[`Proof.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/Proof.astro).

## 8. What fails the build

Each of these stops the build, in a pull request as on the default branch, with a message that names the file and
the key or the link:

1. `site.config.json` missing, not JSON, or not matching the schema; a `samples` glob that matches a file that a
   pattern or a symbolic link puts outside the repository, or a symbolic link that leads nowhere or around in a loop
   (section 4).
2. A sample region that is never closed, a key defined twice, a malformed marker line, a key that is not a key, an
   empty region: named by sample file and line.
3. A page that uses `snippet=Key` for a key no sample file defines (the message lists the keys that exist), that puts
   code of its own in a `snippet=` block, whose block has no language, or whose block's language is not the sample's.
   A page with a `file=` block that has no language or a language the code blocks do not highlight, that holds code of
   its own, that also has `snippet=`, or that has `from=` or `to=` without `file=`; a block with `lines=`, a name
   given twice, a quote never closed, or an empty `from` or `to`; a path that is empty, absolute, holds a backslash or
   an empty, `.` or `..` segment, or is inside `.git`; a file that does not exist, is a folder, leads out of the
   library through a symbolic link or cannot be read, is over 1 MiB, is not UTF-8 text, or is empty; a `from` or `to`
   that is on no line, a `from` that is on several, and a selection of blank lines only (section 4).
4. A link to a page or heading that does not exist, a relative link, a link without its trailing slash, a link
   written with the base path, a site-absolute link the build could not put the base path on, and an `ADR-<number>`
   link, in a page or in a component's text that `inline` marks up, to a decision record the library does not have,
   whose first line is not its heading, or whose number is not the link's (sections 5 and 7).
5. Frontmatter with a missing `title` or a wrong value; a `sidebar` slug that names no page.
6. An import or an image that does not resolve, or MDX that does not parse.
7. A page without a heading a `requiredHeadings` rule requires, or with them out of order; a rule whose glob matches
   no page, whose exception is not a page it covers, or that lists a heading twice (section 2).
8. A library's component (an `.astro` or `.css` file under `_components/`) that reads a `--nc-` token the brand does
   not define, or a step of a colour ramp or of the type scale (section 7).
9. On a product site, a section with no page: a group whose items, at any depth, name no page by its slug, no
   site-absolute `link` and no folder that holds a page (section 2). A top-level sidebar entry that is not a group
   fails item 1 on every site.
10. A landing page that breaks a rule of its own: a `hero.image`, no index, no `hero.title` or a `hero.tagline` of more
    than one paragraph, more than two `hero.actions`, a section outside its list or out of its order, no
    `## Start here`, or a badge image outside `<Badges />` (section 3).
11. A `sidebar` that breaks the navigation's shape (section 2).
12. A file under `_components/` named like a part the toolchain ships (section 7).
13. An API map file that is not JSON, does not match its schema, names a group or page that does not exist, links from
    `summary` or `throws` to a page that does not exist, gives an id twice or carries an optional key on some entries
    only, named by entry; an `<ApiMap>` whose group the file lacks, with no file, or with an entry whose page Astro
    builds at another path (section 7).
14. A reference model that cannot be read, has another version than this toolchain draws or does not match its schema; a
    page of the site under `/reference/api/`; two entries of the model that get one address; and a link to nothing, or
    code in a language the code blocks do not highlight, in the library's documentation comments (section 5).
15. An `apiReference` on a site that has an API map, or whose library has no `global.json` that names an SDK's version;
    and a .NET SDK that is not on the machine, named with its version and the `global.json` that asks for it
    (section 2).
16. What stops the extractor: a project that is not there, does not restore or does not compile, or has no PublicAPI
    files; and documentation that is missing, not well-formed, or names nothing. The message lists each by its file and
    line (section 5).
17. A `mermaid` code block that Mermaid cannot read, named by the page's file and the line Mermaid stopped at
    (section 6).

After the build, the workflow loads every page in Google Chrome at 1440, 1280, 1024, 390 and 375 px. It fails on an
element of a page's content that extends past its content column, on a scroll container in it that hides part of its
content sideways (a code block and an element marked `data-scrolls` excepted), and on a page that scrolls sideways,
such as one whose long URL runs out of its box and past a phone's window: the message names the text that reaches
farthest, and a component lets such a word break with `overflow-wrap: anywhere`
([ADR-1053](docs/decisions/1053-the-layout-check-loads-a-second-phone-and-fails-a-page-that-scrolls-sideways.md)). A
Markdown table too wide for the column fails, though it scrolls inside it: the message names it by the head cells that
have text, `Markdown table "<first column> | <second> | <third> | …"`, and says to lay it out as a card per entry or
give it fewer columns. The message gives each page as its source file, the width and the element, with the heading it is
under. The check also fails, at 1440 px, an element marked `data-inline` that stands apart from the text it belongs to
(section 7). At 1440, 1280 and 1024 px, where the navigation is a rail, it fails each sidebar label that takes more than
one line, or that fits on one line with less than 8 px to spare, in a collapsed group too, and names it once at each
width, as `sidebar label "<text>"`, by the file that sets it: `site.config.json` for a group's heading, a section's
name, a link and an entry with its own `label`, where the message says to give it a shorter `label`, and the page's own
file for a page that an entry names by its slug alone or that an autogenerated group lists, where it says to give the
page a shorter `sidebar.label` in its frontmatter (sections 2 and 3,
[ADR-1034](docs/decisions/1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md),
[ADR-1057](docs/decisions/1057-the-layout-check-names-the-file-that-sets-a-navigation-label-and-fails-one-with-less-than-8-px-to-spare.md)). A
label of the API reference's tree, which the toolchain draws, fails when it takes more than one line, or when it is
cut and its row, when it has the focus, does not show all of it, named as `reference label "<text>"` (section 5,
[ADR-1056](docs/decisions/1056-the-api-reference-is-browsed-by-a-tree-of-its-namespaces-and-types.md)). The pages of
the API reference are checked with the library's own, each named by its address, such as
`/reference/api/ncode-buffers/vault-1/`; a declaration, a table and a list of names there start 20 px before the text,
which is their room ([ADR-1049](docs/decisions/1049-the-toolchain-gives-the-brands-reference-parts-their-place-and-the-layout-check-gives-them-one-bleed-before-the-text.md)). The check
answers each request a page makes to another origin itself, with a blank image 80 by 20 px, the size of a badge: a page
loads without waiting on another host, and an image from another origin is measured at that size
([ADR-1029](docs/decisions/1029-a-browser-check-answers-each-request-to-another-origin-with-a-blank-badge.md)).

The workflow runs this check in Google Chrome on Ubuntu. Another browser or machine can set the same text a few px wider
or narrower, so an element that just fits in a local run can overflow in the workflow. The check keeps 8 px of room past
each sidebar label for this, so a label that passes a local run passes in the workflow too, unless the two browsers set
it more than 8 px apart, and `pnpm run site check <library folder> --browser google-chrome` on Ubuntu measures as the
workflow does.

A message from Astro or one of its plugins names the file it read, which is the copy of the content folder in the run's
folder under `.runs/` in the toolchain: a path that ends in `src/content/docs/guides/x.mdx` there is
`docs/site/guides/x.mdx` in the library. The link validator names a page by its path under the content folder, and
shows a link with the base path already added.

## 9. Building

```shell
node scripts/site.mjs build <library folder> [--content docs/site] [--site-url <url>] [--out <folder>] [--reference <file>]
node scripts/site.mjs dev <library folder> [--content docs/site] [--port 4321] [--reference <file>]
node scripts/site.mjs preview <library folder> [--content docs/site] [--port 4321] [--reference <file>]
node scripts/site.mjs check <library folder> [--content docs/site] [--site-url <url>] [--out <folder>] [--browser <path>]
node scripts/site.mjs new <library folder> [--kind library|product] [--package <id>] [--repository <url>] [--site-url <url>]
```

For a site with `apiReference` (section 2), `build`, `dev` and `preview` first build this checkout's extractor and have
it read the library's projects, which takes about 15 seconds for a small library. They need the .NET SDK the library's
`global.json` names, and the one this toolchain's names when the two files ask for different ones, and stop before
they copy a page, naming what is missing
([ADR-1051](docs/decisions/1051-a-sites-build-runs-the-extractor-itself-and-the-workflows-install-the-sdks-it-needs.md)).
`--reference` names a reference model to draw instead, a JSON file the extractor of the same checkout wrote
(`schema/api-reference.schema.json`): the build then runs no .NET, and a site without `apiReference` gets a reference
from it too.

`check` loads the site `build` wrote and checks it as the workflow does: give it the same `--content`, `--site-url`
and `--out`. Its browser is `--browser` or `DOCS_BROWSER`, else `CHROME_BIN`, else the Chromium `pnpm run browser`
installs; a Chromium-based browser such as Google Chrome or Microsoft Edge.

`new` writes a new site into a library's folder and asks nothing. It is the one command that writes to the library:
`docs/site/` from `starter/shared/` and `starter/<kind>/` in this toolchain (`site.config.json`, the landing page, the
quick start, the guide `guides/first-guide.mdx` with its `## Pitfalls`, and for a product the API map page and an empty
`_components/data/api-map.json`), the launcher `build/site.mjs`, a copy of `fixture/build/site.mjs`, and the caller
workflow `.github/workflows/docs.yml`, which is `fixture/.github/workflows/docs.yml` pinned to the commit of the nearest
version tag reachable from the toolchain checkout's `HEAD`, which `git describe` finds, with the version in its comment.
A checkout with no such tag keeps the fixture's placeholder pin, and the command says so. `--kind` picks the master
page, `library` by default. The names come from the folder's name, such as `Buffers`: the product `Buffers`, the package
`NCode.Buffers`, the repository `https://github.com/NCodeGroup/Buffers` and the site `https://buffers.ncode.io`;
`--package`, `--repository` and `--site-url` give other values. A library's `site.config.json` names its package and
turns the API reference on for the project `src/<package>/<package>.csproj`, and a product's names a package only with
`--package` and has no reference. A folder name that does not start with a letter or digit, or that holds a character
other than letters, digits, `.`, `_` and `-`, stops the command, naming the folder; a value `site.config.json` cannot
hold stops it, naming the key. It writes nothing when the folder has `docs/site/`, `build/site.mjs` or
`.github/workflows/docs.yml`, and names each one it found. A product's site builds and passes `check` as written, and a
library's once its project is there, documented and with its PublicAPI files, and a `global.json` names its .NET SDK
([ADR-1027](docs/decisions/1027-a-new-site-starts-from-the-starter-that-site-new-writes.md),
[ADR-1044](docs/decisions/1044-a-site-shows-its-api-reference-or-its-api-map-never-both-and-site-new-writes-the-reference-into-a-librarys-site.md)).

`node build/site.mjs <command> [options]` runs the same commands from a library's checkout, its main checkout or any
worktree of it, with the launcher the library copies from `fixture/build/site.mjs`; the library is the checkout the
launcher is in, and the toolchain is `--toolchain <folder>`, else `DOCS_TOOLCHAIN`, else the folder `docs` beside the
library's main checkout; every other option goes to `scripts/site.mjs` as it is.

`DOCS_LIBRARY`, `DOCS_CONTENT`, `SITE_URL`, `DOCS_OUT`, `DOCS_REFERENCE` and `DOCS_BROWSER` are the same values as
environment variables; an argument wins. Each `build`, `dev` and `preview` runs Astro in a folder of its own under
`.runs/` in the toolchain, ignored by git, with the content folder copied to `src/content/docs/` there. The folder is
removed when the command ends, and the next command removes one whose process is gone. So one checkout of the toolchain
builds and serves several libraries, or several worktrees of one, at once, such as a dev server beside two builds. Two
commands that write one output folder cannot run at once: the second stops with a message that names the first and says
to name another folder with `--out`. A command writes nothing to the library but, for a site with `apiReference`, the
`bin/` and `obj/` folders that .NET keeps beside each project it loads.

The built site goes to `dist/` in this toolchain unless `--out` names another folder, which may be anywhere, on any
filesystem, such as `../docs-site` beside a toolchain at `../docs`. A build writes the site in its run's folder and
copies it there once it is built, in place of everything the folder holds but `.git`, so a build that fails leaves the
folder as it was
([ADR-1054](docs/decisions/1054-a-build-writes-the-site-in-its-runs-folder-and-copies-it-to-the-output-folder.md)).

The dev server (`pnpm run dev`) follows edits to pages, sample files, the files pages include and the reference model;
a file a page starts including, a page a `requiredHeadings` rule starts covering, and the library's code and its XML
documentation, are followed from the server's next start.
