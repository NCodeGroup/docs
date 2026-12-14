// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The markup of the text fields of the API map and of a site's own drawings, and site-absolute paths under the base
// path. A site's own drawings import them from '@ncodegroup/docs/components', so each site holds no copy.
import { site } from 'virtual:ncode-docs/site';
import { siteAbsolute, TEXT_LINK } from '../links/base-links.mjs';
import { recordLink, textLinkHtml } from '../links/decision-titles.mjs';

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
/** The URLs of the library's decision records, whose links show the record's title (ADR-1036). */
const records = recordLink(site.repository.url);

/** A site-absolute path (`/x/`) as the browser needs it, under the site's base path. */
export function sitePath(path: string): string {
  return base + path.replace(/^\//, '');
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The text fields' markup: `code`, and [text](href), where a site-absolute href gets the base path. A link to one of
 * the library's decision records, [ADR-<number>](<record>), shows the record's title as a page's link does: as its
 * text when it is all the text holds, and as its `title` attribute otherwise. `where` names the text in the message
 * of such a link the build cannot place, such as a data file and its entry.
 */
export function inline(text: string, where = `The text "${text}"`): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(TEXT_LINK, (link: string, label: string, href: string, _at: number, marked: string) => {
      const target = siteAbsolute(href) ? sitePath(href) : href;
      const whole = marked.trim() === link;
      return textLinkHtml({ pattern: records, root: site.root, href, target, text: label, whole, where });
    });
}
