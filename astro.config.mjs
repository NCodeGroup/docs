// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// @ts-check
// The one Astro project every NCode library's documentation site is built with. It holds no
// library's content: scripts/site.mjs (or the reusable workflow) names a library through
// DOCS_LIBRARY and DOCS_CONTENT, mounts its content folder at src/content/docs/ of a run's folder
// (src/runs.mjs), and runs Astro there.
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { readApiMap } from './src/api-map.mjs';
import { badges, checkBadgeImages } from './src/badges.mjs';
import { ncodeSite } from './src/integration.mjs';
import { checkComponentTokens } from './src/brand/tokens.mjs';
import { headingsPlugin, resolveHeadingRules } from './src/headings/required-headings.mjs';
import { findIncludedFiles, includesDigest } from './src/includes/files.mjs';
import { LANDING_SLUG } from './src/landing.mjs';
import {
  defaultOutFolder,
  libraryPath,
  listPages,
  ownNotFoundPage,
  readCommit,
  readLastUpdated,
  resolveLibrary,
  runFolder,
  runMount,
  siteBase,
  toolchainRoot,
  warn,
} from './src/library.mjs';
import { baseLinks } from './src/links/base-links.mjs';
import { checkBuiltLinks } from './src/links/built-links.mjs';
import { decisionTitles } from './src/links/decision-titles.mjs';
import { checkSections } from './src/product.mjs';
import { readReference } from './src/reference/model.mjs';
import { checkComponentNames } from './src/shipped.mjs';
import { readSnippets } from './src/snippets/catalog.mjs';
import { snippetsPlugin, watchLibraryFiles } from './src/snippets/satteri.mjs';
import { stackedTables } from './src/tables/stacked-tables.mjs';
import { diagramsPlugin } from './src/diagrams/mermaid.mjs';

const library = resolveLibrary();
const { config } = library;
// A library's build loads none of the product's overrides or styles, so its pages stay as Starlight
// lays them out (ADR-1024).
const product = config.kind === 'product';
const run = runFolder();
// The run's folder is Astro's root, so every toolchain file is named by its full path.
const fromToolchain = (path) => join(toolchainRoot, ...path.split('/'));

// The site's URL as it is served. The workflow passes SITE_URL from the repository's Pages settings,
// so a custom domain needs no change anywhere; a local build and a pull request build use the
// library's own default. One variable, because an empty base path is a valid value of its own.
const siteUrl = new URL(process.env.SITE_URL || config.siteUrl);
const base = siteBase(library);
const inBase = (path) => (base === '/' ? '' : base) + path;

// A page's file as its author knows it, for a message: the build reads a mounted copy.
const describePage = (file) => libraryPath(library, file);

// The library's samples: regions of its compiled tests, read once. A duplicate key, an unclosed
// region or a malformed marker stops the build here, before any page is read.
const snippets = readSnippets({ files: library.sampleFiles, relativeTo: library.root });

// The library's pages, which the heading rules and the includes are checked against.
const pages = listPages(library);
// The landing page, which the badge check names as its author knows it.
const landing = pages.find((page) => page.slug === LANDING_SLUG);
// The site's API map, which <ApiMap /> draws: a wrong data file stops the build here, before any page renders.
const apiMap = readApiMap(library, pages);
// The API reference's model, when DOCS_REFERENCE names one: the site gets a page for each namespace and type it holds,
// and an entry for its index at the end of the navigation's last group (ADR-1042, ADR-1055). A model the pages can't be
// drawn from stops the build.
const reference = process.env.DOCS_REFERENCE ? readReference(process.env.DOCS_REFERENCE, library, pages) : undefined;
const sidebar = reference
  ? config.sidebar.with(-1, { ...config.sidebar.at(-1), items: [...config.sidebar.at(-1).items, reference.navigation] })
  : config.sidebar;
// A product's sections each need a page, which the site bar links; checked before Astro starts.
if (product) checkSections(library, pages);
// The headings the pages a rule names must have. A rule that matches no page stops the build here;
// a page that lacks a heading stops it when the page renders.
const headingRules = resolveHeadingRules(config.requiredHeadings, pages, library);
// A component that reads a token the brand does not define, or a step of a ramp or scale, stops the
// build here, before any page renders.
checkComponentTokens(library);
// A site file named like a part the toolchain ships stops the build here too, before any page renders.
checkComponentNames(library);
// A page added while the dev server runs has no slug, so no rule, until the server's next start.
const slugs = new Map(pages.map((page) => [`${library.contentPath}/${page.path}`, page.slug]));
const slugOf = (file) => slugs.get(libraryPath(library, file));
// The files the pages include with `file=<path>`, and the commit their captions link to. A block
// that names a file the library does not have stops the build when its page renders.
const includeRoot = { root: library.root, realRoot: realpathSync(library.root) };
const included = findIncludedFiles(includeRoot, pages);
const { commit, reason } = readCommit(library);
if (!commit && reason && (included.length > 0 || reference)) {
  const message = `Source links name the branch ${config.repository.branch}: git could not read the commit of ${library.root}: ${reason}`;
  warn(message);
}

