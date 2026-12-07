// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The rule of a product site: each top-level group of `sidebar` is a section, and the site bar links
// a section by its first page, so a section with no page has nothing to link and stops the build
// before Astro starts, as the heading rules do. A `link` item is a page when its link is site-absolute,
// as src/sections.ts reads the route sidebar; an external URL is not a page.
import { pageSlug } from './library.mjs';
import { siteAbsolute } from './links/base-links.mjs';

/**
 * Whether the items, at any depth, name a page: by its slug, by a site-absolute link, or by a folder that holds a page.
 * @param {(string | object)[]} items
 * @param {string[]} slugs The slugs of the library's pages.
 * @returns {boolean}
 */
function holdsPage(items, slugs) {
  return items.some((item) => {
    if (typeof item === 'string' || item.slug !== undefined) return true;
    if (item.link !== undefined) return siteAbsolute(item.link);
    if (item.autogenerate !== undefined) {
      const folder = `${pageSlug(item.autogenerate.directory.replace(/\/+$/, ''))}/`;
      return slugs.some((slug) => slug.startsWith(folder));
    }
    return Array.isArray(item.items) && holdsPage(item.items, slugs);
  });
}

/**
 * Checks that every section of a product site holds a page.
 * @param {{ configName: string, config: { sidebar: object[] } }} library
 * @param {{ slug: string }[]} pages The pages of the library, from `listPages`.
 * @returns {void}
 * @throws {Error} One message that lists each section without a page.
 */
export function checkSections(library, pages) {
  const slugs = pages.map((page) => page.slug);
  const problems = [];
  library.config.sidebar.forEach((section, index) => {
    if (!holdsPage(section.items ?? [], slugs))
      problems.push(`\n  the section "${section.label}" (sidebar[${index}]) has none`);
  });
  if (problems.length === 0) return;
  throw new Error(
    `${library.configName}: on a product site each top-level group of sidebar is a section, and the site bar links its first page, so each section needs a page: add one by its slug, a site-absolute link, or a folder of pages with autogenerate.${problems.join('')}`,
  );
}
