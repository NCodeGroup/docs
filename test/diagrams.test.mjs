// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A mermaid code block is drawn as an SVG when the site is built, and one Mermaid cannot read stops the build (ADR-1058).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { drawDiagram } from '../src/diagrams/mermaid.mjs';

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
