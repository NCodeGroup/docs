// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A code block in the `mermaid` language is drawn when the site is built, as an SVG written into the page
// (ADR-1058): the page ships no script and does not move as it loads, and a diagram Mermaid cannot read stops the
// build, naming its page and line. Mermaid draws in Node.js, without a browser, and measures its text with tables of
// its own sans-serif's widths, so the diagram keeps that typeface. Its colours are the CSS variables Mermaid names
// --mermaid-*, which src/styles/theme.css sets from the brand's tokens, so it follows the page's light or dark theme.
// It stands in a figure with the text it was written in, which a screen reader reads as its description and anyone
// can open, and it scrolls sideways inside that figure when the column is too narrow for it (CONTRACT.md, section 6).
// This Sätteri hast plugin replaces the block's <pre> before Expressive Code, which Starlight runs after it, sees it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mermaid from 'mermaid';

/** The language of a code block that holds a diagram. */
export const DIAGRAM_LANGUAGE = 'mermaid';

/**
 * Mermaid's base theme: in it, every colour of a sequence diagram and a flowchart is a --mermaid-* variable, which
 * theme.css sets. A palette it draws a series from, such as a timeline's sections, is a set of literal colours, each
 * fill with a text colour of its own.
 */
const CONFIG = { theme: 'base' };

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text) => text.replace(/[&<>"]/g, (character) => ESCAPES[character]);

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
 * page, and leaves an MDX page whole. A file that cannot be read counts none, so a message counts from the text.
 * @param {URL} fileURL The page's file.
 * @param {string} text The text the plugin reads.
 */
function linesBefore(fileURL, text) {
  let file;
  try {
    file = readFileSync(fileURL, 'utf8');
  } catch {
    return 0;
  }
  const at = file.indexOf(text);
  return at < 0 ? 0 : file.slice(0, at).split('\n').length - 1;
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
        // The line of the block's opening fence in the page's file: the diagram starts on the next one.
        const fence = (pre.position?.start.line ?? 1) + (fileURL ? linesBefore(fileURL, ctx.source) : 0);
        const source = ctx.textContent(code).replace(/\n$/, '');
        let html;
        try {
          html = await drawDiagram(source, `diagram-${fence}`);
        } catch (error) {
          const page = fileURL ? describePage(fileURLToPath(fileURL)) : 'a page';
          const line = fence + (Number.isInteger(error?.line) ? error.line : 1);
          const reason = String(error?.shortMessage ?? error?.message ?? error).split('\n')[0];
          throw new Error(`${page}:${line}: Mermaid cannot draw this diagram: ${reason}`);
        }
        ctx.replaceNode(pre, { type: 'raw', value: html });
      },
    },
  });
}