export default defineConfig({
  root: run,
  site: siteUrl.origin,
  base,
  // With 'always', the build, the dev server and GitHub Pages agree on every page's URL.
  trailingSlash: 'always',
  outDir: process.env.DOCS_OUT || defaultOutFolder,
  // The favicons, from the brand's {N} logo kit; a library's images are imported from its _assets folder.
  publicDir: fromToolchain('vendor/brand/logo/ncode/favicon'),
  markdown: {
    processor: satteri({
      mdastPlugins: [
        snippetsPlugin(snippets, {
          describePage,
          includes: { library: includeRoot, repository: config.repository, commit, digest: includesDigest(included) },
        }),
        headingsPlugin(headingRules, { describePage, slugOf, configName: library.configName }),
      ],
      hastPlugins: [
        baseLinks(base, { describePage }),
        decisionTitles(config.repository.url, library.root, { describePage }),
        stackedTables(),
        // Before Expressive Code, which Starlight runs after these: a mermaid block is drawn, not listed (ADR-1058).
        diagramsPlugin({ describePage }),
      ],
    }),
  },
  integrations: [
    watchLibraryFiles([
      ...library.sampleFiles,
      ...included,
      ...(apiMap.map ? [apiMap.path] : []),
      ...(reference ? [reference.path] : []),
    ]),
    ncodeSite(
      {
        title: config.title,
        description: config.description,
        product: config.product,
        mark: config.mark,
        kind: config.kind,
        package: config.package,
        version: config.version,
        repository: config.repository,
        social: config.social,
        contentPath: library.contentPath,
        // The library's folder, where inline reads the title of a decision record a component's text links (ADR-1036).
        root: library.root,
        notFoundPage: ownNotFoundPage(library),
        editLinks: config.editLinks,
        lastUpdated: config.lastUpdated,
        lastUpdatedByFile: config.lastUpdated ? readLastUpdated(library) : {},
        apiMap: { file: apiMap.file, map: apiMap.map },
      },
      { mountFolder: runMount(run), reference: reference && { model: reference.model, commit } },
    ),
    starlight({
      title: config.title,
      description: config.description,
      sidebar,
      // Starlight adds the base path to `favicon`, and to nothing in `head`.
      favicon: '/favicon.svg',
      head: [
        { tag: 'link', attrs: { rel: 'icon', href: inBase('/favicon.ico'), sizes: '32x32' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: inBase('/apple-touch-icon.png') } },
      ],
      // The brand's tokens, the typefaces they name and Starlight's own properties mapped onto them,
      // vendored and never edited here; then the stylesheet that restyles Starlight's markup.
      customCss: [
        fromToolchain('vendor/brand/tokens/tokens.css'),
        fromToolchain('vendor/brand/css/fonts.css'),
        fromToolchain('vendor/brand/css/starlight.css'),
        fromToolchain('src/styles/theme.css'),
        ...(product ? [fromToolchain('src/styles/product.css')] : []),
        // The brand's parts of an API reference, after the site's own rules, as that file says, and their places.
        ...(reference
          ? [fromToolchain('vendor/brand/css/reference.css'), fromToolchain('src/styles/reference.css')]
          : []),
      ],
      components: {
        SiteTitle: fromToolchain('src/components/overrides/SiteTitle.astro'),
        SocialIcons: fromToolchain('src/components/overrides/SocialIcons.astro'),
        PageTitle: fromToolchain('src/components/overrides/PageTitle.astro'),
        Hero: fromToolchain('src/components/overrides/Hero.astro'),
        TwoColumnContent: fromToolchain('src/components/overrides/TwoColumnContent.astro'),
        ...(product ? { Header: fromToolchain('src/components/overrides/Header.astro') } : {}),
        // A page of the API reference shows the reference's own rail in the place of the navigation (ADR-1055).
        ...(product || reference ? { Sidebar: fromToolchain('src/components/overrides/Sidebar.astro') } : {}),
      },
      routeMiddleware: fromToolchain('src/route-data.ts'),
      // The middleware sets both from the library's repository; see src/route-data.ts.
      lastUpdated: false,
      credits: false,
      // src/pages/404.astro renders the 404 page; Starlight's own route looks it up among the docs
      // pages and warns when there is none.
      disable404Route: true,
      // Fails the build on an internal link that leads nowhere, which is also how a link the
      // base-path plugin could not reach is caught.
      // It knows no page but a Markdown page, so a link into the API reference is checked by the reference itself:
      // one to a page or an anchor the reference has is left out here, and any other is reported.
      plugins: [
        starlightLinksValidator({
          exclude: ({ link }) => reference?.holds(base === '/' ? link : link.slice(base.length)) ?? false,
        }),
      ],
    }),
    // After Starlight, so it reads the finished pages: nothing may link outside the base path.
    checkBuiltLinks(base),
    // After Starlight too: an image the site's own component draws is in the built page only.
    checkBadgeImages({
      page: `${library.contentPath}/${landing?.path ?? 'index.mdx'}`,
      allowed: badges(config.package, config.repository).map((badge) => badge.src),
    }),
  ],
});
