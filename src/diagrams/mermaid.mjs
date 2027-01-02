// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A code block in the `mermaid` language is drawn when the site is built, as an SVG written into the page
// (ADR-1058): the page ships no script and does not move as it loads, and a diagram Mermaid cannot read stops the
// build, naming its page and line. Mermaid draws in Node.js, without a browser, and measures its text with a table of
// the widths of the brand's sans-serif, which `mermaid font-table` makes from the brand's font file, so the diagram's
// text is the page's and still fits the boxes drawn for it. Its typeface and its colours are the CSS variables
// Mermaid names --mermaid-*, which src/styles/theme.css sets from the brand's tokens, so it follows the page's light
// or dark theme.
// It is laid out to fit: the build draws it once for the content column and, when that drawing is too wide for a
// phone, once more for a phone, each with the roomiest layout that fits, and theme.css shows the one the column has
// room for (CONTRACT.md, section 6). It stands in a figure with the text it was written in, which a screen reader
// reads as its description and anyone can open.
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
 * The widths, in pixels, a diagram is drawn to fit: the content column's and a phone's. The column is 688 px wide at
 * the narrowest window that has the navigation beside it and a phone's is 350 px, so a drawing that fits is shown at
 * more than four fifths of its size on both, and its text is still read.
 */
const COLUMN_WIDTH = 800;
const PHONE_WIDTH = 400;

/**
 * The layouts a diagram is tried in, from the roomiest to the tightest: Mermaid's own, then ones with less room
 * between the parts and with labels and messages wrapped to narrower lines. Mermaid reads from each the section of the
 * type it draws. Only the last two set a sequence diagram's text smaller, since its actors can't stand closer
 * otherwise.
 */
const LAYOUTS = [
  {},
  layout({
    graph: { nodeSpacing: 40, rankSpacing: 44 },
    box: { minNodeWidth: 0 },
    sequence: { width: 140, actorMargin: 30, diagramMarginX: 10 },
  }),
  layout({
    graph: { nodeSpacing: 30, rankSpacing: 36 },
    box: { minNodeWidth: 0, wrappingWidth: 140 },
    flowchart: { diagramPadding: 4 },
    sequence: { width: 120, actorMargin: 20, diagramMarginX: 8 },
  }),
  layout({
    graph: { nodeSpacing: 20, rankSpacing: 30 },
    box: { minNodeWidth: 0, wrappingWidth: 100 },
    flowchart: { diagramPadding: 2, padding: 10 },
    sequence: { width: 100, actorMargin: 8, diagramMarginX: 4, ...sequenceText(14, 14) },
  }),
  layout({
    graph: { nodeSpacing: 14, rankSpacing: 26 },
    box: { minNodeWidth: 0, wrappingWidth: 84 },
    flowchart: { diagramPadding: 2, padding: 6 },
    sequence: { width: 78, actorMargin: 2, diagramMarginX: 1, wrapPadding: 1, ...sequenceText(13, 12) },
  }),
];

/** One layout as Mermaid's config: `graph` and `box` are options that several diagram types name alike. */
function layout({ graph, box, flowchart = {}, sequence }) {
  return {
    flowchart: { ...graph, ...box, ...flowchart },
    state: { ...graph, ...box },
    class: graph,
    er: graph,
    sequence: { wrap: true, ...sequence },
    timeline: { leftMargin: 10 },
  };
}

/** The sizes of a sequence diagram's text, in pixels: its messages and notes, and its actors' names. */
function sequenceText(message, actor) {
  return { messageFontSize: message, noteFontSize: message, actorFontSize: actor };
}

/**
 * The diagram with what its author laid out from side to side laid out from top to bottom, line for line: a flowchart
 * or a timeline by its first line, and each `direction` inside a diagram.
 * @param {string} source
 */
function turned(source) {
  const type = mermaid.detectType(source);
  let text = source.replace(/^([ \t]*direction[ \t]+)(?:LR|RL)(?=[ \t]*$)/gm, '$1TB');
  if (type.startsWith('flowchart')) text = text.replace(/^([ \t]*(?:flowchart|graph)[\w-]*[ \t]+)(?:LR|RL)\b/m, '$1TB');
  if (type.startsWith('timeline')) text = text.replace(/^([ \t]*timeline)(?:[ \t]+LR)?(?=[ \t]*$)/m, '$1 TD');
  return text;
}

/**
 * Whether a drawing breaks a word across two lines, as Mermaid does with one wider than its box: a run of letters in
 * the drawing that the diagram's text doesn't hold whole. A break at a hyphen is no broken word.
 * @param {string} svg
 * @param {string} source
 */
