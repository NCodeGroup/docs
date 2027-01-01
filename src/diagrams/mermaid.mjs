// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A code block in the `mermaid` language is drawn when the site is built, as an SVG written into the page
// (ADR-1058): the page ships no script and does not move as it loads, and a diagram Mermaid cannot read stops the
// build, naming its page and line. Mermaid draws in Node.js, without a browser, and measures its text with a table of
// the widths of the brand's sans-serif, which `mermaid font-table` makes from the brand's font file, so the diagram's
// text is the page's and still fits the boxes drawn for it. Its typeface and its colours are the CSS variables
// Mermaid names --mermaid-*, which src/styles/theme.css sets from the brand's tokens, so it follows the page's light
// or dark theme.
// It stands in a figure with the text it was written in, which a screen reader reads as its description and anyone
// can open, and it scrolls sideways inside that figure when the column is too narrow for it (CONTRACT.md, section 6).
// This Sätteri hast plugin replaces the block's <pre> before Expressive Code, which Starlight runs after it, sees it.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mermaid from 'mermaid';
import { escapeHtml } from '../html.mjs';

/** The language of a code block that holds a diagram. */
export const DIAGRAM_LANGUAGE = 'mermaid';

/** The brand's sans-serif, the first family of --nc-font-sans, whose widths the table below holds. */
const FONT_FAMILY = '"Instrument Sans Variable", "Instrument Sans", sans-serif';

/** The brand's font file that vendor/brand/css/fonts.css loads for upright Latin text. */
const FONT_FILE = fileURLToPath(
  new URL('../../vendor/brand/fonts/instrument-sans-latin-wdth-normal.woff2', import.meta.url),
);

/**
 * Mermaid's table of the widths of the brand's sans-serif, at its regular and its bold weight and its full width,
 * which `mermaid font-table` makes from the brand's font file as the build loads this module, so it never drifts from
 * the font the page loads. A character the file lacks is measured as its mean a-z width.
 */
function brandFontTable() {
  const require = createRequire(import.meta.url);
  const manifest = require.resolve('mermaid/package.json');
  const cli = join(dirname(manifest), JSON.parse(readFileSync(manifest, 'utf8')).bin.mermaid);
  const args = [cli, 'font-table', FONT_FILE, '--family', 'Instrument Sans Variable', '--alias', 'Instrument Sans'];
  // The package's exports hold no function that makes a table, only its `mermaid font-table` command, so the module
  // runs that command once as it loads, in a child process, and every build takes that cost rather than read a
  // committed copy of the table that drifts from the font. A command that hangs is stopped at the time limit, and one
  // that fails stops the build, naming the font file.
  try {
    const table = execFileSync(process.execPath, [...args, '--weight', '400,700'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000,
    });
    return JSON.parse(table);
  } catch (error) {
    throw new Error(`mermaid font-table cannot make the table of the widths of ${FONT_FILE}: ${error.message}`, {
      cause: error,
    });
  }
}

/**
 * Mermaid's base theme: in it, every colour of a sequence diagram and a flowchart is a --mermaid-* variable, which
 * theme.css sets. A palette it draws a series from, such as a timeline's sections, is a set of literal colours, each
 * fill with a text colour of its own. Its text is set in the brand's sans-serif and measured with the table of its
 * widths; on the page, theme.css sets --mermaid-fontFamily to the brand's stack, whose first family is the same.
 */
const CONFIG = { theme: 'base', fontFamily: FONT_FAMILY, fontTables: [brandFontTable()] };

/**
 * Draws one diagram into the markup a page holds in its place.
 * @param {string} source The diagram, in Mermaid's language.
 * @param {string} id The SVG's id, unique on its page.
 * @returns {Promise<string>} A figure that holds the SVG and the diagram's text. Rejects with Mermaid's error when it
 *   cannot read the diagram, whose `line` is the line of the diagram it names.
 */
export async function drawDiagram(source, id) {
  const { svg, width } = await mermaid.render(id, source, { config: CONFIG });
  const tag = svg.slice(0, svg.indexOf('>'));
  // accTitle and accDescr give the SVG a title and a description of the author's; without them, it is named a
  // diagram and described by its text.
  const name = /\saria-labelledby="/.test(tag) ? '' : ' aria-label="Diagram"';
  const described = /\saria-describedby="/.test(tag) ? '' : ` aria-describedby="${id}-text"`;
  return [
    `<figure class="ncode-diagram" data-scrolls style="--ncode-diagram-width: ${width}px">`,
    `<svg${name}${described}${svg.slice('<svg'.length)}`,
    '<details class="ncode-diagram-text"><summary>The diagram as text</summary>',
    `<pre id="${id}-text">${escapeHtml(source)}</pre></details></figure>`,
  ].join('');
}

/**
 * How many lines of a page's file come before the text the plugin reads: Astro takes the frontmatter off a Markdown
 * page, and blanks an MDX page's with spaces, keeping its line breaks, so an MDX page's text is as long as its file
 * and its lines are the file's. Astro hands the text with the file's own line endings, so a page saved with CRLF
 * counts as one saved with LF. A file that cannot be read, or that holds the text in neither way, gives no count,
 * and a message then names the page without a line of it, rather than a line that is wrong.
 * @param {URL} fileURL The page's file.
 * @param {string} text The text the plugin reads.
 * @returns {number | undefined}
 */
function linesBefore(fileURL, text) {
  let file;
  try {
    file = readFileSync(fileURL, 'utf8');
  } catch {
    return undefined;
  }
  const at = file.indexOf(text);
  if (at >= 0) return file.slice(0, at).split('\n').length - 1;
  return text.length === file.length && file.endsWith(text.trimStart()) ? 0 : undefined;
}

/**
 * For `satteri({ hastPlugins: [diagramsPlugin({ describePage })] })`: draws each `mermaid` code block of a page.
 * @param {object} [options]
 * @param {(file: string) => string} [options.describePage] Names a page file in an error message.
 */
export function diagramsPlugin({ describePage = (file) => file } = {}) {
  return ({ fileURL }) => ({
    name: 'ncode-diagrams',
    element: {
      filter: ['pre'],
      async visit(pre, ctx) {
        const code = (pre.children ?? []).find((child) => child.type === 'element' && child.tagName === 'code');
        if (!code?.properties?.className?.includes(`language-${DIAGRAM_LANGUAGE}`)) return;
        // The line of the block's opening fence in the page's file, when known: the diagram starts on the next one.
        const before = fileURL ? linesBefore(fileURL, ctx.source) : 0;
        const fence = (pre.position?.start.line ?? 1) + (before ?? 0);
        const source = ctx.textContent(code).replace(/\n$/, '');
        let html;
        try {
          html = await drawDiagram(source, `diagram-${fence}`);
        } catch (error) {
          const page = fileURL ? describePage(fileURLToPath(fileURL)) : 'a page';
          const at = Number.isInteger(error?.line) ? error.line : 1;
          const where = before === undefined ? `${page}: line ${at} of a diagram` : `${page}:${fence + at}`;
          const reason = String(error?.shortMessage ?? error?.message ?? error).split('\n')[0];
          // Mermaid's own error, with its stack and the position it read, stays on the build's as its cause.
          throw new Error(`${where}: Mermaid cannot draw this diagram: ${reason}`, { cause: error });
        }
        ctx.replaceNode(pre, { type: 'raw', value: html });
      },
    },
  });
}
