// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The toolchain's copy of Microsoft's map of the .NET documentation is the one its lock describes, and
// scripts/dotnet-pages.mjs keeps what a `cref` can name of the map and refuses a map it cannot read.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { brotliDecompressSync } from 'node:zlib';
import { FOLDER, PAGES, pagesOf, SOURCE, updateDotnetPages } from '../scripts/dotnet-pages.mjs';
import { work } from './helpers.mjs';

const readLock = (folder) => JSON.parse(readFileSync(join(folder, 'pages.lock.json'), 'utf8'));
const readCopy = (folder) => readFileSync(join(folder, 'pages.tsv.br'));
const linesOf = (copy) => brotliDecompressSync(copy).toString('utf8').split('\n').slice(0, -1);
const reference = (commentId, page, versions = { monikers: ['net-10.0'] }) => ({
  commentId,
  href: `${PAGES}${page}`,
  ...versions,
});

describe('the copy of the .NET documentation map', () => {
  it('is the one its lock describes, by ID, each with one page', () => {
    const lock = readLock(FOLDER);
    const copy = readCopy(FOLDER);
    const lines = linesOf(copy);
    assert.equal(lock.source, SOURCE);
    assert.equal(createHash('sha256').update(copy).digest('hex'), lock.sha256);
    assert.equal(lines.length, lock.pages);
    assert.deepEqual(
      lines.filter((line, index) => !/^[NTFPME]:[^\t]+\t[^\t]+$/.test(line) || line <= (lines[index - 1] ?? '')),
      [],
    );
  });
});

describe('scripts/dotnet-pages.mjs', () => {
  it('keeps what a cref can name of .NET 5 or later', () => {
    const map = {
      moniker_groups: { new: ['net-9.0', 'net-10.0'], old: ['netframework-4.8'] },
      references: [
        reference('T:A.B', 'a.b', { monikerGroup: 'new' }),
        reference('M:A.B.#ctor(System.Int32)', 'a.b.-ctor#1'),
        reference('M:A.B.#cctor', 'a.b.-cctor'),
        reference('M:A.B.Run(A.C#D)', 'a.b.run'),
        reference('N:A', 'a', { monikers: ['netcore-3.1', 'net-10.0-pp'] }),
        reference('T:A.Old', 'a.old', { monikerGroup: 'old' }),
        reference('Overload:A.B.Run', 'a.b.run'),
        reference('M:A.B.System#IDisposable#Dispose', 'a.b.system-idisposable-dispose'),
        reference('M:A.B.<Clone>$', 'a.b.-clone--'),
      ],
    };
    assert.deepEqual(pagesOf(map), [
      'M:A.B.#cctor\ta.b.-cctor',
      'M:A.B.#ctor(System.Int32)\ta.b.-ctor#1',
      'M:A.B.Run(A.C#D)\ta.b.run',
      'N:A\ta',
      'T:A.B\ta.b',
    ]);
  });

  for (const [name, map, problem] of [
    ['without references', {}, /it has no list of references/],
    ['whose reference has no ID', { references: [{ href: PAGES, monikers: [] }] }, /lacks its ID, its address/],
    ['whose versions are in no group', { references: [reference('T:A', 'a', { monikerGroup: 'x' })] }, /its versions/],
    [
      'with a page on another site',
      { references: [{ ...reference('T:A', ''), href: 'https://example.com/a' }] },
      /the page of T:A is outside https:\/\/learn\.microsoft\.com\/dotnet\/api\/: https:\/\/example\.com\/a/,
    ],
    ['with two pages for one ID', { references: [reference('T:A', 'a'), reference('T:A', 'b')] }, /T:A has two pages/],
    ['without a page', { references: [] }, /it holds no page of \.NET 5 or later/],
  ]) {
    it(`refuses a map ${name}`, () => {
      assert.throws(() => pagesOf(map), problem);
    });
  }

  it('writes the copy and its lock', async () => {
    const folder = join(work, 'dotnet-pages');
    const headers = { 'last-modified': 'Tue, 15 Dec 2026 14:05:01 GMT' };
    const asked = [];
    const fetch = async (url) => {
      asked.push(url);
      return new Response(JSON.stringify({ references: [reference('T:A', 'a')] }), { headers });
    };
    const lock = await updateDotnetPages({ folder, fetch });
    assert.deepEqual(asked, [SOURCE]);
    assert.deepEqual(readLock(folder), lock);
    assert.deepEqual([lock.source, lock.modified, lock.pages], [SOURCE, headers['last-modified'], 1]);
    assert.equal(createHash('sha256').update(readCopy(folder)).digest('hex'), lock.sha256);
    assert.deepEqual(linesOf(readCopy(folder)), ['T:A\ta']);
  });

  it('writes nothing when the site does not answer with the map', async () => {
    const folder = join(work, 'dotnet-pages-refused');
    const fetch = async () => new Response('', { status: 503 });
    await assert.rejects(updateDotnetPages({ folder, fetch }), /\.xrefmap\.json cannot be read: it answered 503/);
    assert.equal(existsSync(folder), false);
  });
});
