// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A mermaid code block is drawn as an SVG when the site is built, and one Mermaid cannot read stops the build (ADR-1058).
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import mermaid from 'mermaid';
import { drawDiagram } from '../src/diagrams/mermaid.mjs';
import { failingBuild, page } from './helpers.mjs';

describe('a diagram drawn for a page', () => {
  it('draws a diagram as an SVG in a figure that holds its text', async () => {
    const html = await drawDiagram('flowchart LR\n    A["<Rent> & use"] --> B', 'diagram-5');
    assert.match(html, /^<figure class="ncode-diagram" data-scrolls style="--ncode-diagram-width: \d+(\.\d+)?px">/);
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
});
