// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A link to one of the library's decision records shows the record's title, read from the library's repository.
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { readRecordTitle, recordLink, titleNodes } from '../src/links/decision-titles.mjs';
import { work } from './helpers.mjs';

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
