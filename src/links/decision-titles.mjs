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
// the build, naming the page and the link (ADR-1033). `inline` (src/components/text.ts) marks a link in a component's
// text up the same way with `textLinkHtml`, the whole text standing for the list item (ADR-1036).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The text of a link to a decision record, and its number. */
const LABEL = /^ADR-(\d+)$/;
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

/**
 * The record a link leads to when its text is `ADR-<number>` and its URL is one of the library's records, or null for
 * any other link. A link whose number is not its record's, and a record `readRecordTitle` refuses, stop the build.
 * @param {RegExp} pattern The library's records, as `recordLink` gives them.
 * @param {string} root The library's folder.
 * @param {unknown} href The link's URL.
 * @param {string} text The link's text.
 * @param {string} where The page or text, as its author knows it, that a message names.
 * @returns {{ number: string, title: string } | null}
 */
export function linkedRecord(pattern, root, href, text, where) {
  const target = typeof href === 'string' ? pattern.exec(href) : null;
  const label = target ? LABEL.exec(text.trim()) : null;
  if (!label) return null;
  const [, number] = label;
  if (target[2] !== number) {
    throw new Error(
      `${where}: the link ADR-${number} leads to ${target[1]}, the record of ADR-${target[2]}. Write the number of the record it links.`,
    );
  }
  return { number, title: readRecordTitle(root, target[1], number, where) };
}

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A title as HTML, as `titleNodes` shows it: escaped, with each span between backticks a `<code>` element. */
export function titleHtml(title) {
  return titleNodes(title)
    .map((node) =>
      node.type === 'text' ? escapeHtml(node.value) : `<code>${escapeHtml(node.children[0].value)}</code>`,
    )
    .join('');
}

/**
 * A link of a component's text as `inline` (src/components/text.ts) marks it up (ADR-1036). A link to one of the
 * library's records whose text is `ADR-<number>` reads `ADR-<number>: <title>` when it is all the text holds, and
 * otherwise keeps its text and gets `ADR-<number>: <title>` as its `title` attribute, as a page's link does; any other
 * link is `<a href="<target>"><text></a>`.
 * @param {{ pattern: RegExp, root: string, href: string, target: string, text: string, whole: boolean, where: string }} link
 *   `href` is the URL as the text writes it and `target` the URL the link leads to, both escaped as HTML; `text` is the
 *   link's text as HTML, `whole` whether the link is all the text holds, and `where` the text as a message names it.
 */
export function textLinkHtml({ pattern, root, href, target, text, whole, where }) {
  const record = linkedRecord(pattern, root, href, text, where);
  if (!record) return `<a href="${target}">${text}</a>`;
  const shown = `ADR-${record.number}: `;
  if (whole) return `<a href="${target}">${shown}${titleHtml(record.title)}</a>`;
  return `<a href="${target}" title="${escapeHtml(shown + record.title.replaceAll('`', ''))}">${text}</a>`;
}

const isElement = (node, tagName) => node?.type === 'element' && node.tagName === tagName;
const isBlank = (node) => node.type === 'text' && node.value.trim() === '';
/** Whether `child` is all `parent` holds but white space. */
const holdsOnly = (parent, child, ctx) => {
  const at = ctx.indexOf(child);
  return (parent.children ?? []).every((other, index) => index === at || isBlank(other));
};

/** Whether `link` is all its list item holds, directly or as the one paragraph of a loose list's item. */
function isWholeItem(link, ctx) {
  const holder = ctx.parent(link);
  if (isElement(holder, 'li')) return holdsOnly(holder, link, ctx);
  if (!isElement(holder, 'p') || !holdsOnly(holder, link, ctx)) return false;
  const item = ctx.parent(holder);
  return isElement(item, 'li') && holdsOnly(item, holder, ctx);
}

/**
 * For `satteri({ hastPlugins: [decisionTitles(repositoryUrl, root)] })`.
 * @param {string} repositoryUrl The library's `repository.url`.
 * @param {string} root The library's folder, which holds `docs/decisions/`.
 * @param {{ describePage?: (file: string) => string }} [options] Names a page file in an error message.
 */
export function decisionTitles(repositoryUrl, root, { describePage = (file) => file } = {}) {
  const pattern = recordLink(repositoryUrl);
  return ({ fileURL }) => {
    const page = fileURL ? describePage(fileURLToPath(fileURL)) : 'A page';
    return {
      name: 'ncode-decision-titles',
      element: {
        filter: ['a'],
        visit(link, ctx) {
          const record = linkedRecord(pattern, root, link.properties?.href, ctx.textContent(link), page);
          if (!record) return;
          const { number, title } = record;
          if (isWholeItem(link, ctx)) {
            ctx.setField(link, 'children', [{ type: 'text', value: `ADR-${number}: ` }, ...titleNodes(title)]);
          } else {
            ctx.setProperty(link, 'title', `ADR-${number}: ${title.replaceAll('`', '')}`);
          }
        },
      },
    };
  };
}
