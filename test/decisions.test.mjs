// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A link to one of the library's decision records shows the record's title, read from the library's repository.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { readRecordTitle, recordLink, textLinkHtml, titleHtml, titleNodes } from '../src/links/decision-titles.mjs';
import { build, copyOfFixture, failingBuild, page, work } from './helpers.mjs';

describe('a link to a decision record', () => {
  const pattern = recordLink('https://github.com/NCodeGroup/Fixture');

  it("is a record in the library's repository, on any branch or tag", () => {
    const match = pattern.exec(
      'https://github.com/NCodeGroup/Fixture/blob/v1.2.0/docs/decisions/1000-a-vault-is-pinned.md',
    );
    assert.deepEqual([match[1], match[2]], ['docs/decisions/1000-a-vault-is-pinned.md', '1000']);
    assert.ok(pattern.test('https://github.com/ncodegroup/fixture/blob/main/docs/decisions/1001-x.md'));
  });

  it('is no link to another repository, another folder, a fragment or a page of the site', () => {
    for (const href of [
      'https://github.com/NCodeGroup/Other/blob/main/docs/decisions/1000-x.md',
      'https://github.com/NCodeGroup/Fixture/blob/main/docs/designs/1000-x.md',
      'https://github.com/NCodeGroup/Fixture/blob/main/docs/decisions/1000-x.md#context',
      'https://github.com/NCodeGroup/Fixture/blob/main/docs/decisions/README.md',
      'https://github.com/NCodeGroup/Fixture/tree/main/docs/decisions/1000-x.md',
      '/reference/decisions/',
    ]) {
      assert.equal(pattern.test(href), false, href);
    }
  });
});

describe("a decision record's title", () => {
  const library = join(work, 'decisions', 'titles');
  rmSync(library, { recursive: true, force: true });
  mkdirSync(join(library, 'docs', 'decisions'), { recursive: true });
  const record = (name, text) => writeFileSync(join(library, 'docs', 'decisions', name), text);
  record('1000-a-vault-is-pinned.md', '# 1000. A vault is pinned\r\n\r\n- **Status:** Accepted\r\n');
  record('1001-no-heading.md', 'A vault is pinned\n');
  record('1002-another-number.md', '# 1003. A vault is pinned\n');
  const read = (name, number) => readRecordTitle(library, `docs/decisions/${name}`, number, 'docs/site/guides/x.mdx');

  it('is the text after its number on its first line', () => {
    assert.equal(read('1000-a-vault-is-pinned.md', '1000'), 'A vault is pinned');
  });

  it('stops the build for a record the library does not have, naming the page and the link', () => {
    assert.throws(
      () => read('1009-missing.md', '1009'),
      /^Error: docs\/site\/guides\/x\.mdx: the link ADR-1009 leads to docs\/decisions\/1009-missing\.md, which the library does not have\. Link a record in its docs\/decisions\/ folder\.$/,
    );
  });

  it('stops the build for a record whose first line is not its heading', () => {
    for (const [name, number] of [
      ['1001-no-heading.md', '1001'],
      ['1002-another-number.md', '1002'],
    ]) {
      assert.throws(
        () => read(name, number),
        new RegExp(
          `^Error: docs/site/guides/x\\.mdx: docs/decisions/${name.replace('.', '\\.')}, which the link ADR-${number} leads to, does not start with its heading, "# ${number}\\. <title>"\\.$`,
        ),
      );
    }
  });

  it('shows each code span as code, and an unpaired backtick as text', () => {
    assert.deepEqual(titleNodes('`Dispose` zeroes a `Vault`'), [
      { type: 'element', tagName: 'code', properties: {}, children: [{ type: 'text', value: 'Dispose' }] },
      { type: 'text', value: ' zeroes a ' },
      { type: 'element', tagName: 'code', properties: {}, children: [{ type: 'text', value: 'Vault' }] },
    ]);
    assert.deepEqual(titleNodes('A `half title'), [{ type: 'text', value: 'A `half title' }]);
    assert.deepEqual(titleNodes('A vault is pinned'), [{ type: 'text', value: 'A vault is pinned' }]);
  });
});

