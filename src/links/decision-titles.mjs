// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A library's pages link its decision records on GitHub, `[ADR-1540](<repository>/blob/main/docs/decisions/1540-<slug>.md)`,
// and the number alone tells a reader nothing. This Sätteri hast plugin reads each record's title from the first line of
// the record in the library's own repository, `# 1540. <title>`. A link that is all its list item holds, as in a page's
// "Related" list, reads `ADR-1540: <title>`, with each `code` span of the title as code; any other such link keeps its
// words and gets `ADR-1540: <title>` as its `title` attribute, so a sentence that cites a record reads as its author
// wrote it. A link is one of these when its text is `ADR-<number>` and its URL is a record in the library's repository,
// `docs/decisions/<number>-<slug>.md` on any branch or tag; every other link is left as it was written. A record the
// library does not have, a record whose first line is not its heading, and a link whose number is not its record's stop
// the build, naming the page and the link (ADR-1033).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A record's first line, its number and its title. */
const HEADING = /^# (\d+)\. (\S.*)$/;

const escapeForPattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The pattern of a URL that links one of the library's decision records: its first group is the record's path in the
 * repository, `docs/decisions/<number>-<slug>.md`, and its second the record's number.
 * @param {string} repositoryUrl The library's `repository.url`, with no trailing slash.
 */
export function recordLink(repositoryUrl) {
  return new RegExp(`^${escapeForPattern(repositoryUrl)}/blob/[^/?#]+/(docs/decisions/(\\d+)-[^/?#]+\\.md)$`, 'i');
}

/**
 * The title of the record at `path` in the library at `root`, from its first line, `# <number>. <title>`.
 * @param {string} root The library's folder.
 * @param {string} path The record's path in the repository, as `recordLink` reads it.
 * @param {string} number The number the link's text gives.
 * @param {string} where The page, as its author knows it, that a message names.
 */
export function readRecordTitle(root, path, number, where) {
  let text;
  try {
    text = readFileSync(join(root, ...path.split('/')), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR' && error.code !== 'EISDIR') throw error;
    throw new Error(
      `${where}: the link ADR-${number} leads to ${path}, which the library does not have. Link a record in its docs/decisions/ folder.`,
    );
  }
  const heading = HEADING.exec(text.split(/\r?\n/, 1)[0]);
  if (!heading || heading[1] !== number) {
    throw new Error(
      `${where}: ${path}, which the link ADR-${number} leads to, does not start with its heading, "# ${number}. <title>".`,
    );
  }
  return heading[2].trim();
}

/** A title as hast: each span between backticks a `<code>` element, or the whole title as text when a backtick is unpaired. */
export function titleNodes(title) {
  const parts = title.split('`');
  if (parts.length % 2 === 0) return [{ type: 'text', value: title }];
  return parts.flatMap((part, index) => {
    if (part === '') return [];
    if (index % 2 === 0) return [{ type: 'text', value: part }];
    return [{ type: 'element', tagName: 'code', properties: {}, children: [{ type: 'text', value: part }] }];
  });
}
