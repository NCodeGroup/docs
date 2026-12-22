// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The site's API reference as its page's parts read it: the pages src/reference/pages.mjs works out from the model
// astro.config.mjs checked, and the markup of its names and sentences with this site's links.
import { getCollection } from 'astro:content';
import { commit, model } from 'virtual:ncode-docs/reference';
import { site } from 'virtual:ncode-docs/site';
import { escapeHtml } from '../../html.mjs';
import { siteAbsolute } from '../../links/base-links.mjs';
import { recordLink, textLinkHtml } from '../../links/decision-titles.mjs';
import { sourceUrl } from '../../links/source-links.mjs';
import { breakableHtml, referenceMarkup } from '../../reference/markup.mjs';
import { referencePages } from '../../reference/pages.mjs';
import { sitePath } from '../text';

export const { pages, types, members } = referencePages(model);

const records = recordLink(site.repository.url);

/** Each page's title, by its address from the site's root: the site's own, and the reference's. */
const titles = new Map<string, string>([
  ...(await getCollection('docs')).map((page): [string, string] => [
    page.id === 'index' ? '/' : `/${page.id}/`,
    page.data.title,
  ]),
  ...pages.map((page): [string, string] => [page.path, page.name]),
]);
/** The words of a link its author gave none: the title of the site's page it leads to, or its address. */
export const titleOf = (href: string): string => titles.get(href.split(/[?#]/)[0]) ?? href;

/** The page on learn.microsoft.com of each .NET type and member the model names, by documentation ID. */
const learnPages = new Map<string, string>(
  (model.links ?? []).map(({ id, href }: { id: string; href: string }) => [id, href]),
);

export const markup = referenceMarkup({
  entryPage: (id: string) => {
    const path = types.get(id)?.path ?? members.get(id);
    return path && sitePath(path);
  },
  learnPage: (id: string) => learnPages.get(id),
  link: ({ href, text, whole }) =>
    textLinkHtml({
      pattern: records,
      root: site.root,
      href,
      target: escapeHtml(siteAbsolute(href) ? sitePath(href) : href),
      text: text ?? breakableHtml(titleOf(href)),
      whole,
      where: `The link ${href} of the library's documentation`,
    }),
});

/** The address of an entry's declaration on GitHub, its lines marked. */
export const sourceOf = ({ file, firstLine, lastLine }: { file: string; firstLine: number; lastLine: number }) =>
  sourceUrl({ repository: site.repository, commit }, file, { first: firstLine, last: lastLine });
/** The address of a file of the library on GitHub. */
export const fileOnGitHub = (file: string) => sourceUrl({ repository: site.repository, commit }, file);

/** The page of a package on nuget.org. */
export const packagePage = (name: string) => `https://www.nuget.org/packages/${encodeURIComponent(name)}`;