describe("a link in a component's text", () => {
  const library = join(work, 'decisions', 'text');
  rmSync(library, { recursive: true, force: true });
  mkdirSync(join(library, 'docs', 'decisions'), { recursive: true });
  writeFileSync(
    join(library, 'docs', 'decisions', '1000-dispose-zeroes-a-vault.md'),
    '# 1000. `Dispose` zeroes a <vault> & "copy"\n',
  );
  const pattern = recordLink('https://github.com/NCodeGroup/Fixture');
  const records = 'https://github.com/NCodeGroup/Fixture/blob/main/docs/decisions/';
  const record = `${records}1000-dispose-zeroes-a-vault.md`;
  const where = 'docs/site/_components/data/x.json, row "a"';
  const html = (href, text, whole) => textLinkHtml({ pattern, root: library, href, target: href, text, whole, where });

  it('reads ADR-<number>: <title> when it is all the text holds, with each code span as code', () => {
    assert.equal(
      html(record, 'ADR-1000', true),
      `<a href="${record}">ADR-1000: <code>Dispose</code> zeroes a &lt;vault&gt; &amp; &quot;copy&quot;</a>`,
    );
  });

  it('keeps its words in a sentence, with the title as the link title', () => {
    assert.equal(
      html(record, 'ADR-1000', false),
      `<a href="${record}" title="ADR-1000: Dispose zeroes a &lt;vault&gt; &amp; &quot;copy&quot;">ADR-1000</a>`,
    );
  });

  it('leaves a link with other words, or to another repository, as it was written', () => {
    assert.equal(html(record, 'the record', true), `<a href="${record}">the record</a>`);
    const other = 'https://github.com/NCodeGroup/Other/blob/main/docs/decisions/1000-dispose-zeroes-a-vault.md';
    assert.equal(html(other, 'ADR-1000', true), `<a href="${other}">ADR-1000</a>`);
  });

  it('shows a title with an unpaired backtick as text', () => {
    assert.equal(titleHtml('A `half <title>'), 'A `half &lt;title&gt;');
  });

  it('stops the build for a record the library does not have, naming the text and the link', () => {
    assert.throws(
      () => html(`${records}1009-missing.md`, 'ADR-1009', true),
      /^Error: docs\/site\/_components\/data\/x\.json, row "a": the link ADR-1009 leads to docs\/decisions\/1009-missing\.md, which the library does not have\./,
    );
  });

  it("stops the build for a link whose number is not its record's", () => {
    assert.throws(
      () => html(record, 'ADR-1001', false),
      /^Error: docs\/site\/_components\/data\/x\.json, row "a": the link ADR-1001 leads to docs\/decisions\/1000-dispose-zeroes-a-vault\.md, the record of ADR-1000\./,
    );
  });
});

