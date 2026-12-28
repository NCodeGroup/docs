// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The layout check (ADR-1013): it loads each built page in a Chromium-based browser at a few widths and reports
// an element that leaves its content column or hides content sideways, a page that scrolls sideways (ADR-1053), an
// inline component marked data-inline that stands apart from its sentence (ADR-1018), a label of the navigation
// that takes more than one line (ADR-1034), and a label of the API reference's tree that takes more than one line or
// that its focused row does not show whole (ADR-1056).
// This file finds the browser, lists the pages to load, measures each page at each width and words the message.
import { existsSync, globSync } from 'node:fs';
import { join } from 'node:path';
import { listPages } from '../library.mjs';
import { REFERENCE_FOLDER } from '../reference/pages.mjs';
import { launchBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

/** The widths, in px, that each page is loaded at: a wide screen, a laptop, a tablet and two phones. */
export const WIDTHS = [1440, 1280, 1024, 390, 375];

/** The width, in px, from which the navigation is a rail beside the page (50rem), where each label fits on one line. */
const RAIL_WIDTH = 800;

/**
 * The room, in px, that a label of the navigation keeps past its text (ADR-1057). Browsers set the same text a few px
 * apart, such as the headless shell "pnpm run browser" installs and Google Chrome, so a label that just fits in one can
 * wrap in the other; ADR-1057 gives the margin and why.
 */
export const LABEL_SPARE = 8;

/**
 * The browser to check with: DOCS_BROWSER, else CHROME_BIN (GitHub's Ubuntu images set it to Google Chrome), else
 * the browser that "pnpm run browser" installs, which playwright-core names when it is installed.
 * @param {Record<string, string | undefined>} [environment]
 * @returns {Promise<string>} The path or command of the browser.
 * @throws {Error} When none is named and none is installed.
 */
export async function findBrowser(environment = process.env) {
  if (environment.DOCS_BROWSER) return environment.DOCS_BROWSER;
  if (environment.CHROME_BIN) return environment.CHROME_BIN;
  try {
    const { chromium } = await import('playwright-core');
    const server = await chromium.launchServer();
    const executable = server.process().spawnfile;
    await server.close();
    return executable;
  } catch (error) {
    throw new Error(
      `No browser to check the layout with (${String(error?.message ?? error).split('\n')[0]}): name a Chromium-based browser, such as Google Chrome or Microsoft Edge, with --browser or DOCS_BROWSER, or run "pnpm run browser" in the toolchain.`,
    );
  }
}

/**
 * The built pages of a library, as the folder `out` holds them: its own, then those of its API reference, which has
 * no file in the library. A page that was not built is left out.
 * @param {{ contentPath: string, contentDirectory: string }} library
 * @param {string} out The folder of the built site.
 * @returns {{ name: string, path: string }[]} `name` is the page as its author knows it, which for a page of
 *   the reference is its address, and `path` is its URL path under the site's base, `''` for the landing page, else
 *   with a final `/`.
 */
export function sitePages(library, out) {
  const pages = [];
  for (const page of listPages(library)) {
    const path = page.slug === 'index' ? '' : `${page.slug.replace(/\/index$/, '')}/`;
    if (!existsSync(join(out, ...path.split('/').filter(Boolean), 'index.html'))) continue;
    pages.push({ name: `${library.contentPath}/${page.path}`, path });
  }
  const own = new Set(pages.map((page) => page.path));
  const built = globSync(`${REFERENCE_FOLDER}/**/index.html`, { cwd: out }).map((file) =>
    file.replaceAll('\\', '/').slice(0, -'index.html'.length),
  );
  for (const path of built.sort()) {
    if (!own.has(path)) pages.push({ name: `/${path}`, path });
  }
  return pages;
}

/**
 * The HTML files of a built site: `build` counts them as its pages, and `check` names those it does not load, such as
 * the not-found page, so the two counts add up.
 * @param {string} out The folder of the built site.
 * @returns {string[]} Their paths under it, with forward slashes, sorted.
 */
export function htmlFiles(out) {
  return globSync('**/*.html', { cwd: out })
    .map((file) => file.replaceAll('\\', '/'))
    .sort();
}

// This function runs in the page, not in Node: the browser takes its source text, so it uses only browser globals.
function measure(inline) {
  const found = [];
  // The elements reported for leaving their column.
  const outside = [];
  const headings = [...document.querySelectorAll('main :is(h1, h2, h3, h4, h5, h6)')];
  const describe = (element) =>
    element.localName +
    (element.id ? `#${element.id}` : '') +
    [...element.classList]
      .filter((name) => !name.startsWith('astro-'))
      .map((name) => `.${name}`)
      .join('');
  // A Markdown table has no id or class of its author's, so it is named by its first columns,
  // and it must fit (ADR-1015).
  const report = (element) => {
    if (!element.matches('.ncode-table')) return { element: describe(element), advice: '' };
    const columns = [...element.querySelectorAll(':scope > table > thead > tr:first-child > th')]
      .map((cell) => cell.textContent.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const named = [...columns.slice(0, 3), ...(columns.length > 3 ? ['…'] : [])].join(' | ');
    return {
      element: columns.length > 0 ? `Markdown table "${named}"` : 'Markdown table',
      advice: ': a Markdown table must fit the column, so lay it out as a card per entry or give it fewer columns',
    };
  };
  const under = (element) =>
    headings
      .filter((heading) => heading.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
      .at(-1)
      ?.textContent.trim();
  // A part of the API reference starts one bleed before the text, and on a phone it runs on to the window's edge
  // (src/styles/reference.css): its room, and that of all it holds, is that much wider than the column.
  const roomOf = (element, column) => {
    if (!element.matches('.sl-markdown-content > .wide:is(.refdecl, .reflist, .tableframe, .reflisting)'))
      return column;
    const probe = document.body.appendChild(document.createElement('div'));
    probe.style.cssText = 'position: absolute; width: var(--nc-bleed)';
    const bleed = probe.getBoundingClientRect().width;
    probe.remove();
    return { left: column.left - bleed, right: column.right + (matchMedia('(max-width: 40rem)').matches ? bleed : 0) };
  };
  const visit = (parent, outer) => {
    for (const element of parent.children) {
      const column = roomOf(element, outer);
      if (getComputedStyle(element).display === 'contents') {
        visit(element, column);
        continue;
      }
      const box = element.getBoundingClientRect();
      // Hidden, or kept for screen readers only.
      if (box.width <= 1 || box.height <= 1) continue;
      const past = Math.round(Math.max(box.right - column.right, column.left - box.left));
      const hidden = element.scrollWidth - element.clientWidth;
      if (past > 1) {
        outside.push(element);
        const { element: label, advice } = report(element);
        found.push({
          element: label,
          heading: under(element),
          problem: `extends ${past} px past the content column${advice}`,
        });
      } else if (element.matches('.expressive-code, [data-scrolls]')) {
        // It fits the column. Its content scrolls by design, so it is not measured (CONTRACT.md, section 7).
      } else if (getComputedStyle(element).overflowX !== 'visible' && hidden > 1) {
        const { element: label, advice } = report(element);
        found.push({
          element: label,
          heading: under(element),
          problem: `hides ${hidden} px of its content sideways${advice}`,
        });
      } else {
        visit(element, column);
      }
    }
  };
  for (const container of document.querySelectorAll('main .sl-container')) {
    visit(container, container.getBoundingClientRect());
  }
  // A word too wide for its box, such as a URL, leaves the box where it was and runs out of it, so no element above is
  // reported, and on a phone it runs past the window and the page scrolls sideways (ADR-1053). The page is reported
  // once, with the text that reaches farthest, unless an element reported above holds that text.
  const { scrollWidth, clientWidth } = document.documentElement;
  if (scrollWidth - clientWidth > 1) {
    const clipped = (element) => {
      for (let box = element; box && box !== document.body; box = box.parentElement) {
        if (getComputedStyle(box).overflowX !== 'visible') return true;
      }
      return false;
    };
    let farthest;
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(texts.currentNode);
      const { right } = range.getBoundingClientRect();
      const element = texts.currentNode.parentElement;
      if (right > (farthest?.right ?? clientWidth) && !clipped(element)) farthest = { element, right };
    }
    const sideways = `${scrollWidth - clientWidth} px sideways`;
    if (farthest && !outside.some((element) => element.contains(farthest.element))) {
      found.push({
        element: describe(farthest.element),
        heading: under(farthest.element),
        problem: `makes the page scroll ${sideways}: its text is wider than its box, so let a long word in it break, or shorten it`,
      });
    } else if (!farthest && outside.length === 0) {
      found.push({ element: 'the page', problem: `scrolls ${sideways}` });
    }
  }
  if (inline) {
    for (const element of document.querySelectorAll('main [data-inline]')) {
      // The marks before it on its line do not count, nor does white space: what is left is what it follows.
      let before = element.previousSibling;
      while (
        before &&
        (before.nodeType === Node.COMMENT_NODE ||
          (before.nodeType === Node.TEXT_NODE && before.textContent.trim() === '') ||
          (before.nodeType === Node.ELEMENT_NODE && before.matches('[data-inline]')))
      ) {
        before = before.previousSibling;
      }
      const alone = before
        ? before.nodeType === Node.ELEMENT_NODE && !getComputedStyle(before).display.startsWith('inline')
        : element.parentElement.matches('li, div, section');
      if (alone) {
        found.push({
          element: describe(element),
          heading: under(element),
          problem:
            'stands apart from the text it belongs to: write it on the line of its sentence, never on a line of its own or right after a block component',
        });
      }
    }
  }
  return found;
}

// This function runs in the page, not in Node: the browser takes its source text, so it uses only browser globals.
// Each label of the navigation that takes more than one line, or that would with `spare` px less room (ADR-1057), with
// its text, its number of lines and the href of its link, which a group's heading and a section's name have none of. A
// collapsed group is opened first, so the labels it holds are measured too. A label of the API reference's tree
// (ADR-1056) is marked `tree`: it fails when it takes more than one line too, and when it is cut and its row, focused,
// doesn't let all of it out, which marks it `cut`.
function measureSidebar(spare) {
  const sidebar = document.getElementById('starlight__sidebar');
  if (!sidebar) return [];
  for (const group of sidebar.querySelectorAll('details:not([open])')) group.open = true;
  const wrapped = [];
  // A box whose top is half a box's height or more from the top of every box before it starts a new line.
  const linesOf = (label) => {
    const range = document.createRange();
    range.selectNodeContents(label);
    const tops = [];
    for (const box of range.getClientRects()) {
      if (box.width < 1 || box.height < 1) continue;
      if (!tops.some((top) => Math.abs(top - box.top) < box.height / 2)) tops.push(box.top);
    }
    return tops.length;
  };
  const textOf = (label) => label.textContent.replace(/\s+/g, ' ').trim();
  for (const label of sidebar.querySelectorAll(
    'a > span:first-child, summary .group-label > .large, .ncode-section__name',
  )) {
    if (label.closest('.reftree')) continue;
    const lines = linesOf(label);
    // Padding at its end takes the room from its text, wherever the label stands.
    label.style.paddingInlineEnd = `${parseFloat(getComputedStyle(label).paddingInlineEnd) + spare}px`;
    const tight = linesOf(label) > 1;
    label.style.paddingInlineEnd = '';
    const href = label.closest('a')?.getAttribute('href') ?? undefined;
    if (lines > 1 || tight) wrapped.push({ label: textOf(label), lines, href });
  }
  const cut = (label) => label.scrollWidth > label.clientWidth + 1;
  for (const label of sidebar.querySelectorAll('.reftree__label')) {
    const lines = linesOf(label);
    if (lines > 1) {
      wrapped.push({ label: textOf(label), lines, tree: true });
    } else if (cut(label)) {
      label.parentElement.focus();
      if (cut(label)) wrapped.push({ label: textOf(label), tree: true, cut: true });
      label.parentElement.blur();
    }
  }
  return wrapped;
}

/**
 * Where a label of the navigation is set, and what shortens it (ADR-1057). A group's heading, a section's name, a link
 * and an entry with its own "label" are set in the site's configuration. A page that an entry names by its slug alone,
 * or that an autogenerated group lists, shows its frontmatter's sidebar.label, or else its title.
 * @param {{ configName: string, contentPath: string, contentDirectory: string, config: { sidebar: object[] } }} library
 *   What `resolveLibrary` returns.
 * @param {string} base The site's base path.
 * @param {string | undefined} href The href of the label's link; undefined for a group's heading or a section's name.
 * @returns {{ file: string, advice: string }} The file as its author knows it, and what to change there.
 */
export function labelOwner(library, base, href) {
  const inConfig = { file: library.configName, advice: 'give its entry a shorter "label"' };
  if (href === undefined) return { file: library.configName, advice: 'give its group a shorter "label"' };
  const entries = [];
  const walk = (items) => {
    for (const item of items) {
      entries.push(item);
      if (item.items) walk(item.items);
    }
  };
  walk(library.config.sidebar);
  const prefix = base.endsWith('/') ? base : `${base}/`;
  // A link entry is written from the site's root, while the rendered href has the base path in front of it.
  const own = href.startsWith(prefix) ? `/${href.slice(prefix.length)}` : href;
  const bare = (link) => link.replace(/\/$/, '');
  if (entries.some((entry) => typeof entry.link === 'string' && bare(entry.link) === bare(own))) return inConfig;
  if (!href.startsWith(prefix)) return inConfig;
  const slug = href.slice(prefix.length).replace(/\/$/, '') || 'index';
  if (entries.some((entry) => entry.slug === slug && entry.label !== undefined)) return inConfig;
  const page = listPages(library).find((candidate) => candidate.slug.replace(/\/index$/, '') === slug);
  if (!page) return inConfig;
  return {
    file: `${library.contentPath}/${page.path}`,
    advice: 'give the page a shorter "sidebar.label" in its frontmatter',
  };
}

/**
 * Loads each page at each width and measures it.
 * @param {object} options
 * @param {string} options.out The folder of the built site.
 * @param {string} options.base Its base path.
 * @param {{ name: string, path: string }[]} options.pages What `sitePages` lists.
 * @param {string} options.browser The browser's path.
 * @param {object} [options.library] What `resolveLibrary` returns, which `labelOwner` reads. Without it, a label of the
 *   navigation is named on the first page where it fails, with both of the settings that can shorten it.
 * @returns {Promise<{ page: string, width: number, element: string, heading?: string, problem: string }[]>}
 */
export async function checkLayout({ out, base, pages, browser, library }) {
  const site = await serve(out, base);
  let chrome;
  try {
    chrome = await launchBrowser(browser);
  } catch (error) {
    await site.close();
    throw error;
  }
  try {
    const page = await chrome.newPage({ origin: site.origin });
    const problems = [];
    // A label that fails is named once at each width, by the file that sets it.
    const named = new Set();
    const labels = `(${measureSidebar})(${LABEL_SPARE})`;
    for (const { name, path } of pages) {
      for (const width of WIDTHS) {
        await page.setWidth(width);
        await page.goto(`${site.origin}${base.replace(/\/$/, '')}/${path}`);
        // Stranding is structural, so an inline component is checked once per page, at the first width.
        const found = await page.evaluate(`document.fonts.ready.then(() => (${measure})(${width === WIDTHS[0]}))`);
        for (const problem of found) problems.push({ page: name, width, ...problem });
        if (width < RAIL_WIDTH) continue;
        for (const { label, lines, href, tree, cut } of await page.evaluate(labels)) {
          const element = `${tree ? 'reference' : 'sidebar'} label "${label}"`;
          if (named.has(`${width} ${element}`)) continue;
          named.add(`${width} ${element}`);
          if (tree) {
            problems.push({
              page: name,
              width,
              element,
              problem: cut
                ? "is cut, and its row does not show all of it when it has the focus: a label of the API reference's tree shows its whole name on hover and focus (ADR-1056)"
                : `takes ${lines} lines in the API reference's tree, where a label stays on one line (ADR-1056)`,
            });
            continue;
          }
          // Callers that expect no label problem pass no library; a label that fails there is named on its page with
          // both settings.
          const owner = library
            ? labelOwner(library, base, href)
            : {
                file: name,
                advice:
                  'give its entry a shorter "label" in site.config.json, or its page a shorter "sidebar.label" in its frontmatter',
              };
          const fails =
            lines > 1
              ? `takes ${lines} lines in the navigation`
              : `fits on one line with less than ${LABEL_SPARE} px to spare, so a browser that sets its text a few px wider wraps it`;
          problems.push({ page: owner.file, width, element, problem: `${fails}: ${owner.advice}` });
        }
      }
    }
    return problems;
  } finally {
    await chrome.close();
    await site.close();
  }
}

/**
 * The message for the problems the check found.
 * @param {{ page: string, width: number, element: string, heading?: string, problem: string }[]} problems
 * @returns {string}
 */
export function layoutMessage(problems) {
  const first =
    problems.length === 1 ? 'The layout check found a problem:' : `The layout check found ${problems.length} problems:`;
  const lines = problems.map(
    ({ page, width, element, heading, problem }) =>
      `  ${page} at ${width} px: ${element}${heading === undefined ? '' : `, under "${heading}"`}, ${problem}`,
  );
  const last = `Each element of a page fits its content column, about 43rem at 1280 px (CONTRACT.md, section 7): a Markdown table must fit it too, so give a wide one fewer columns or lay its data out as a card per entry, and mark a component that scrolls sideways by design with data-scrolls. A page never scrolls sideways, so a long word, such as a URL, breaks inside its box (section 8). Write an inline component marked data-inline on the line of the sentence it belongs to (section 7). Keep each sidebar label on one line with ${LABEL_SPARE} px to spare, since browsers set text a few px apart: give its entry a shorter "label" in site.config.json, or its page a shorter sidebar.label in its frontmatter (sections 2, 3 and 8). A label of the API reference's tree, which the toolchain draws, stays on one line and shows its whole name on hover and focus (section 8).`;
  return [first, ...lines, last].join('\n');
}
