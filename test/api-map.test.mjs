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
import { copyOfFixture, failingBuild, fixture, page } from './helpers.mjs';

const MAP = 'docs/site/_components/data/api-map.json';
const INVALID = `${MAP} is not a valid API map`;

/** The check of a copy of the fixture whose map `edit` has changed: calling it reads the map. */
function withMap(name, edit) {
  const library = copyOfFixture(name);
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
    const library = resolveLibrary({ DOCS_LIBRARY: fixture });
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
    const library = copyOfFixture('api-map-absent');
    rmSync(join(library, MAP));
    const resolved = resolveLibrary({ DOCS_LIBRARY: library });
    assert.equal(readApiMap(resolved, listPages(resolved)).map, undefined);
  });

  it('that is not JSON is refused', () => {
    const library = copyOfFixture('api-map-not-json');
    writeFileSync(join(library, MAP), 'not json');
    const resolved = resolveLibrary({ DOCS_LIBRARY: library });
    assert.throws(() => readApiMap(resolved, listPages(resolved)), /is not valid JSON/);
  });

  it('may start with a byte order mark', () => {
    const library = copyOfFixture('api-map-bom');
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
    const output = failingBuild('api-map-invalid', (library) => {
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