describe("a link in a site's own component", () => {
  const records = 'https://github.com/NCodeGroup/Fixture/blob/main/docs/decisions/';
  const dispose = `${records}1001-dispose-zeroes-every-byte-of-a-vault.md`;
  // A component that marks its text up with `inline` and gives no `where`, as a site's own component does (ADR-1036),
  // and a page that draws it once for each text, written as a JavaScript string so a text can hold any white space.
  const drawCells = (library, texts) => {
    writeFileSync(
      join(library, 'docs', 'site', '_components', 'Cell.astro'),
      [
        '---',
        "import { inline } from '@ncodegroup/docs/components';",
        'const { text } = Astro.props;',
        '---',
        '<p set:html={inline(text)} />',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(library, 'docs', 'site', 'guides', 'cells.mdx'),
      [
        '---',
        'title: Cells',
        '---',
        '',
        "import Cell from '@site/components/Cell.astro';",
        '',
        ...texts.map((text) => `<Cell text={${JSON.stringify(text)}} />`),
        '',
      ].join('\n'),
    );
  };

  it('shows a record by its title, as its text when the link is all the text and as its title in a sentence', () => {
    const library = copyOfFixture('decisions-cells');
    drawCells(library, [`[ADR-1001](${dispose})`, `Zeroes it, as [ADR-1001](${dispose}) records.`]);
    const result = build('decisions-cells', { library });
    assert.equal(result.code, 0, result.output);
    const html = readFileSync(join(result.out, 'guides', 'cells', 'index.html'), 'utf8');
    assert.ok(html.includes(`<a href="${dispose}">ADR-1001: <code>Dispose</code> zeroes every byte of a vault</a>`));
    assert.ok(
      html.includes(
        `<a href="${dispose}" title="ADR-1001: Dispose zeroes every byte of a vault">ADR-1001</a> records.`,
      ),
    );
  });

  it('counts a link with white space around it as all the text holds', () => {
    // `inline` compares the text, trimmed, with the link (ADR-1036 rule 2), since a data file's text can be padded or
    // end in a line ending.
    const library = copyOfFixture('decisions-cells-padded');
    const link = `[ADR-1001](${dispose})`;
    const texts = [`  ${link}  `, `${link}\n`, `\t${link}\r\n`];
    drawCells(library, texts);
    const result = build('decisions-cells-padded', { library });
    assert.equal(result.code, 0, result.output);
    const html = readFileSync(join(result.out, 'guides', 'cells', 'index.html'), 'utf8');
    const whole = `<a href="${dispose}">ADR-1001: <code>Dispose</code> zeroes every byte of a vault</a>`;
    assert.equal(html.split(whole).length - 1, texts.length);
    assert.ok(!html.includes('title="ADR-1001:'));
  });

  it('stops the build for a record the library does not have, quoting the text when the component names none', () => {
    const output = failingBuild('decisions-cells-missing', (library) =>
      drawCells(library, [`[ADR-1009](${records}1009-missing.md)`]),
    );
    assert.ok(
      output.includes(
        `The text "[ADR-1009](${records}1009-missing.md)": the link ADR-1009 leads to docs/decisions/1009-missing.md, which the library does not have.`,
      ),
      output,
    );
  });
});

describe("the fixture's links to its decision records", () => {
  const result = build('decisions');
  const concept = () => readFileSync(join(result.out, 'concepts/how-sealing-works/index.html'), 'utf8');
  const records = 'https://github.com/NCodeGroup/Fixture/blob/main/docs/decisions/';

  it('builds', () => {
    assert.equal(result.code, 0, result.output);
  });

  it("show the record's title where the link is all its list item holds", () => {
    const html = concept();
    assert.ok(
      html.includes(
        `<a href="${records}1000-a-vault-is-pinned-so-no-stale-copy-of-its-secret-is-left-behind.md">ADR-1000: A vault is pinned, so no stale copy of its secret is left behind</a>`,
      ),
    );
    assert.ok(
      html.includes(
        `<a href="${records}1001-dispose-zeroes-every-byte-of-a-vault.md">ADR-1001: <code dir="auto">Dispose</code> zeroes every byte of a vault</a>`,
      ),
    );
  });

  it('keep their words in a sentence, with the title as the link title', () => {
    assert.ok(
      concept().includes(
        `<a href="${records}1000-a-vault-is-pinned-so-no-stale-copy-of-its-secret-is-left-behind.md" title="ADR-1000: A vault is pinned, so no stale copy of its secret is left behind">ADR-1000</a>`,
      ),
    );
  });
});

describe('a link to a decision record in a changed copy of the fixture', () => {
  const records = 'https://github.com/NCodeGroup/Fixture/blob/v1/docs/decisions/';
  const library = copyOfFixture('decision-links');
  writeFileSync(
    join(library, 'docs/site/guides/related.md'),
    [
      '---',
      'title: Related',
      '---',
      '',
      `- [ADR-1001](${records}1001-dispose-zeroes-every-byte-of-a-vault.md)`,
      '',
      `- [ADR-1000](https://github.com/NCodeGroup/Other/blob/main/docs/decisions/1000-a-vault-is-pinned-so-no-stale-copy-of-its-secret-is-left-behind.md)`,
      '',
      `- [The pinning record](${records}1000-a-vault-is-pinned-so-no-stale-copy-of-its-secret-is-left-behind.md)`,
      '',
    ].join('\n'),
  );
  const result = build('decision-links', { library });
  const html = () => readFileSync(join(result.out, 'guides/related/index.html'), 'utf8');

  it('builds', () => {
    assert.equal(result.code, 0, result.output);
  });

  it("shows the title in a loose list's item, from a link to a tag", () => {
    assert.match(
      html(),
      /<li>\s*<p><a href="[^"]+1001-dispose-zeroes-every-byte-of-a-vault\.md">ADR-1001: <code dir="auto">Dispose<\/code> zeroes every byte of a vault<\/a><\/p>\s*<\/li>/,
    );
  });

  it("leaves a link to another repository's record, and a link with other words, as they were written", () => {
    assert.ok(
      html().includes(
        '/NCodeGroup/Other/blob/main/docs/decisions/1000-a-vault-is-pinned-so-no-stale-copy-of-its-secret-is-left-behind.md">ADR-1000</a>',
      ),
    );
    assert.ok(html().includes('-left-behind.md">The pinning record</a>'));
  });

  it('stops the build for a record the library does not have', () => {
    const output = failingBuild('decision-missing', (copy) =>
      writeFileSync(join(copy, 'docs/site/guides/related.md'), page(`- [ADR-1009](${records}1009-missing.md)`)),
    );
    assert.match(
      output,
      /docs\/site\/guides\/related\.md: the link ADR-1009 leads to docs\/decisions\/1009-missing\.md, which the library does not have\./,
    );
  });

  it("stops the build for a link whose number is not its record's", () => {
    const output = failingBuild('decision-number', (copy) =>
      writeFileSync(
        join(copy, 'docs/site/guides/related.md'),
        page(`- [ADR-1000](${records}1001-dispose-zeroes-every-byte-of-a-vault.md)`),
      ),
    );
    assert.match(
      output,
      /docs\/site\/guides\/related\.md: the link ADR-1000 leads to docs\/decisions\/1001-dispose-zeroes-every-byte-of-a-vault\.md, the record of ADR-1001\./,
    );
  });
});
