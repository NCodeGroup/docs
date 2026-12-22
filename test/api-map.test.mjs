// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A site's _components/data/api-map.json is read and checked before the build starts, and a wrong one is reported by
// the entry's id and place.
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { readApiMap } from '../src/api-map.mjs';
import { listPages, resolveLibrary } from '../src/library.mjs';
import { build, copyOfFixture, copyWithApiMap, failingBuild, page, root } from './helpers.mjs';

const MAP = 'docs/site/_components/data/api-map.json';
const INVALID = `${MAP} is not a valid API map`;
const RECORDS = 'https://github.com/NCodeGroup/Fixture/blob/main/docs/decisions/';
/** The library each test copies: the fixture itself shows its API reference. */
const mapped = copyWithApiMap('api-map-fixture');
const copyOfMapped = (name) => copyOfFixture(name, mapped);
const failingMapped = (name, change) => failingBuild(name, change, mapped);

/** The check of a copy of the fixture whose map `edit` has changed: calling it reads the map. */
function withMap(name, edit) {
  const library = copyOfMapped(name);
  const file = join(library, MAP);
  const map = JSON.parse(readFileSync(file, 'utf8'));
  edit(map, library);
  writeFileSync(file, JSON.stringify(map, null, 2));
  return () => {
    const resolved = resolveLibrary({ DOCS_LIBRARY: library });
    return readApiMap(resolved, listPages(resolved));
  };
}

/** The entry with this id. */
const entryOf = (map, id) => map.entries.find((entry) => entry.id === id);

