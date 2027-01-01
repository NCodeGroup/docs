# NCode Docs

[![CI](https://github.com/NCodeGroup/docs/actions/workflows/ci.yml/badge.svg)](https://github.com/NCodeGroup/docs/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/NCodeGroup/docs/badge)](https://scorecard.dev/viewer/?uri=github.com/NCodeGroup/docs)

[//]: # "Badges: once the project is registered at bestpractices.dev, record its number as docs/best-practices-criteria.md says, then add the OpenSSF Best Practices badge that page shows."

The shared documentation toolchain for NCode libraries: an [Astro Starlight](https://starlight.astro.build) project,
the NCode theme, the plugins that include compiled samples and keep links working under a base path, and the reusable
GitHub Actions workflow that builds a library's site and publishes it to that library's GitHub Pages.

This repository is public for transparency and doesn't take outside contributions, as [CONTRIBUTING.md](CONTRIBUTING.md) says.

A library repository holds its pages and nothing of the toolchain:

| In the library | In this repository |
| --- | --- |
| Pages (`.mdx`), `site.config.json` | The Starlight project, `package.json`, the lockfile |
| Its own components and images | The theme, the fonts, the shared components |
| Its sample tests | The sample and link plugins |
| Its projects, and their documentation comments | The extractor and the pages of the API reference |
| A short workflow that calls it | The reusable workflow that does the work |

A library carries no npm manifest and no lockfile: the npm dependency graph lives here, once, and a library refers to
it by one pinned commit.
[ADR-1001](docs/decisions/1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md)
has the reasons.

## Adopting it in a library

1. **Write the starter.** With the library cloned beside this repository, run from this repository's folder:

   ```shell
   pnpm run site new ../Buffers
   ```

   It writes `docs/site/` (the configuration, a landing page, the quick start and a guide), the launcher
   `build/site.mjs` ([Local preview](#local-preview)) and the caller workflow `.github/workflows/docs.yml` pinned to
   this checkout's release ([The caller workflow](#the-caller-workflow)). The configuration turns the API reference on
   for the project `src/<package>/<package>.csproj`, so the site builds and passes the layout check once that project is
   there, documents its public API and lists it in its PublicAPI files, and the library's `global.json` names its .NET
   SDK ([The API reference](#the-api-reference)). `--kind product` writes a product's site, with an API map to fill by
   hand, which builds as written. The names come from the folder's name: `NCode.Buffers`,
   `https://github.com/NCodeGroup/Buffers` and `https://buffers.ncode.io`; `--package <id>`, `--repository <url>` and
   `--site-url <url>` give others. It writes nothing into a library that has any of those files.
   [CONTRACT.md](CONTRACT.md) section 9 has the details, and [`fixture/`](fixture/) is a complete small example.
2. **Write the pages** in place of each placeholder sentence ([Writing a page](#writing-a-page),
   [CONTRACT.md](CONTRACT.md)).
3. **Mark the samples** in the library's tests with `// begin-snippet: Key` and `// end-snippet`
   ([Samples](#samples)).
4. **Set up GitHub Pages and the site's address at `<name>.ncode.io` once** ([One-time setup](#one-time-setup)).
5. **Tell Dependabot about the pin**: the `github-actions` entry of the library's `.github/dependabot.yml` already
   covers workflow files, so the pinned commit moves with each release of this repository.
6. Add `*.mdx` to whatever the library's own gate checks for line endings and encoding. Nothing is built inside the
   library but the `bin/` and `obj/` folders of the projects its API reference is read from, which a .NET library's
   `.gitignore` lists already, so it needs no new line.
7. **List the site in [`consumers.json`](consumers.json)** with a pull request here, once its default branch builds
   with this repository's newest release: `{ "repository": "NCodeGroup/<name>" }`, with `"content"` when its content
   folder is not `docs/site` ([`schema/consumers.schema.json`](schema/consumers.schema.json)). CI then builds the
   site's default branch with each pull request's toolchain and runs the layout check on it, so a change here that
   breaks the site fails before it is released
   ([ADR-1028](docs/decisions/1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md)).

### Content layout

```text
docs/site/
  site.config.json             the site's settings
  index.mdx                    the landing page
  start/quick-start.mdx        /start/quick-start/
  guides/derive-a-key.mdx      /guides/derive-a-key/
  _components/Diagram.astro    the library's own components
  _assets/lifecycle.png        the library's own images
src/**/*.csproj                the projects the API reference is read from
tests/**/*.cs                  the files that hold sample regions
global.json                    the .NET SDK that loads those projects
.github/workflows/docs.yml     the caller workflow
```

### Configuration

`docs/site/site.config.json`, checked against [`schema/site.config.schema.json`](schema/site.config.schema.json)
before anything is built:

```json
{
  "$schema": "https://raw.githubusercontent.com/NCodeGroup/docs/main/schema/site.config.schema.json",
  "title": "NCode.Buffers",
  "description": "One sentence about the library.",
  "product": "Buffers",
  "version": "v5",
  "repository": { "url": "https://github.com/NCodeGroup/Buffers", "branch": "main" },
  "site": { "url": "https://buffers.ncode.io" },
  "apiReference": { "projects": ["src/NCode.Buffers/NCode.Buffers.csproj"] },
  "sidebar": [
    { "label": "Start", "items": [{ "slug": "index", "label": "Overview" }, "start/quick-start"] },
    { "label": "Guides", "items": [{ "autogenerate": { "directory": "guides" } }] },
    { "label": "Reference", "items": [] }
  ]
}
```

| Key | Required | Meaning |
| --- | --- | --- |
| `title` | Yes | The site's name: browser titles, search, link previews |
| `description` | Yes | One sentence about the library |
| `repository.url` | Yes | The repository, for the header's link and edit links |
| `repository.branch` | No | The default branch. Default `main` |
| `site.url` | Yes | The site's URL with its base path, used when the workflow passes none |
| `sidebar` | Yes | The navigation: groups in order |
| `product` | No | The name beside the mark. Default: `title` |
| `mark` | No | `ncode` (default) or `ncode-identity` |
| `kind` | No | `library` (default) or `product`: a product's site bar names its sections, the top-level groups of `sidebar`, and its navigation shows the section being read |
| `package` | No | The NuGet package: the landing page's install command and badges |
| `apiReference` | No | The projects the site's API reference is read from. Default: no reference |
| `version` | No | The label on the header's readout |
| `social` | No | The header's links. Default: GitHub |
| `samples` | No | Globs of the sample files, under the repository root. Default `["tests/**/*.cs"]` |
| `editLinks` | No | Default `true` |
| `lastUpdated` | No | Default `true` |
| `requiredHeadings` | No | Headings the pages a glob names must have, in order. Default: none |

`requiredHeadings` keeps a skeleton on every page a glob names; the build stops on a page without a listed heading or
with the headings out of order:

```json
"requiredHeadings": [{ "pages": ["guides/*"], "headings": ["## Checklist"] }]
```

The build stops on a `sidebar` that does not start with `Start` (the Overview page, then the quick start), has no
`Guides`, does not end with `Reference`, collapses a top-level group of a library, or has a group with no entry, but
for the last group of a site with `apiReference` ([CONTRACT.md](CONTRACT.md) section 2).

[CONTRACT.md](CONTRACT.md) has the full form of each key, `sidebar` items included.

### The API reference

`apiReference` in `site.config.json` names the library's projects, one for each package:

```json
"apiReference": { "projects": ["src/NCode.Buffers/NCode.Buffers.csproj"] }
```

Each build of the site then reads their public API and its XML documentation from the library's code, and adds an index
of the packages at `/reference/api/`, a page for each namespace and a page for each type, and an entry `API reference`
at the end of the navigation. On those pages the rail is the reference's own, a filter and a tree of its namespaces and
types, and each page opens with a breadcrumb ([CONTRACT.md](CONTRACT.md) section 5). A library needs:

- a `global.json` that names the .NET SDK its projects are built with, in its folder or a folder above it. The workflow
  installs that SDK, and a developer's machine has it already;
- a `<summary>` on every public type and member, written or taken with `<inheritdoc>`;
- `PublicAPI.Shipped.txt` and `PublicAPI.Unshipped.txt` beside each project, as the public API analyzer writes them;
- no API map: a site that turns the reference on deletes `_components/data/api-map.json` and the page that draws it, in
  the same change ([ADR-1044](docs/decisions/1044-a-site-shows-its-api-reference-or-its-api-map-never-both-and-site-new-writes-the-reference-into-a-librarys-site.md)).

A build that lacks one of these stops and names the file. [CONTRACT.md](CONTRACT.md) sections 2 and 5 have the rest.

### The caller workflow

`.github/workflows/docs.yml` in the library. It is
[`fixture/.github/workflows/docs.yml`](fixture/.github/workflows/docs.yml) with the pin replaced by a release's
commit:

```yaml
name: Documentation site

on:
  push:
    branches: [main]
  pull_request:
    types: [opened, synchronize, reopened]
  workflow_dispatch:

permissions: {}

concurrency:
  group: docs-${{ github.ref }}
  cancel-in-progress: ${{ github.ref != format('refs/heads/{0}', github.event.repository.default_branch) }}

jobs:
  site:
    permissions:
      contents: read # checks out this repository
      pages: write # reads the site's URL, and creates the deployment
      id-token: write # proves to GitHub Pages where the deployment comes from
    uses: NCodeGroup/docs/.github/workflows/site.yml@<full commit SHA> # <version>
    with:
      content-path: docs/site
      deploy: ${{ github.ref == format('refs/heads/{0}', github.event.repository.default_branch) }}
```

Every pull request builds the site, so a page that does not build fails its check. The build job then loads every page
in the runner's Google Chrome at 1440, 1280, 1024, 390 and 375 px, and fails when an element leaves its page's content
column or hides part of its content sideways, or a page scrolls sideways ([CONTRACT.md](CONTRACT.md), sections 7 and 8).
For a site with `apiReference`, the job first installs the .NET SDK the library's `global.json` names, and this
repository's own when that is another one
([ADR-1051](docs/decisions/1051-a-sites-build-runs-the-extractor-itself-and-the-workflows-install-the-sdks-it-needs.md)).
A site that passes is kept for a week as the `github-pages` artifact, which the deploy job publishes; a site that fails
is kept for a week as `site-failing-layout-check-<attempt>`, so it can still be browsed, and re-running the failed job
leaves one `github-pages` artifact
([ADR-1030](docs/decisions/1030-the-site-workflow-uploads-the-site-for-github-pages-only-once-its-layout-check-passes.md)).
Only a run on the default branch deploys. The three permissions are the most the called jobs use: the build job reads,
and the deploy job, which runs none of the library's code, writes.

| Input | Default | Meaning |
| --- | --- | --- |
| `content-path` | `docs/site` | The content folder, relative to the library's folder |
| `library-path` | `.` | The library's folder, relative to the repository root |
| `deploy` | `false` | Whether to publish; only the default branch ever does |
| `toolchain-ref` | the pinned commit | The commit of this repository to build with |

The workflow also has one output, `page-url`: the URL of the published site, empty when the run did not deploy.

The workflow builds with this repository at the same commit the `uses:` line pins, which it reads from
`job.workflow_repository` and `job.workflow_sha`. `toolchain-ref` is for a host where those are missing: a run that
knows no commit stops at its first step and says so. Deployments run one at a time, in the workflow's own concurrency
group, whatever the caller's `concurrency` says.

### One-time setup

Every NCodeGroup site is served under `ncode.io`, one subdomain per site, at `https://<name>.ncode.io/`, where
`<name>` is the library's name in lower case: `https://buffers.ncode.io/` for NCodeGroup/Buffers
([its ADR-1026](https://github.com/NCodeGroup/Buffers/blob/main/docs/decisions/1026-the-documentation-site-is-served-at-buffers-ncode-io.md))
and `https://brand.ncode.io/` for NCodeGroup/brand
([its ADR-1015](https://github.com/NCodeGroup/brand/blob/main/docs/decisions/1015-the-guide-and-the-specimens-are-served-at-brand-ncode-io.md)).

Already in place for every site:

- `ncode.io` is registered at Porkbun, and its DNS is hosted on Cloudflare. Every record is **DNS only** (the grey
  cloud), never proxied, so GitHub Pages can issue each site's certificate, and a CAA record allows `letsencrypt.org`,
  the certificate authority GitHub Pages uses. The zone is signed with DNSSEC, which covers every record a library
  adds.
- The NCodeGroup organization has verified `ncode.io` under its **Settings > Pages > Verified domains**, which covers
  every subdomain, so no other GitHub account can serve a site under it. A new site needs no change to the
  organization's settings.
- A deploying run of the workflow reads the site's URL from the repository's Pages settings through
  `actions/configure-pages`, so the custom domain decides the base path the site is built for. `site.url` in
  `site.config.json` is the URL a pull request's build and the package's project website use.

[docs/ncode-io.md](docs/ncode-io.md) records how the domain is set up, each fact with its source and the date it was
read: its registration, its zone's records and DNSSEC keys, the organization's verified domain, each site's custom
domain, who can change each part, the order for turning DNSSEC off or changing its key, and how to check it.

For a library whose site is to be served at `https://<name>.ncode.io/`, in this order; each step says who can do it:
a repository administrator, someone who can edit the `ncode.io` zone in Cloudflare, or anyone who can open a pull
request to the library.

1. **Settings > Pages > Build and deployment > Source: GitHub Actions.** The repository's settings, by an
   administrator, before the workflow's first run on the default branch.
2. **Settings > Environments > github-pages > Deployment branches and tags: Selected branches and tags**, with one
   rule, the default branch. Leave required reviewers and the wait timer off. The repository's settings, by an
   administrator, before the workflow's first run on the default branch.
3. **Cloudflare, the `ncode.io` zone:** add a CNAME record `<name>` → `ncodegroup.github.io`, with its proxy status
   **DNS only**. The Cloudflare zone, by someone who can edit it.
4. **The library's `site.config.json`:** set `site.url` to `https://<name>.ncode.io`, with no trailing slash. Record
   the address in the library's own decision record and changelog, as its conventions say. A pull request to the
   library.
5. **Settings > Pages > Custom domain:** `<name>.ncode.io`. Once GitHub has issued the certificate, check **Enforce
   HTTPS**. The repository's settings, by an administrator.
6. **Redeploy:** once the custom domain is set, run the library's site workflow on the default branch, with **Run
   workflow** on its page under **Actions**, which its `workflow_dispatch` trigger offers. A deploy that ran before
   step 5 built the site for the `/<Repo>/` base path, so its stylesheets and scripts return 404 at
   `https://<name>.ncode.io/`. Anyone with write access to the repository.
7. **About > Website**, on the repository's page: `https://<name>.ncode.io/`. GitHub shows it beside the repository.
   The repository's settings, by an administrator.
8. **The package's project URL**: for a .NET library, `PackageProjectUrl` in the packed project, set to
   `https://<name>.ncode.io/`. A package gallery shows it as the project's website, such as nuget.org's "Project
   website", and it reaches the gallery with the next published version. A project that leaves it empty gets the
   repository's URL from its template. The repository link stays where the package's Source Link metadata puts it. A
   pull request to the library.
9. **Check:** `http://<name>.ncode.io/` redirects to HTTPS, `https://ncodegroup.github.io/<Repo>/` redirects to
   `https://<name>.ncode.io/`, a page's stylesheet loads, and the page's canonical link, `<link rel="canonical">`,
   names `https://<name>.ncode.io/`. Anyone.

A pull request build needs none of it: it builds the site for `site.url`.

## Writing a page

A page is an `.mdx` file with a `title`. The rest is in [CONTRACT.md](CONTRACT.md); the five rules that matter most:

### Samples

A page never holds a copy of code that must compile. It names a region of a compiled test, and the build fills the
block:

````mdx
```cs snippet=QuickStart title="Signatures.cs" {4}
```
````

```cs
// begin-snippet: QuickStart
using var keyOwner = BufferFactory.Rent(32, isSensitive: true, out Span<byte> key);
// end-snippet
```

A key no sample file defines, a key defined twice, a region never closed and a malformed marker each fail the build,
naming the page or the sample file, and the key. The language comes first in the fence, and the key has no quotes:
`cs snippet=Key`.

### Repository files

A page never holds a hand copy of a build file either. An empty block with `file=<path>`, a path from the repository
root, shows the file whole, or from the line that holds `from` to the first line from there that holds `to`:

````mdx
```xml file=Directory.Build.props from="<ItemGroup Condition=" to="</ItemGroup>"
```
````

The build fills the block, titles it with the path, and puts a caption under it that links those lines on GitHub at
the commit the site was built from. A file that does not exist, text that is on no line or on several, and a
language the code blocks do not highlight each fail the build. [CONTRACT.md](CONTRACT.md) section 4 has the rest.

### Links

Write internal links from the site's root, with a trailing slash, and never with the base path:
`[derive a key](/guides/derive-a-key/)`. The build adds the base path, so the page works under `/Buffers/` and at the
root of a custom domain. A broken link, a relative link, a link written with the base path, and a link the build
could not put the base path on each fail the build, in a page, in its frontmatter and in the sidebar.

### The landing page

The toolchain draws the head of the landing page. An `index.mdx` writes its headline, one line and at most two keys in
`hero`, and its sections under the headings [CONTRACT.md](CONTRACT.md) section 3 lists, in order, from
`## Start here`. `<Badges />` under `## In the package` draws the badges from `package`, and `<Situations>` lays out
"Find your situation". A hero picture, a page without its index, another section and a badge drawn by hand each fail
the build.

### Components

```mdx
import { Steps, Tabs, TabItem, Status, Pitfalls } from '@ncodegroup/docs/components';
import Diagram from '@site/components/Diagram.astro';
import lifecycle from '@site/assets/lifecycle.png';
```

`@ncodegroup/docs/components` is Starlight's components and this toolchain's own, `Status`, `Readout`, `Braces`,
`Pitfalls`, `Badges`, `Situations` and `ApiMap` among them, and the text helpers `inline` and `sitePath`; `@site/…` is
the library's `_components/` and `_assets/`. A page imports from nowhere else. A site's `_components/` cannot hold a file
named like a component the toolchain ships or starting with `Landing` or `Hero`; the build fails on one.

A library's component is designed for a content column of about 35rem: [CONTRACT.md](CONTRACT.md) section 7 gives the
column's width at each window width, and how a component lays out data with many columns. The layout check fails an
element that leaves the column, a Markdown table too wide for it, and a sidebar label that takes more than one line or
fits on one line with less than 8 px to spare. Write an inline component on the text line it belongs to; marked
`data-inline`, the layout check fails one that stands apart ([CONTRACT.md](CONTRACT.md) section 7). The same section
gives the guidance for pages that read calmly.

NCode.Buffers' components at release v5.3.2 lay out data with many columns as a card per entry:
[`EntryCard.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/EntryCard.astro) with
[`EntryField.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/EntryField.astro) for
cards written in a page, and
[`BufferBehaviorMatrix.astro`](https://github.com/NCodeGroup/Buffers/blob/v5.3.2/docs/site/_components/BufferBehaviorMatrix.astro)
for a table whose rows are drawn as cards. The toolchain's `ApiMap` draws a site's `_components/data/api-map.json`, which
[`schema/api-map.schema.json`](schema/api-map.schema.json) describes. [CONTRACT.md](CONTRACT.md) section 7 says what
each one does and links the page it is on.

## Local preview

With both repositories cloned side by side, from this repository's folder, with Node.js and pnpm
([Development](#development)) and, for a site with an API reference, the .NET SDK the library's `global.json` names:

```shell
pnpm install --frozen-lockfile
pnpm run dev ../Buffers
```

That serves the library's site at `http://localhost:4321/<base path>/` and follows edits to its pages, its sample
files and the files its pages include. `pnpm run preview ../Buffers` builds the site as CI does and serves the
result, with the search working. Both take `--content <path>` for a content folder other than `docs/site`, and
`--port <number>`. Nothing is written to the library but, for a site with an API reference, the `bin/` and `obj/`
folders that .NET keeps beside each project the reference is read from.

For a site with `apiReference`, `dev`, `preview` and `site build` first build the extractor in
[`extractor/`](extractor/) and have it read the library's projects, so the reference shows the library's code as it is
in that checkout. That takes about 15 seconds for a small library. Where the .NET SDK is missing, the command stops and
names the version and the `global.json` that asks for it: install it from <https://dotnet.microsoft.com/download>. This
repository's `global.json` names the SDK that builds the extractor, and when it is another one than the library's, both
are needed. `dev` reads the code once, as it starts: run it again to see a changed documentation comment.

`--reference <file>`, which the same three commands take, names a reference model to draw instead, such as
[`test/expected/fixture-api.json`](test/expected/fixture-api.json) for the fixture, and runs no .NET
([ADR-1050](docs/decisions/1050-a-sites-build-takes-its-reference-model-as-a-file-and-draws-it-on-pages-of-the-toolchains-own.md),
[ADR-1051](docs/decisions/1051-a-sites-build-runs-the-extractor-itself-and-the-workflows-install-the-sdks-it-needs.md)).

`pnpm run site build ../Buffers --out <folder>` builds without serving. One checkout of the toolchain runs several
of these commands at once, for several libraries or several worktrees of one, as long as each build writes its own
`--out` folder, which may be on any filesystem. A build that fails leaves that folder as it was
([ADR-1054](docs/decisions/1054-a-build-writes-the-site-in-its-runs-folder-and-copies-it-to-the-output-folder.md)).
A build ends with the line `Wrote <number> pages to <folder>`, which names the folder as an absolute path: without
`--out` it is `dist/` in the toolchain, and a folder that an earlier build wrote with `--out` stays as it was.

`pnpm run site check ../Buffers --out <folder>` loads that built site in a browser and fails as the workflow does. It
uses the browser `pnpm run browser` installs, or a Chromium-based browser that `--browser <path>` or `DOCS_BROWSER`
names, such as Microsoft Edge. The workflow measures in Google Chrome on Ubuntu, and another browser can set a label's
text a few px wider or narrower, so the check fails a sidebar label with less than 8 px to spare: a label that passes it
locally passes in the workflow too, and `--browser google-chrome` on Ubuntu measures as the workflow does
([ADR-1057](docs/decisions/1057-the-layout-check-names-the-file-that-sets-a-navigation-label-and-fails-one-with-less-than-8-px-to-spare.md)).
When it passes, its last line names the folder it loaded and each page there that it leaves out, such as the not-found
page `404.html`, so its count and the build's add up.

From the library's own folder, in its main checkout or in a plan's worktree under `.claude/worktrees/`, run the
launcher `pnpm run site new` writes, a copy of [`fixture/build/site.mjs`](fixture/build/site.mjs):

```shell
node build/site.mjs dev
node build/site.mjs build --out ../site-out
node build/site.mjs check --out ../site-out
```

It builds the checkout it is in. It finds the toolchain in a folder named `docs` beside the library's main checkout,
because `git rev-parse --path-format=absolute --git-common-dir` names the main checkout's `.git` folder from the main
checkout and from every worktree; `--toolchain <folder>` or `DOCS_TOOLCHAIN` names another. Every other option goes to
`scripts/site.mjs` as it is, and a relative path in one starts from the current folder. It runs `node`, never a package
manager.

pnpm passes every argument after the script's name to the script, such as `--out`, so a command writes no `--`
separator, and each command runs as written in PowerShell and in a POSIX shell such as bash.

## Development

The quickest way to start is the dev container: open the repository in a GitHub Codespace, or in VS Code with the Dev
Containers extension, and [.devcontainer/devcontainer.json](.devcontainer/devcontainer.json) installs PowerShell 7 and
the project's tools and packages, so the commands below run as they are. [CONTRIBUTING.md](CONTRIBUTING.md) says what to
install without it.

Run from the repository root in PowerShell 7.6 or later:

| Task | Command |
|---|---|
| Install | `pnpm install --frozen-lockfile` |
| Build | `pnpm run build` |
| Install the test browser | `pnpm run browser` |
| Test | `pnpm run test` |
| Lint | `pnpm run lint` |
| Format | `pnpm run format` |
| Check the coverage | `./.template/Test-Coverage.ps1` |
| Check the file headers | `./.template/Test-FileHeaders.ps1` |
| Check the Markdown links | `node .template/check-markdown.mjs` |

`pnpm run build` builds [`fixture/`](fixture/), a stand-in library, into `dist/`, with the API reference the extractor
reads from its two packages. `pnpm run test` builds the fixture
under `/Fixture/` and at a domain's root, breaks a copy of it in each way a sample or a link can be wrong, checks the
vendored brand files against their lock, and loads the built site in a browser. It also builds
[`fixture-product/`](fixture-product/), a stand-in product site, checks it in a browser and breaks a copy of it in each
way a section can be wrong. It builds the API reference of the fixture and of a made-up library, checks both in a
browser, gives the build a model it refuses in each way, and has a site's build run the extractor and name an SDK it
does not find. It builds the extractor, the .NET tool in
[`extractor/`](extractor/) that writes a library's public API as the model
[`schema/api-reference.schema.json`](schema/api-reference.schema.json) describes, runs the tool's own tests, compares
the model of the fixture's packages with the expected one, and breaks a copy of them in each way the extractor refuses.

`pnpm run lint` checks the code with Biome, as CI does before it builds, and `pnpm run format` applies Biome's
formatting and safe fixes; `biome.json` holds the rules.

`pnpm run test` also writes the coverage of the toolchain's code to `lcov.info`, and of the extractor's to
`artifacts/test-results/`, and `./.template/Test-Coverage.ps1` fails below 90% of its statements or 80% of its branches.
CI runs it after the tests, and a release waits for it.

`./.template/Test-FileHeaders.ps1` checks that each JavaScript, TypeScript and Astro file and each stylesheet starts
with the copyright line and the `SPDX-License-Identifier: Apache-2.0` line, as CI does, and `-Fix` adds them;
[CONTRIBUTING.md](CONTRIBUTING.md) says where the lines go in an Astro component and a stylesheet.

The browser is the headless Chromium that the locked `playwright-core` drives. `pnpm run browser` downloads it, once
for each version of `playwright-core`; on Linux, `pnpm run browser --with-deps` also installs the system libraries
it needs. Where the browser is not installed the browser check is skipped and says so. `DOCS_REQUIRE_BROWSER=1` makes
that a failure, and CI sets it.

Node.js is the version `.node-version` names, and pnpm the version `package.json`'s `packageManager` field names:
install pnpm once with `npm install --global pnpm`, and it runs that version here. `pnpm run build` and the tests also
need the .NET SDK `global.json` names, or a later patch or feature band of the same major and minor version. In
PowerShell, `. ./scripts/Use-Toolchain.ps1` puts that Node.js and that SDK on `PATH`, the SDK from the user profile's
install when the `dotnet` already on `PATH` has none that `global.json` accepts; it installs nothing.

### What is in this repository

| Path | What |
| --- | --- |
| `.github/workflows/site.yml` | The reusable workflow |
| `.github/workflows/fixture-site.yml` | Builds the fixture's site with the reusable workflow, for each pull request |
| `astro.config.mjs`, `ec.config.mjs` | The Starlight project, and its code blocks |
| `scripts/site.mjs` | Builds, serves, previews or checks one library's site, and writes a new site's starter |
| `vendor/brand/vendoring/vendor-brand.mjs` | Brand's script that vendors a release of NCodeGroup/brand and checks the vendored files, vendored with them |
| `consumers.json`, `schema/consumers.schema.json`, `scripts/consumers.mjs` | The NCode sites CI builds with each pull request's toolchain, the list's schema, and the script that checks the list and prints CI's matrix |
| `scripts/brand-watch.mjs`, `.github/workflows/brand-watch.yml` | Checks NCodeGroup/brand every day and keeps one issue open while it has a release newer than the vendored one |
| `scripts/reference-sdks.mjs` | Prints the `global.json` files whose .NET SDKs a workflow installs for a site's API reference |
| `scripts/dotnet-pages.mjs` | Makes the copy of Microsoft's map of the .NET documentation in `vendor/dotnet/` |
| `scripts/Use-Toolchain.ps1` | The prelude that puts the pinned Node.js and .NET SDK on `PATH` in a PowerShell session |
| `src/snippets/` | Reads sample regions and fills `snippet=` blocks |
| `src/includes/` | Reads the repository files pages name and fills `file=` blocks |
| `src/headings/` | Checks the headings `requiredHeadings` requires |
| `src/brand/` | Checks the brand tokens a library's components read |
| `src/links/` | Adds the base path to links, shows a decision record's title in a link to it, forms a link to a source file, and checks the built pages |
| `src/reference/`, `src/components/reference/`, `src/pages/reference.astro`, `src/pages/reference-filter.ts` | The API reference: runs the extractor for a site's build, checks the model, works out its pages, its rail's tree and the filter's index, and draws them |
| `src/highlighting/` | C# 14 extension blocks for the C# grammar, and the languages a code block can name |
| `src/tables/` | Labels each Markdown table's cells with their column names, so a table stacks on a phone |
| `src/diagrams/` | Draws each `mermaid` code block as an SVG in its page when the site is built |
| `src/word-breaks.mjs` | Splits a long identifier into the words a line may break between, for a table's code and the API reference's names |
| `src/layout/` | Serves a built site and loads each page in a browser, to check that its content fits its column |
| `src/sections.ts`, `src/product.mjs` | A product's sections, and the rule that each holds a page |
| `src/landing.mjs`, `src/badges.mjs` | The landing page's rules, the package's badges, and the check of the built landing page for a badge drawn by hand |
| `src/starter.mjs` | Writes a new site's starter into a library, for `pnpm run site new` |
| `src/components/` | The shared components, and the Starlight overrides: five for every site, the landing page's hero among them, the site bar and navigation of a product, and the navigation of a site with an API reference, which shows the reference's own rail on its pages |
| `src/styles/theme.css` | Starlight's markup, restyled with the brand tokens |
| `src/styles/product.css` | A product's site bar and navigation, loaded for a product only |
| `src/styles/reference.css` | Where the brand's parts of an API reference stand on a page, loaded for a site with one only |
| `vendor/brand/` | The brand's tokens, fonts, Starlight mapping, syntax theme, marks and icons, vendored from a release |
| `vendor/dotnet/` | The page of each .NET type and member on learn.microsoft.com, which the extractor links references to, and the lock that pins it |
| `schema/site.config.schema.json` | The site configuration's schema |
| `extractor/`, `global.json` | The .NET tool that writes a library's public API as a reference model, with its tests, and the .NET SDK that builds it |
| `schema/api-reference.schema.json` | The reference model's schema |
| `fixture/` | A stand-in library: what `pnpm run build` builds and the tests check, with the packages whose public API the extractor's tests read |
| `fixture/build/site.mjs` | The launcher a library copies into its `build/` folder |
| `fixture-product/` | A stand-in product site, which the tests build and check |
| `starter/` | The pages and configuration `pnpm run site new` writes, shared and for each kind |
| `test/` | The tests, for Node's own test runner |
| `biome.json` | Biome's formatter and linter rules |
| `CONTRACT.md` | What a library holds, and what the build does with it |

### The theme

The look is NCode's design system, Instrument, from [NCodeGroup/brand](https://github.com/NCodeGroup/brand).
`vendor/brand/` holds the files `vendor/brand/brand.lock.json` names from one of its releases, in the release's own
folders: the tokens, the fonts, `css/starlight.css`, which sets Starlight's own properties from the tokens,
`css/reference.css`, which draws the parts of an API reference, the icons of its sprite, the syntax theme of a quiet
listing, the marks, the favicons and the script that vendors them, `vendoring/vendor-brand.mjs`. They are never edited
here: `pnpm run check:vendor`, which the tests run, fails when a file differs from the SHA-256 the lock pins.
`src/styles/theme.css` restyles Starlight's markup and `ec.config.mjs` frames the code blocks, both with the brand's
public tokens alone: its type roles, with running text in the `reading` role on the `--nc-measure` column, its colour
roles and its measures, and the Starlight properties `css/starlight.css` sets. Neither states a colour of its own or
reads a step of a colour ramp or of the type scale, which a brand release may change, and the tests fail when either
reads such a step or a custom property no vendored stylesheet defines
([ADR-1008](docs/decisions/1008-the-brand-is-vendored-from-an-attested-release-and-the-theme-restyles-only-starlights-markup.md)).
The theme draws a page in the brand's calm style: the site bar and the navigation are words on the page, and listings
are quiet, on the brand's code surface with a head that names the file or the language. The frame is the window: the
site bar spans it, the navigation is a rail at its start and the "On this page" index a rail at its end, the text
column stands midway between them on one surface, and a hero with no image is one column
([ADR-1031](docs/decisions/1031-a-sites-frame-is-the-window-the-navigation-and-the-index-are-rails-at-its-edges-and-the-text-stands-between-them.md)).
The landing page's head, its badges and its situations are the toolchain's, drawn in the text column beside the page's
index; the head is a page's head, and the site bar names the product
([ADR-1025](docs/decisions/1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md)).
A product's site bar names its sections and its navigation shows the one being read, from `src/styles/product.css`, which
only a product loads, so a library's pages are as Starlight lays them out
([ADR-1024](docs/decisions/1024-a-site-is-laid-out-on-one-of-two-master-pages.md)).
An API reference is markup for the classes of the brand's `css/reference.css`, and `src/styles/reference.css` says only
where its parts stand
([ADR-1045](docs/decisions/1045-the-reference-pages-are-drawn-by-the-brands-stylesheet.md),
[ADR-1049](docs/decisions/1049-the-toolchain-gives-the-brands-reference-parts-their-place-and-the-layout-check-gives-them-one-bleed-before-the-text.md)).

### Updating and releasing

- **Packages.** Exact versions in `package.json`, and each at least three days old when it is taken:
  `pnpm-workspace.yaml` sets `minimumReleaseAge` to 4320 minutes, and Dependabot's cooldown says the same.
  `pnpm add <package>@<version>` for a version younger than that fails, though the version exists: pnpm takes it once
  it is three days old, so wait until then, or take the newest version pnpm offers. A dependency's install script runs
  only where `allowBuilds` in `pnpm-workspace.yaml` allows it, and an install fails on a script no entry reviews.
  `shiki` and `@astrojs/markdown-satteri` are pinned to the versions Astro and Starlight resolve, so they move
  together with them in one pull request.
- **The brand.** `pnpm run update:brand <version>` vendors another release of NCodeGroup/brand. Dependabot can't see
  vendored files, so the brand-watch workflow, `.github/workflows/brand-watch.yml`, checks NCodeGroup/brand every day:
  while the lock pins an older release than the newest, it keeps one open issue labeled `brand-update` and
  `dependencies`, "Update the brand to <version>", with the release's links and these steps, and closes it once the
  lock pins the newest release. When it rewrites the issue, it keeps the `> [!NOTE]` and `> [!IMPORTANT]` callouts
  that open its body and a `(waits on …)` or `(blocked on …)` that ends its title, so a brand update that waits on
  other work keeps saying so. `pnpm run watch:brand --dry-run` shows what it would do for NCodeGroup/docs; a later
  `--repo=<owner/name>` names another repository. The update needs the GitHub CLI, signed in, and writes the files only
  once `gh attestation verify` proves the release's archive was built by brand's publish workflow for its tag. A brand
  release is taken when it is published, without the packages' three-day wait
  ([ADR-1008](docs/decisions/1008-the-brand-is-vendored-from-an-attested-release-and-the-theme-restyles-only-starlights-markup.md)).
  The update also writes the release's own `vendoring/vendor-brand.mjs`, the script it runs
  ([ADR-1009](docs/decisions/1009-brands-vendoring-script-is-vendored-and-pinned-in-the-brand-lock.md)). Then
  `pnpm run build`, `pnpm run test` and `node scripts/screenshots.mjs`: a release that renames or removes a token the
  theme reads fails the tests.
- **The .NET documentation's pages.** `pnpm run update:dotnet-pages` makes `vendor/dotnet/` again from the map
  learn.microsoft.com serves, which takes about a minute. Run it when the extractor refuses a `cref` to a .NET type or
  member that site documents, as after a new version of .NET, then `pnpm run test`
  ([ADR-1047](docs/decisions/1047-a-dotnet-types-page-comes-from-a-pinned-copy-of-microsofts-map.md)).
- **Checking an update.** `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run browser` and `pnpm run test`,
  then the screenshots: Starlight is 0.x and a minor release may change the markup the theme styles.
- **Releasing.** A release is a version tag on the default branch, with a GitHub release:
  `.github/workflows/tag-release.yml` makes both when a pull request whose description has a `Release: <version>` line
  merges. Libraries pin the tag's commit SHA in their caller workflow, with the version in a comment, and Dependabot
  proposes the next one in each library. A library's site changes only when that pull request merges.
- **A change a library needs** (a shared component, a configuration key) is made here, released, and then taken by the
  library through its pin. Nothing library-specific is committed here.
- **A change that breaks a listed site.** CI builds every site in `consumers.json` with the pull request's toolchain,
  and the check `Every NCode site builds` fails when one does not build or fails its layout check. When the site has
  to change after the release, the pull request takes the site out of `consumers.json` and files a follow-up to list
  it again once the site has taken the release
  ([ADR-1028](docs/decisions/1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md)).

## AI-Assisted Workflow

This repository is set up for plan-then-execute coding: Claude Opus plans each change into `PLAN.md`, a cheaper model executes it one verified step at a time, and any step that needs a decision goes back to Opus. [AGENTS.md](AGENTS.md) is the index of the instructions every agent follows.

Work in Claude Code or GitHub Copilot, and switch whenever you like: both have the same commands, and `PLAN.md` is the only state they share, so one can plan and the other execute. Each bills its own subscription.

| Tool | Plan | Execute | Re-plan one step | Review | Land, then finish |
|---|---|---|---|---|---|
| Claude Code | `/plan-feature <what to build>` (or `/plan-bugfix`, `/plan-refactor`, `/plan-tests`, …), or `/plan-issue #42` for an issue, then review `PLAN.md` | `/orchestrate-plan` | `/replan-step N` | `/review-plan-diff` | `/ship-plan`, then `/finish-plan` |
| Copilot Chat in VS Code | The Copilot Planner agent on Opus, or `/plan-feature` or `/plan-issue #42` | Run all steps with subagents, or Execute next step | Re-plan with the planner | Review the work | `/ship-plan`, then `/finish-plan` |
| Copilot CLI | `copilot --model claude-opus-5.5`, then `/plan-feature` or `/plan-issue #42` | `/model claude-sonnet-5.5`, then `/orchestrate-plan` | `/replan-step N` | `/review-plan-diff` | `/ship-plan`, then `/finish-plan` |

In Claude Code, plan in Accept edits mode and execute in Auto. For the rare plan that needs the deepest thinking, `/plan-fable <request>` plans on Fable, and `/orchestrate-plan` executes it as it does any plan; `/replan-fable N` re-plans a step on Fable once Opus re-planned it twice without success.

Each plan gets its own git worktree under `.claude/worktrees/`, in every tool, so several sessions can work on different plans at once.

The workflow files come from a Copier template, which owns them: never edit `.template/`, `.template-version`, `.githooks/pre-push`, `.github/instructions/project-template.instructions.md`, `.copier-answers.yml`, `CLAUDE.md`, `.claude/rules/agents.md` or the commands, agents and skills the template generates. To change how agents work here, edit `AGENTS.md` or a file it lists. To pull in template improvements, run `.\.template\Update-Project.ps1`: it updates itself, replaces the template's files, merges template changes into the shared settings files, and never touches `AGENTS.md` or this README. To plan the update first, with a trial run, the project files that need changing and the checks, run `/plan-template-update`. The weekly `template-update` workflow opens an issue, labeled `template-update`, when a newer template version is out, and closes it once the project has updated; `/plan-issue` plans it.

## Project

- [CONTRACT.md](CONTRACT.md): what a library holds for its site, and what the build does with it.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to set up, build, test and propose a change.
- [SECURITY.md](SECURITY.md): how to report a vulnerability privately.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [GOVERNANCE.md](GOVERNANCE.md) and [ROADMAP.md](ROADMAP.md): how we work together, who decides, and where the project is going.
- [docs/architecture.md](docs/architecture.md) and [docs/assurance-case.md](docs/assurance-case.md): how the project is built, and why it meets its security requirements.
- [docs/decisions/](docs/decisions/README.md): the decisions behind the design, the project's and the template's.
- [docs/replies.md](docs/replies.md): the replies the maintainers post to people outside the project.
- [CHANGELOG.md](CHANGELOG.md): in the Keep a Changelog format, what the product does until its first stable release, while `AGENTS.md`'s Landing section says `pre-release: untracked`, and what changed in each release from then on.
- [LICENSE.txt](LICENSE.txt): the license.

## License

NCode Docs is licensed under the [Apache License 2.0](LICENSE.txt). The files in `vendor/brand/` come from
[NCodeGroup/brand](https://github.com/NCodeGroup/brand) under the same license, except the fonts in
`vendor/brand/fonts/`, licensed under the SIL Open Font License 1.1 with their license files beside them, the icons of
Lucide in `vendor/brand/icons/sprite.svg`, licensed under the ISC License, or the MIT License for those Lucide derives
from Feather, with their notices in `vendor/brand/icons/LICENSE-Lucide.txt`, and the names NCode, NCode Group and NCode
Identity and the marks in `vendor/brand/logo/`: trademarks of NCode Group, whose artwork is copyright NCode Group, all
rights reserved, and which the Apache License 2.0 does not cover.
[vendor/brand/TRADEMARKS.md](vendor/brand/TRADEMARKS.md) says how they may be used.