function breaksWord(svg, source) {
  const runs = (text) => text.match(/\p{L}{2,}/gu) ?? [];
  const whole = new Set(runs(source));
  const drawn = svg.replace(/<(title|desc|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]*>|&[#\w]+;/g, ' ');
  return runs(drawn).some((run) => !whole.has(run));
}

/**
 * Draws a diagram to fit a width: in the roomiest layout that fits and breaks no word, its author's direction before
 * the turned one. When none does, a layout that fits comes before one that breaks no word, and the narrowest drawing is
 * what is left. The first drawing is Mermaid's own of the text as written, so an error names a line of that text.
 * @param {string} source
 * @param {string} id
 * @param {number} fit
 * @returns {Promise<{ svg: string, width: number }>}
 */
async function drawToFit(source, id, fit) {
  let fitting;
  let narrowest;
  for (const text of new Set([source, turned(source)])) {
    for (const config of LAYOUTS) {
      // A Gantt chart has no width of its own: it is drawn at the one it is given.
      const drawing = await mermaid.render(id, text, {
        config: { ...CONFIG, ...config, gantt: { useWidth: fit } },
      });
      const fits = drawing.width <= fit;
      if (fits && !breaksWord(drawing.svg, source)) return drawing;
      if (fits) fitting ??= drawing;
      if (!narrowest || drawing.width < narrowest.width) narrowest = drawing;
    }
  }
  return fitting ?? narrowest;
}

/**
 * The markup of one drawing. One that fits the width it was drawn for always fits the page; a wider one may have to
 * scroll, and only it is marked `data-scrolls`, so the layout check fails any other that does.
 * @param {{ svg: string, width: number }} drawing
 * @param {{ textId: string, fit: number, place?: 'column' | 'phone' }} options The id of the diagram's text, the
 *   width the drawing was to fit, and the place that shows this one of two drawings.
 */
function drawingMarkup({ svg, width }, { textId, fit, place }) {
  const tag = svg.slice(0, svg.indexOf('>'));
  // accTitle and accDescr give the SVG a title and a description of the author's; without them, it is named a
  // diagram and described by its text.
  const label = /\saria-labelledby="/.test(tag) ? '' : ' aria-label="Diagram"';
  const described = /\saria-describedby="/.test(tag) ? '' : ` aria-describedby="${textId}"`;
  const scrolls = width > fit ? ` data-scrolls style="--ncode-diagram-width: ${width}px"` : '';
  const shown = place ? ` ncode-diagram-${place}` : '';
  // A phone's drawing says again what the column's says, so the site's search reads the column's alone.
  const ignored = place === 'phone' ? ' data-pagefind-ignore="all"' : '';
  const drawn = `<svg${label}${described}${svg.slice('<svg'.length)}`;
  return `<div class="ncode-diagram-drawing${shown}"${ignored}${scrolls}>${drawn}</div>`;
}

/**
 * Draws one diagram into the markup a page holds in its place.
 * @param {string} source The diagram, in Mermaid's language.
 * @param {string} id The SVG's id, unique on its page.
 * @returns {Promise<string>} A figure that holds the SVG, a second one for a phone when the first is too wide for it,
 *   and the diagram's text. Rejects with Mermaid's error when it cannot read the diagram, whose `line` is the line of
 *   the diagram it names.
 */
export async function drawDiagram(source, id) {
  const textId = `${id}-text`;
  const column = await drawToFit(source, id, COLUMN_WIDTH);
  const phone = column.width > PHONE_WIDTH ? await drawToFit(source, `${id}-phone`, PHONE_WIDTH) : column;
  // One drawing is enough where it fits a phone too, or where it fits neither and no layout is narrower. One that fits
  // the column alone is drawn twice even at one width, so only the phone's is marked as one that may scroll.
  const once = column.width <= PHONE_WIDTH || (column.width > COLUMN_WIDTH && phone.width >= column.width);
  const drawings = once
    ? [drawingMarkup(column, { textId, fit: COLUMN_WIDTH })]
    : [
        drawingMarkup(column, { textId, fit: COLUMN_WIDTH, place: 'column' }),
        drawingMarkup(phone, { textId, fit: PHONE_WIDTH, place: 'phone' }),
      ];
  return [
    '<figure class="ncode-diagram">',
    ...drawings,
    '<details class="ncode-diagram-text"><summary>The diagram as text</summary>',
    `<pre id="${textId}">${escapeHtml(source)}</pre></details></figure>`,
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