describe("a site's API map file", () => {
  it('of the fixture reads, with its groups, entries and columns', () => {
    const library = resolveLibrary({ DOCS_LIBRARY: mapped });
    const { file, map } = readApiMap(library, listPages(library));
    assert.equal(file, MAP);
    assert.deepEqual(
      map.groups.map((group) => group.id),
      ['renting', 'lifetime'],
    );
    assert.equal(map.entries.length, 5);
    assert.deepEqual(map.columns, ['throws', 'source']);
  });

  it('is optional: a site without it has no map', () => {
    const library = copyOfMapped('api-map-absent');
    rmSync(join(library, MAP));
    const resolved = resolveLibrary({ DOCS_LIBRARY: library });
    assert.equal(readApiMap(resolved, listPages(resolved)).map, undefined);
  });

  it('with no groups and no entries reads as an empty map', () => {
    const read = withMap('api-map-empty', (map) => {
      map.groups = [];
      map.entries = [];
    });
    assert.deepEqual(read().map, { groups: [], entries: [], columns: [] });
  });

  it('that is not JSON is refused', () => {
    const library = copyOfMapped('api-map-not-json');
    writeFileSync(join(library, MAP), 'not json');
    const resolved = resolveLibrary({ DOCS_LIBRARY: library });
    assert.throws(() => readApiMap(resolved, listPages(resolved)), /is not valid JSON/);
  });

  it('may start with a byte order mark', () => {
    const library = copyOfMapped('api-map-bom');
    const file = join(library, MAP);
    writeFileSync(file, `﻿${readFileSync(file, 'utf8')}`);
    const resolved = resolveLibrary({ DOCS_LIBRARY: library });
    assert.equal(readApiMap(resolved, listPages(resolved)).map.entries.length, 5);
  });

  it('names an entry without a member by its id and place', () => {
    const read = withMap('api-map-no-member', (map) => {
      delete map.entries[1].member;
    });
    assert.throws(read, /entry "vault-rent" \(entries\[1\]\) needs "member"/);
  });

  it('names an entry without an id by its place alone', () => {
    const read = withMap('api-map-no-id', (map) => {
      delete map.entries[0].id;
    });
    assert.throws(read, /entries\[0\] needs "id"/);
  });

  it('refuses a key it does not know', () => {
    const read = withMap('api-map-unknown-key', (map) => {
      map.entries[0].note = 'x';
    });
    assert.throws(read, /has an unknown key "note"/);
  });

  it('refuses a source address that is not https', () => {
    const read = withMap('api-map-source-http', (map) => {
      entryOf(map, 'vault').source = { label: 'Vault.cs', href: 'http://example.test/Vault.cs' };
    });
    assert.throws(read, /entry "vault" \(entries\[0\]\)\.source\.href \("[^"]*"\) does not have the form/);
  });

  it('refuses an id that is not lower-case words joined by hyphens', () => {
    const read = withMap('api-map-id-form', (map) => {
      entryOf(map, 'vault-rent').id = 'Vault_Rent';
    });
    assert.throws(read, /entry "Vault_Rent" \(entries\[1\]\)\.id \("Vault_Rent"\) does not have the form/);
  });

  it('allows the keys the site coverage check reads', () => {
    const read = withMap('api-map-site-keys', (map) => {
      map.entries[0].api = ['Vault'];
      map.entries[0].package = 'NCode.Fixture';
    });
    assert.doesNotThrow(read);
  });

  it('refuses a page without its trailing slash', () => {
    const read = withMap('api-map-page-form', (map) => {
      entryOf(map, 'vault').page = '/concepts/how-sealing-works';
    });
    assert.throws(read, /does not have the form/);
  });

  it('refuses a group it does not have', () => {
    const read = withMap('api-map-no-group', (map) => {
      entryOf(map, 'vault').group = 'nope';
    });
    assert.throws(read, /is in the group "nope", which the file does not have/);
  });

  it('refuses a group id twice', () => {
    const read = withMap('api-map-group-twice', (map) => {
      map.groups.push({ ...map.groups[0] });
    });
    assert.throws(read, /the group "renting" \(groups\[2\]\) comes twice/);
  });

  it('refuses an entry id twice', () => {
    const read = withMap('api-map-entry-twice', (map) => {
      entryOf(map, 'vault-wrap').id = 'vault-rent';
    });
    assert.throws(read, /entry "vault-rent" \(entries\[2\]\) comes twice/);
  });

  it('refuses a page the site does not have', () => {
    const read = withMap('api-map-no-page', (map) => {
      entryOf(map, 'vault').page = '/nowhere/';
    });
    assert.throws(read, /entry "vault" \(entries\[0\]\) names the page \/nowhere\/, which the site does not have/);
  });

  it('takes the landing page as /', () => {
    const read = withMap('api-map-landing', (map) => {
      entryOf(map, 'vault').page = '/';
    });
    assert.doesNotThrow(read);
  });

  it('takes a folder with an index page as its path', () => {
    const toGuides = (map) => {
      entryOf(map, 'vault').page = '/guides/';
    };
    const read = withMap('api-map-folder-index', (map, library) => {
      toGuides(map);
      writeFileSync(join(library, 'docs/site/guides/index.mdx'), page('A folder page.'));
    });
    assert.doesNotThrow(read);
    assert.throws(
      withMap('api-map-folder-no-index', toGuides),
      /names the page \/guides\/, which the site does not have/,
    );
  });

  it('refuses a link in a summary to a page the site does not have', () => {
    const read = withMap('api-map-summary-link', (map) => {
      entryOf(map, 'vault').summary = 'Holds a secret, as [the guide](/nowhere/) shows.';
    });
    assert.throws(read, /entry "vault" \(entries\[0\]\)\.summary links to \/nowhere\/, which the site does not have/);
  });

  it('refuses a link in what an entry throws to a page without its trailing slash', () => {
    const read = withMap('api-map-throws-link', (map) => {
      entryOf(map, 'vault-wrap').throws =
        'An exception when the span is empty, as [the guide](/guides/derive-a-key) says.';
    });
    assert.throws(
      read,
      /entry "vault-wrap" \(entries\[2\]\)\.throws links to \/guides\/derive-a-key, which the site does not have/,
    );
  });

  it('takes links to pages with a fragment, the landing page and other sites', () => {
    const read = withMap('api-map-link-forms', (map) => {
      entryOf(map, 'vault').summary =
        'See [the quick start](/start/quick-start/#seal-a-secret), [the overview](/) and [the runtime](https://example.test/docs/).';
    });
    assert.doesNotThrow(read);
  });

  it('checks a link with a query or a fragment against its path alone', () => {
    const refused = withMap('api-map-link-query-refused', (map) => {
      entryOf(map, 'vault').summary = 'See [the guide](/nowhere/?a=1#b).';
    });
    assert.throws(refused, /links to \/nowhere\/\?a=1#b, which the site does not have/);
    const taken = withMap('api-map-link-query', (map) => {
      entryOf(map, 'vault').summary = 'See [the start](/start/quick-start/?a=1).';
    });
    assert.doesNotThrow(taken);
  });

  it('takes a link to a folder page as it takes a page', () => {
    const toGuides = (map) => {
      entryOf(map, 'vault').summary = 'See [the guides](/guides/).';
    };
    const read = withMap('api-map-link-folder-index', (map, library) => {
      toGuides(map);
      writeFileSync(join(library, 'docs/site/guides/index.mdx'), page('A folder page.'));
    });
    assert.doesNotThrow(read);
    assert.throws(
      withMap('api-map-link-folder-no-index', toGuides),
      /links to \/guides\/, which the site does not have/,
    );
  });

  it('leaves a link in a field other than summary and throws alone', () => {
    const read = withMap('api-map-link-constraint', (map) => {
      // Every entry carries the key, as the map requires; only the one with the link is under test.
      for (const entry of map.entries) entry.constraint = '`unmanaged`';
      entryOf(map, 'vault-rent').constraint = '`unmanaged`, see [nothing](/nowhere/)';
    });
    assert.doesNotThrow(read);
  });

  it('leaves a link to another host written with two slashes as written', () => {
    let library = '';
    const read = withMap('api-map-link-host', (map, folder) => {
      library = folder;
      entryOf(map, 'vault').summary = 'See [the runtime](//example.test/docs/).';
    });
    assert.doesNotThrow(read);
    const { code, output, out } = build('api-map-link-forms', { library });
    assert.equal(code, 0, output);
    assert.match(mapPage(out), /<a href="\/\/example\.test\/docs\/">the runtime<\/a>/);
  });

  it('names every entry that lacks a key other entries carry', () => {
    const read = withMap('api-map-same-keys', (map) => {
      entryOf(map, 'vault-rent').constraint = 'unmanaged';
    });
    assert.throws(read, (error) => {
      assert.match(error.message, /entry "vault" \(entries\[0\]\) has no "constraint"/);
      assert.match(error.message, /entry "vault-dispose" \(entries\[4\]\) has no "constraint"/);
      assert.doesNotMatch(error.message, /entry "vault-rent" \(entries\[1\]\) has no "constraint"/);
      return true;
    });
  });

  it('draws only the columns its entries carry', () => {
    const read = withMap('api-map-no-source', (map) => {
      for (const entry of map.entries) delete entry.source;
    });
    assert.deepEqual(read().map.columns, ['throws']);
  });

  it('starts its message with the file as its author knows it', () => {
    const read = withMap('api-map-message', (map) => {
      map.entries[0].note = 'x';
    });
    assert.throws(read, (error) => error.message.startsWith(INVALID));
  });

  it('stops the build before Astro starts', () => {
    const output = failingMapped('api-map-invalid', (library) => {
      const file = join(library, MAP);
      const map = JSON.parse(readFileSync(file, 'utf8'));
      map.entries[0].note = 'x';
      writeFileSync(file, JSON.stringify(map, null, 2));
    });
    assert.match(output, /docs\/site\/_components\/data\/api-map\.json is not a valid API map/);
    assert.match(output, /has an unknown key "note"/);
    assert.doesNotMatch(output, /\[build\]/);
  });
});

/** The built API map page of a build's output folder. */
const mapPage = (out) => readFileSync(join(out, 'reference/api-map/index.html'), 'utf8');

/** The row ids of each API map table of a page, in order. */
const rowIds = (html) =>
  html
    .split('<table')
    .slice(1)
    .map((table) => [...table.matchAll(/<tr id="([^"]+)"/g)].map((match) => match[1]));

/** The address and the text of each card's "Explained on" link, in order. */
const explainedOn = (html) =>
  [...html.matchAll(/data-label="Explained on"[^>]*>\s*<a href="([^"]+)">([^<]*)<\/a>/g)].map((match) => [
    match[1],
    match[2],
  ]);

/** The text of every column heading of a page's first table. */
const headings = (html) => [...html.matchAll(/<th scope="col"[^>]*>([^<>]*)</g)].map((match) => match[1]);

/**
 * What a build prints when the `key` field of the entry `vault-dispose` links a decision record the library does not
 * have, and the message that should name that entry and field. `ApiMap` passes `inline` the field's name for each
 * card's text, so each field is built here: a wrong name fails its test (ADR-1036).
 */
const missingRecord = (key) => ({
  output: failingMapped(`api-map-record-missing-${key}`, (library) => {
    const file = join(library, MAP);
    const map = JSON.parse(readFileSync(file, 'utf8'));
    entryOf(map, 'vault-dispose')[key] = `Zeroes the buffer, as [ADR-1009](${RECORDS}1009-missing.md) records.`;
    writeFileSync(file, JSON.stringify(map, null, 2));
  }),
  message: `${MAP}, entry "vault-dispose" (entries[4]).${key}: the link ADR-1009 leads to docs/decisions/1009-missing.md, which the library does not have.`,
});

describe("the fixture's API map page", () => {
  const { code, output, out } = build('api-map', { library: mapped });
  const html = code === 0 ? mapPage(out) : '';

  it('builds', () => {
    assert.equal(code, 0, output);
  });

  it('draws one card table for each group, with a row for each entry', () => {
    assert.equal(html.split('class="ncode-api-map not-content"').length - 1, 2);
    assert.deepEqual(rowIds(html), [
      ['vault', 'vault-rent', 'vault-wrap'],
      ['vault-is-sealed', 'vault-dispose'],
    ]);
  });

  it('names the type for a row without a member and the type and member for the others', () => {
    assert.match(html, /<th scope="row" data-label="Member"[^>]*>\s*<code>Vault<\/code>/);
    assert.match(html, /<code>Vault\.Rent<\/code>/);
  });

  it('marks the summary up and links its pages under the base path', () => {
    assert.match(html, /<code>Span&lt;byte&gt;<\/code>/);
    assert.match(html, /<a href="\/Fixture\/start\/quick-start\/">quick start<\/a>/);
  });

  it("gives a summary's link to a decision record the record's title as its title", () => {
    assert.ok(
      html.includes(
        `<a href="${RECORDS}1001-dispose-zeroes-every-byte-of-a-vault.md" title="ADR-1001: Dispose zeroes every byte of a vault">ADR-1001</a>`,
      ),
    );
  });

  it("links each entry's page under the base path, showing the page's title", () => {
    assert.deepEqual(explainedOn(html), [
      ['/Fixture/concepts/how-sealing-works/', 'How sealing works'],
      ['/Fixture/start/quick-start/', 'Quick start'],
      ['/Fixture/guides/derive-a-key/', 'Derive a key from a password'],
      ['/Fixture/reference/behaviour/', 'Behaviour of each member'],
      ['/Fixture/concepts/how-sealing-works/', 'How sealing works'],
    ]);
  });

  it("shows the title of the landing page and of a folder's index page", () => {
    const library = copyOfMapped('api-map-page-titles');
    const file = join(library, MAP);
    const map = JSON.parse(readFileSync(file, 'utf8'));
    entryOf(map, 'vault').page = '/';
    entryOf(map, 'vault-wrap').page = '/guides/';
    writeFileSync(file, JSON.stringify(map, null, 2));
    writeFileSync(join(library, 'docs/site/guides/index.mdx'), '---\ntitle: Every guide\n---\n\nA folder page.\n');
    const result = build('api-map-page-titles', { library });
    assert.equal(result.code, 0, result.output);
    const links = explainedOn(mapPage(result.out));
    assert.deepEqual(links[0], ['/Fixture/', 'NCode.Fixture']);
    assert.deepEqual(links[2], ['/Fixture/guides/', 'Every guide']);
  });

  it('stops the build for an entry whose page Astro builds at another path, naming the entry', () => {
    const output = failingMapped('api-map-page-slug', (library) => {
      const file = join(library, MAP);
      const map = JSON.parse(readFileSync(file, 'utf8'));
      entryOf(map, 'vault-wrap').page = '/guides/v1.2/';
      writeFileSync(file, JSON.stringify(map, null, 2));
      writeFileSync(join(library, 'docs/site/guides/v1.2.mdx'), page('A page whose name holds a dot.'));
    });
    assert.match(
      output,
      /<ApiMap group="renting" \/> on \/Fixture\/reference\/api-map\/ finds no page at \/guides\/v1\.2\/, which entry "vault-wrap" names: Astro builds that page at another path/,
    );
  });

  it('draws what each entry throws, and Nothing for an entry that throws nothing', () => {
    assert.match(html, /data-label="Throws"[^>]*><code>ArgumentOutOfRangeException<\/code>/);
    assert.match(html, /data-label="Throws"[^>]*>Nothing</);
  });

  it("shows the title of a decision record a card's text links, as its text or as the link's title", () => {
    const library = copyOfMapped('api-map-records');
    const file = join(library, MAP);
    const map = JSON.parse(readFileSync(file, 'utf8'));
    entryOf(map, 'vault').summary =
      `Holds a secret, as [ADR-1000](${RECORDS}1000-a-vault-is-pinned-so-no-stale-copy-of-its-secret-is-left-behind.md) records.`;
    entryOf(map, 'vault-wrap').throws = `[ADR-1001](${RECORDS}1001-dispose-zeroes-every-byte-of-a-vault.md)`;
    writeFileSync(file, JSON.stringify(map, null, 2));
    const result = build('api-map-records', { library });
    assert.equal(result.code, 0, result.output);
    const drawn = mapPage(result.out);
    assert.ok(
      drawn.includes(
        `<a href="${RECORDS}1000-a-vault-is-pinned-so-no-stale-copy-of-its-secret-is-left-behind.md" title="ADR-1000: A vault is pinned, so no stale copy of its secret is left behind">ADR-1000</a>`,
      ),
    );
    assert.ok(
      drawn.includes(
        `<a href="${RECORDS}1001-dispose-zeroes-every-byte-of-a-vault.md">ADR-1001: <code>Dispose</code> zeroes every byte of a vault</a>`,
      ),
    );
  });

  it("stops the build for a link in a card's summary to a record the library does not have, naming the field", () => {
    const { output, message } = missingRecord('summary');
    assert.ok(output.includes(message), output);
  });

  it('stops the build for a link in what a card throws to a record the library does not have, naming the field', () => {
    const { output, message } = missingRecord('throws');
    assert.ok(output.includes(message), output);
  });

  it('links the source, and draws no T column for a file without constraints', () => {
    assert.match(html, /<a href="https:\/\/github\.com\/NCodeGroup\/Fixture\/blob\/main\/[^"]+" rel="noopener">/);
    assert.doesNotMatch(html, /data-label="T"/);
  });

  it('names its columns in order', () => {
    assert.deepEqual(headings(html).slice(0, 6), [
      'Member',
      'Signature',
      'What it does',
      'Throws',
      'Explained on',
      'Source',
    ]);
  });

  it('draws the T column, and not Throws or Source, for entries that carry constraint alone', () => {
    const library = copyOfMapped('api-map-constraint');
    const file = join(library, MAP);
    const map = JSON.parse(readFileSync(file, 'utf8'));
    for (const entry of map.entries) {
      entry.constraint = entry.id === 'vault-rent' ? 'unmanaged' : null;
      delete entry.throws;
      delete entry.source;
    }
    writeFileSync(file, JSON.stringify(map, null, 2));
    const result = build('api-map-constraint', { library });
    assert.equal(result.code, 0, result.output);
    const drawn = mapPage(result.out);
    assert.match(drawn, /data-label="T"[^>]*><code>unmanaged<\/code>/);
    assert.match(drawn, /data-label="T"[^>]*>Any</);
    assert.doesNotMatch(drawn, /data-label="Throws"/);
    assert.doesNotMatch(drawn, /data-label="Source"/);
  });

  it('stops the build for a group the file lacks, naming the page and the groups', () => {
    const output = failingMapped('api-map-group', (library) => {
      const file = join(library, 'docs/site/reference/api-map.mdx');
      writeFileSync(file, readFileSync(file, 'utf8').replace('<ApiMap group="renting" />', '<ApiMap group="nope" />'));
    });
    assert.match(
      output,
      /<ApiMap group="nope" \/> on \/Fixture\/reference\/api-map\/ names no group of docs\/site\/_components\/data\/api-map\.json: its groups are renting, lifetime/,
    );
  });

  it('stops the build for a page that draws a map the site does not have', () => {
    const output = failingMapped('api-map-deleted', (library) => {
      rmSync(join(library, MAP));
    });
    assert.match(output, /draws docs\/site\/_components\/data\/api-map\.json, which the site does not have/);
  });
});

describe('the contract', () => {
  it('CONTRACT.md lists the keys of the schema', () => {
    const contract = readFileSync(join(root, 'CONTRACT.md'), 'utf8');
    const start = contract.indexOf('### The API map');
    const end = contract.indexOf('### Inline components');
    assert.notEqual(start, -1);
    assert.notEqual(end, -1);
    const prefix = '| `';
    const keys = contract
      .slice(start, end)
      .split('\n')
      .filter((line) => line.startsWith(prefix))
      .map((line) => line.slice(prefix.length, line.indexOf('`', prefix.length)));
    const schema = JSON.parse(readFileSync(join(root, 'schema', 'api-map.schema.json'), 'utf8'));
    assert.deepEqual(keys, Object.keys(schema.$defs.entry.properties));
  });
});
