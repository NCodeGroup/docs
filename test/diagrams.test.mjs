// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A mermaid code block is drawn as an SVG when the site is built, and one Mermaid cannot read stops the build (ADR-1058).
// A diagram is laid out to fit the content column and a phone (ADR-1059).
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import mermaid from 'mermaid';
import { diagramsPlugin, drawDiagram } from '../src/diagrams/mermaid.mjs';
import { failingBuild, page } from './helpers.mjs';

describe('a diagram drawn for a page', () => {
  it('draws a diagram as an SVG in a figure that holds its text', async () => {
    const html = await drawDiagram('flowchart LR\n    A["<Rent> & use"] --> B', 'diagram-5');
    assert.match(html, /^<figure class="ncode-diagram"><div class="ncode-diagram-drawing[^"]*"><svg /);
    assert.match(html, /<svg aria-label="Diagram" aria-describedby="diagram-5-text" [^>]*\bid="diagram-5"/);
    assert.match(
      html,
      /<pre id="diagram-5-text">flowchart LR\n {4}A\[&quot;&lt;Rent&gt; &amp; use&quot;\] --&gt; B<\/pre><\/details><\/figure>$/,
    );
    assert.doesNotMatch(html, /<script/);
  });

  it("sets a diagram's text in the brand's sans-serif, measured with the brand's widths", async () => {
    const source = 'flowchart LR\n    A["Rent a vault"] --> B["Dispose of it"]';
    const html = await drawDiagram(source, 'diagram-7');
    assert.match(html, /--_ff:var\(--mermaid-fontFamily,&quot;Instrument Sans Variable&quot;/);
    // Without the brand's table, Mermaid measures the same family with its own widths and draws other boxes.
    const { svg } = await mermaid.render('diagram-8', source, {
      config: { theme: 'base', fontFamily: '"Instrument Sans Variable", sans-serif' },
    });
    const box = (markup) => markup.match(/<rect [^>]*height="([\d.]+)"/)[1];
    assert.notEqual(box(html), box(svg));
  });

  it("keeps the title and the description a diagram's author gives it", async () => {
    const html = await drawDiagram(
      'sequenceDiagram\n    accTitle: Renting a vault\n    accDescr: The caller rents a vault.\n    Caller->>Vault: Rent',
      'diagram-9',
    );
    assert.doesNotMatch(html, /aria-label="Diagram"/);
    assert.match(html, /<svg [^>]*aria-labelledby="diagram-9-title" aria-describedby="diagram-9-desc"/);
    assert.match(html, /<title id="diagram-9-title">Renting a vault<\/title>/);
  });

  it('rejects a diagram Mermaid cannot read, with the line of the diagram it stopped at', async () => {
    await assert.rejects(drawDiagram('sequenceDiagram\n    Caller->>Vault Rent', 'diagram-1'), (error) => {
      assert.equal(error.line, 2);
      return true;
    });
  });
});

/**
 * Runs the plugin on one `mermaid` block, as Sätteri hands it the block's <pre>, on line 3 of the text it reads.
 * @param {string} source The diagram.
 * @param {{ fileURL?: URL, text?: string }} [page] The page's file, and the text the plugin reads from it.
 */
function visitDiagram(source, { fileURL, text = '' } = {}) {
  const code = {
    type: 'element',
    tagName: 'code',
    properties: { className: ['language-mermaid'] },
    children: [{ type: 'text', value: `${source}\n` }],
  };
  const pre = { type: 'element', tagName: 'pre', properties: {}, children: [code], position: { start: { line: 3 } } };
  const ctx = { source: text, textContent: (node) => node.children[0].value, replaceNode: () => {} };
  return diagramsPlugin()({ fileURL }).element.visit(pre, ctx);
}

/** The drawings of a diagram: the class that says which column shows each, its width, and its lines of text. */
async function drawings(source) {
  const html = await drawDiagram(source, 'diagram-3');
  return html
    .split('<div class="ncode-diagram-drawing')
    .slice(1)
    .map((markup) => {
      const [, width, height] = markup.match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/).map(Number);
      return { shown: markup.match(/^ ?([\w-]*)"/)[1], markup, width, height };
    });
}

describe('a diagram laid out to fit', () => {
  /** A flowchart whose parts follow one another. */
  const chain = (direction, length) =>
    `flowchart ${direction}\n    ${Array.from({ length }, (_, index) => `N${index}["Take the next buffer"]`).join(' --> ')}`;

  it('draws a small diagram once, as Mermaid lays it out', async () => {
    const source = 'flowchart TB\n    A --> B';
    const [drawing, ...others] = await drawings(source);
    assert.deepEqual([drawing.shown, others], ['', []]);
    const { width } = await mermaid.render('diagram-4', source, { config: { theme: 'base' } });
    assert.equal(drawing.width, width);
  });

  it('keeps the direction its author wrote where a closer layout fits', async () => {
    const [column, phone] = await drawings(chain('LR', 4));
    assert.ok(column.width <= 800 && column.width > column.height, `${column.width}x${column.height}`);
    assert.ok(phone.width <= 400 && phone.height > phone.width, `${phone.width}x${phone.height}`);
  });

  it('draws a wide diagram for the column and again for a phone, which the search leaves out', async () => {
    const source = [
      'sequenceDiagram',
      '    participant A as End user',
      '    participant B as Sign-in surface',
      '    participant C as Local-account seam',
      '    participant D as Coordination',
      '    participant E as Mail queue',
      '    A->>B: Forgot your password, with a username',
      "    B->>C: Store the code's hash under a new flow handle",
      '    C->>D: Spend the code, in at most five guesses',
      "    D->>E: Queue the code for an enabled account's verified address",
    ].join('\n');
    const [column, phone] = await drawings(source);
    assert.deepEqual([column.shown, phone.shown], ['ncode-diagram-column', 'ncode-diagram-phone']);
    assert.ok(column.width <= 800, `${column.width} px for the column`);
    assert.ok(phone.width <= 400, `${phone.width} px for a phone`);
    assert.doesNotMatch(column.markup + phone.markup, /data-scrolls/);
    assert.doesNotMatch(column.markup, /data-pagefind-ignore/);
    assert.match(phone.markup, /data-pagefind-ignore="all"/);
    assert.match(column.markup, / id="diagram-3"/);
    assert.match(phone.markup, / id="diagram-3-phone"/);
    // An actor's name as long as a phone's column for it stays whole.
    for (const { markup } of [column, phone]) assert.match(markup, />Coordination</);
  });

  it('lays out from top to bottom a flowchart too long to run from side to side', async () => {
    for (const direction of ['LR', 'RL']) {
      for (const { width, height } of await drawings(chain(direction, 9)))
        assert.ok(height > width, `${width}x${height}`);
    }
  });

  it('lays out from top to bottom a timeline too long to run from side to side', async () => {
    const periods = ['Created', 'Activates', 'Retires', 'Expires', 'Removed'].map((name) => `    ${name} : Happens`);
    const [column] = await drawings(['timeline', ...periods].join('\n'));
    assert.ok(column.width <= 800 && column.height > 400, `${column.width}x${column.height}`);
  });

  it("marks a phone's drawing alone as one that scrolls when a diagram that fits the column has no narrower layout", async () => {
    const [column, phone] = await drawings('pie\n    "Access": 3\n    "Refresh": 2');
    assert.ok(column.width > 400 && column.width <= 800, `${column.width} px`);
    assert.equal(phone.width, column.width);
    assert.doesNotMatch(column.markup, /data-scrolls/);
    assert.match(phone.markup, /data-scrolls/);
  });

  it('takes a part named as a direction for no direction', async () => {
    const parts = chain('LR', 9).split('\n')[1];
    const source = `graph\n    LR["Start"] --> Done\n    subgraph Steps\n    direction LR\n${parts}\n    end`;
    for (const { markup } of await drawings(source)) assert.match(markup, / data-id="LR"/);
  });

  it('draws a Gantt chart at the width it has', async () => {
    const source = 'gantt\n    dateFormat YYYY-MM-DD\n    section Keys\n    Publish: 2026-01-01, 2d\n    Sign: 90d';
    assert.deepEqual(
      (await drawings(source)).map(({ width }) => width),
      [800, 400],
    );
  });

  it('marks a diagram that no layout makes narrow enough as one that scrolls', async () => {
    const wide = Array.from({ length: 14 }, (_, index) => `    Root --> Node${index}["Unbreakable${index}"]`);
    const [drawing, ...others] = await drawings(['flowchart TB', ...wide].join('\n'));
    assert.match(drawing.markup, / data-scrolls style="--ncode-diagram-width: [\d.]+px">/);
    assert.deepEqual(others, []);
  });
});

describe('a diagram Mermaid cannot read stops the build', () => {
  it('names the line of a Markdown page, counted from the top of its file', () => {
    const output = failingBuild('broken-diagram-md', (library) => {
      writeFileSync(
        join(library, 'docs/site/guides/broken.md'),
        page('```mermaid\nsequenceDiagram\n    A->>B hello\n```'),
      );
    });
    assert.match(output, /docs\/site\/guides\/broken\.md:7: Mermaid cannot draw this diagram: Expected a message text/);
  });

  it('names the line of an MDX page', () => {
    const output = failingBuild('broken-diagram-mdx', (library) => {
      writeFileSync(
        join(library, 'docs/site/concepts/broken.mdx'),
        page('```mermaid\nflowchart LR\n    A --> B\n    B -->\n```'),
      );
    });
    assert.match(output, /docs\/site\/concepts\/broken\.mdx:8: Mermaid cannot draw this diagram: /);
  });

  it("keeps Mermaid's error as the cause of the build's", async () => {
    await assert.rejects(visitDiagram('sequenceDiagram\n    A->>B hello'), (error) => {
      assert.match(error.message, /^a page:5: Mermaid cannot draw this diagram: Expected a message text/);
      assert.equal(error.cause?.line, 2);
      return true;
    });
  });

  it('names the line of a Markdown page saved with CRLF line endings', () => {
    const output = failingBuild('broken-diagram-crlf', (library) => {
      writeFileSync(
        join(library, 'docs/site/guides/broken.md'),
        page('```mermaid\nsequenceDiagram\n    A->>B hello\n```').replaceAll('\n', '\r\n'),
      );
    });
    assert.match(output, /docs\/site\/guides\/broken\.md:7: Mermaid cannot draw this diagram: Expected a message text/);
  });

  it('names the page without a line when its file cannot be read or does not hold its text', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'ncode-diagram-'));
    try {
      const other = join(folder, 'other.md');
      writeFileSync(other, '# Another text\n');
      for (const file of [other, join(folder, 'missing.md')]) {
        await assert.rejects(
          visitDiagram('sequenceDiagram\n    A->>B hello', { fileURL: pathToFileURL(file), text: '```mermaid\n' }),
          (error) => {
            const message = `${file}: line 2 of a diagram: Mermaid cannot draw this diagram: `;
            assert.ok(error.message.startsWith(message), error.message);
            return true;
          },
        );
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
