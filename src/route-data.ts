// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Starlight route middleware: runs once for every page, before it renders.
//
//   1. Adds the base path to the site-absolute links Starlight renders exactly as written from
//      frontmatter: hero actions, and `prev` and `next`. (Links in a page's body are
//      src/links/base-links.mjs's.)
//   2. Sets the edit link and the "last updated" date from the library's repository. Starlight
//      would work both out from the file it read, which is a copy inside this toolchain.
//   3. Gives the home page the site's name as its browser title, not "Name | Name".
//   4. Stops the build on a landing page that breaks one of its rules (src/landing.mjs).
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { site } from 'virtual:ncode-docs/site';
import { checkLanding, isLandingEntry } from './landing.mjs';
import { addBase, withBase } from './links/base-links.mjs';
import { WRAPS_ATTRIBUTE } from './reference/pages.mjs';

const base = import.meta.env.BASE_URL;
/** Frontmatter links that already have the base: the dev server renders a page, and so runs this, more than once. */
const fixedLinks = new WeakSet<object>();

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const { entry, pagination, head } = route;

  // The page's file under the content folder, such as guides/derive-a-key.mdx. Astro names it from
  // the run's folder, src/content/docs/guides/derive-a-key.mdx: site.mount is that prefix.
  const filePath = entry.filePath?.replaceAll('\\', '/');
  // src/pages/404.astro renders the 404 page through StarlightPage, which names every page's file
  // <id>.md, so its file is the library's own 404.mdx or 404.md (site.notFoundPage), or undefined
  // for the toolchain's page, which has no file in the library. No page of the API reference has one either: it is
  // drawn from the library's code (src/pages/reference.astro).
  const file = context.locals.ncodeReference
    ? undefined
    : entry.id === '404'
      ? site.notFoundPage
      : filePath?.startsWith(site.mount)
        ? filePath.slice(site.mount.length)
        : undefined;

  // A hero action, and a `prev` or `next` the frontmatter gives a link, is exactly what its author
  // wrote, so one with the base path already on it is an error, as it is in a page's body. The base
  // goes onto the frontmatter itself: that is where the link validator reads these links, and it
  // follows a change made here. The `prev` and `next` Starlight works out from the navigation
  // already have the base.
  const page = `${site.contentPath}/${file ?? entry.id}`;
  for (const action of entry.data.hero?.actions ?? []) {
    if (fixedLinks.has(action)) continue;
    action.link = addBase(base, action.link, `${page} (hero action "${action.text}")`);
    fixedLinks.add(action);
  }
  // The landing page (isLandingEntry, src/landing.mjs) is the toolchain's: a page that breaks a rule
  // stops the build here, named as its author knows it.
  if (isLandingEntry(entry)) checkLanding({ data: entry.data, headings: route.headings, page });
  for (const side of ['prev', 'next'] as const) {
    const own = entry.data[side];
    if (typeof own === 'object' && own.link !== undefined && !fixedLinks.has(own)) {
      own.link = addBase(base, own.link, `${page} (${side})`);
      fixedLinks.add(own);
    }
    const link = pagination[side];
    if (link) link.href = withBase(base, link.href);
    // The API reference's navigation shortens a namespace's label under its parent's; alone, the link needs all of it,
    // which the entry's title holds. A page's frontmatter can set `data-wraps` with no title: its link keeps its label.
    const title = link?.attrs?.[WRAPS_ATTRIBUTE] ? link.attrs.title : undefined;
    if (link && typeof title === 'string' && title !== '') pagination[side] = { ...link, label: title };
  }
  route.editUrl = undefined;
  route.lastUpdated = undefined;
  // The 404 page is no page of its own: no edit link and no "last updated" date (CONTRACT.md section 1).
  if (file && entry.id !== '404') {
    if (site.editLinks && entry.data.editUrl !== false) {
      route.editUrl =
        typeof entry.data.editUrl === 'string'
          ? new URL(entry.data.editUrl)
          : new URL(`${site.repository.url}/edit/${site.repository.branch}/${site.contentPath}/${file}`);
    }
    if (entry.data.lastUpdated instanceof Date) route.lastUpdated = entry.data.lastUpdated;
    else if (site.lastUpdated && entry.data.lastUpdated !== false && site.lastUpdatedByFile[file]) {
      route.lastUpdated = new Date(site.lastUpdatedByFile[file]);
    }
  }

  if (entry.data.title === site.title) {
    const title = head.find((tag) => tag.tag === 'title');
    if (title) title.content = site.title;
  }
});
