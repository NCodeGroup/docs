// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Reads the reference model a site's API reference is drawn from (ADR-1041), which DOCS_REFERENCE names, and checks
// it before Astro starts, so a model the pages can't be drawn from stops the build with a message that names the
// entry's file and line. The pages themselves are src/reference/pages.mjs's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KNOWN_LANGUAGES } from '../highlighting/languages.mjs';
import { validate } from '../json-schema.mjs';
import { libraryPath, toolchainRoot } from '../library.mjs';
import { siteAbsolute } from '../links/base-links.mjs';
import { REFERENCE_FOLDER, REFERENCE_PATH, referencePages } from './pages.mjs';

/** The one version of the model these pages are drawn from. The extractor writes it as `version` (ADR-1041). */
export const MODEL_VERSION = 1;

const schema = JSON.parse(readFileSync(join(toolchainRoot, 'schema', 'api-reference.schema.json'), 'utf8'));

/** The schemes a link of the documentation may have, besides a path from the site's root. */
const LINK_SCHEMES = new Set(['http:', 'https:', 'mailto:']);

/**
 * Reads and checks a reference model.
 * @param {string} path The model's file.
 * @param {{ root: string, contentPath: string }} library The library the model is of.
 * @param {{ slug: string, path: string }[]} sitePages The site's own pages, from `listPages`.
 * @returns {{ path: string, model: object, navigation: object, holds: (link: string) => boolean }} `navigation` is
 *   the group the sidebar gets, and `holds` says whether a link from the site's root, without the base path, leads to
 *   a page of the reference and to an anchor the page has.
 * @throws {Error} One message that lists what is wrong.
 */
export function readReference(path, library, sitePages) {
  const file = libraryPath(library, path);
  let model;
  try {
    model = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`The reference model ${file} could not be read: ${error.message}`, { cause: error });
  }
  if (model?.version !== MODEL_VERSION)
    throw new Error(
      `The reference model ${file} has version ${JSON.stringify(model?.version)}, and this toolchain draws version ${MODEL_VERSION}: write the model with the extractor of the same checkout (ADR-1041).`,
    );
  const problems = validate(model, schema);
  if (problems.length > 0)
    throw new Error(`${file} is not a reference model (schema/api-reference.schema.json):\n  ${problems.join('\n  ')}`);

  // The folder is the reference's alone, so a page of the site there would stand among pages it isn't one of.
  const taken = sitePages.filter(({ slug }) => slug === REFERENCE_FOLDER || slug.startsWith(`${REFERENCE_FOLDER}/`));
  if (taken.length > 0)
    throw new Error(
      `${taken.map((page) => `${library.contentPath}/${page.path}`).join(' and ')} ${taken.length === 1 ? 'has' : 'have'} an address under ${REFERENCE_PATH}, where the site's API reference stands: move or rename ${taken.length === 1 ? 'it' : 'them'} (ADR-1042).`,
    );

  const { pages, navigation } = referencePages(model);
  const own = new Map(pages.map((page) => [page.path, page]));
  const holds = (link) => {
    const [address, anchor] = link.split('#');
    const page = own.get(address);
    return page !== undefined && (!anchor || page.anchors.has(decodeAnchor(anchor)));
  };
  const slugs = new Set(sitePages.map(({ slug }) => slug.replace(/(^|\/)index$/, '')));
  const hasPage = (link) => {
    const address = link.split(/[?#]/)[0];
    return holds(link) || (address.endsWith('/') && slugs.has(address.slice(1, -1)));
  };
  const wrong = checkDocumentation(model, hasPage);
  if (wrong.length > 0)
    throw new Error(`The library's documentation can't be shown in its API reference:\n  ${wrong.join('\n  ')}`);
  return { path, model, navigation, holds };
}

/** An anchor as the page has it: a link may write a letter outside ASCII percent-encoded. */
function decodeAnchor(anchor) {
  try {
    return decodeURIComponent(anchor);
  } catch {
    // Not percent-encoding: looked up as written.
    return anchor;
  }
}

/** What the documentation holds that no page can show: a link to nothing, and code in a language nothing colours. */
function checkDocumentation(model, hasPage) {
  const problems = [];
  const visit = (value, entry) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, entry);
      return;
    }
    if (value === null || typeof value !== 'object') return;
    const within = value.source ? value : entry;
    const say = (problem) =>
      problems.push(`${within.source.file}:${within.source.firstLine}: the documentation of ${within.id} ${problem}`);
    if (typeof value.href === 'string') {
      if (siteAbsolute(value.href)) {
        if (!hasPage(value.href))
          say(
            `links to ${value.href}, which is no page of the site, or no heading of the page: write a page by its path from the site's root, with its trailing slash`,
          );
      } else if (!LINK_SCHEMES.has(URL.parse(value.href)?.protocol))
        say(
          `links to ${value.href}: write a page of the site from its root, such as /start/quick-start/, or a full URL`,
        );
    }
    if (value.kind === 'codeBlock' && value.language !== undefined && !KNOWN_LANGUAGES.has(value.language))
      say(`has code in ${value.language}, which is not a language the code blocks highlight: use txt for plain text`);
    for (const item of Object.values(value)) visit(item, within);
  };
  visit(model.packages, undefined);
  return problems;
}
