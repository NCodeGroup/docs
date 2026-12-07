// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The markup of the API map's text fields, and site-absolute paths under the base path. A site's own drawings import
// them from '@ncodegroup/docs/components', so each site holds no copy.
import { siteAbsolute, TEXT_LINK } from '../links/base-links.mjs';

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** A site-absolute path (`/x/`) as the browser needs it, under the site's base path. */
export function sitePath(path: string): string {
  return base + path.replace(/^\//, '');
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The text fields' markup: `code`, and [text](href), where a site-absolute href gets the base path. */
export function inline(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(TEXT_LINK, (_, label: string, href: string) => {
      const target = siteAbsolute(href) ? sitePath(href) : href;
      return `<a href="${target}">${label}</a>`;
    });
}
