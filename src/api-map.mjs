// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A site's API map (CONTRACT.md section 7, "The API map"; ADR-1026): the data file <ApiMap /> draws. It is read and
// checked here, before Astro starts, so a wrong file stops the build with a message that names the entry by its id
// and place, as its author knows it. astro.config.mjs hands the result to the components through
// virtual:ncode-docs/site.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validate } from './json-schema.mjs';
import { toolchainRoot } from './library.mjs';
import { siteAbsolute, TEXT_LINK } from './links/base-links.mjs';

// The one place the API map's path under a site's content folder is written.
const API_MAP_PATH = '_components/data/api-map.json';

/** The optional keys of an entry the map draws as columns, in the order of the columns. */
const COLUMN_KEYS = ['constraint', 'throws', 'source'];

/** The text fields an entry's card marks up with inline (src/components/text.ts). */
const TEXT_KEYS = ['summary', 'throws'];

const schema = JSON.parse(readFileSync(join(toolchainRoot, 'schema', 'api-map.schema.json'), 'utf8'));

/** The slug of the page a `page` path names: `/` is the landing page, and `/a/b/` is `a/b`. */
const slugOfPage = (page) => (page === '/' ? 'index' : page.slice(1, -1));

/** An entry as a message names it, by its id and place: entry "vault-rent" (entries[1]). */
const entryName = (id, index) => `entry "${id}" (entries[${index}])`;

/**
 * Reads and checks the site's API map.
 * @param {{ contentDirectory: string, contentPath: string }} library
 * @param {{ slug: string }[]} pages The site's pages, from `listPages`.
 * @returns {{ file: string, path: string, map: { groups: object[], entries: object[], columns: string[] } | undefined }}
 *   `file` is the data file as its author knows it, `path` its absolute path; `map` is undefined when the site has
 *   no data file. `columns` lists the optional keys the entries carry.
 * @throws {Error} When the file is not valid JSON, or one message that lists every rule the map breaks.
 */
export function readApiMap(library, pages) {
  const file = `${library.contentPath}/${API_MAP_PATH}`;
  const path = join(library.contentDirectory, ...API_MAP_PATH.split('/'));
  if (!existsSync(path)) return { file, path, map: undefined };

  let data;
  try {
    // Without a byte order mark, which some Windows editors write and JSON.parse refuses.
    data = JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${error.message}`);
  }

  const problems = validate(data, schema).map((problem) =>
    problem.replace(/^entries\[(\d+)\]/, (place, index) => {
      const id = data.entries[Number(index)]?.id;
      return typeof id === 'string' ? entryName(id, index) : place;
    }),
  );
  // The checks below read keys the schema guarantees, so they run on a file that passed it.
  if (problems.length === 0) problems.push(...checkMap(data, pages));
  if (problems.length > 0)
    throw new Error(
      `${file} is not a valid API map (CONTRACT.md section 7, "The API map"):\n  ${problems.join('\n  ')}`,
    );

  const columns = COLUMN_KEYS.filter((key) => data.entries.some((entry) => key in entry));
  return { file, path, map: { groups: data.groups, entries: data.entries, columns } };
}

/** The problems of a map whose shape the schema accepted. */
function checkMap({ groups, entries }, pages) {
  const problems = [];
  const groupIds = new Set();
  groups.forEach((group, index) => {
    if (groupIds.has(group.id)) problems.push(`the group "${group.id}" (groups[${index}]) comes twice`);
    groupIds.add(group.id);
  });
  const slugs = new Set(pages.map((page) => page.slug));
  // A path without its trailing slash is no page (ADR-1003).
  const hasPage = (path) =>
    path.endsWith('/') && (slugs.has(slugOfPage(path)) || slugs.has(`${slugOfPage(path)}/index`));
  const entryIds = new Set();
  entries.forEach((entry, index) => {
    const name = entryName(entry.id, index);
    if (entryIds.has(entry.id))
      problems.push(`${name} comes twice: an entry's id is its row's anchor, so each is unique`);
    entryIds.add(entry.id);
    if (!groupIds.has(entry.group))
      problems.push(`${name} is in the group "${entry.group}", which the file does not have`);
    if (!hasPage(entry.page)) problems.push(`${name} names the page ${entry.page}, which the site does not have`);
    // The built-link check reports such a link only by built page and URL; here it is named by entry and field,
    // before Astro starts.
    for (const key of TEXT_KEYS) {
      if (typeof entry[key] !== 'string') continue;
      for (const [, , href] of entry[key].matchAll(TEXT_LINK)) {
        if (!siteAbsolute(href)) continue;
        if (!hasPage(href.split(/[?#]/)[0]))
          problems.push(
            `${name}.${key} links to ${href}, which the site does not have: a link from the site's root names a page by its path, with its trailing slash`,
          );
      }
    }
  });
  for (const key of COLUMN_KEYS) {
    if (!entries.some((entry) => key in entry)) continue;
    entries.forEach((entry, index) => {
      if (!(key in entry))
        problems.push(
          `${entryName(entry.id, index)} has no "${key}", which other entries carry: every entry carries the same optional keys`,
        );
    });
  }
  return problems;
}
