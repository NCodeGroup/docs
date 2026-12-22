// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The navigation's one shape (CONTRACT.md section 2, "sidebar"; ADR-1026): each rule has a test that breaks a copy of a
// fixture's sidebar and reads the message, and the build stops on it before Astro starts.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { resolveLibrary } from '../src/library.mjs';
import { checkSidebar } from '../src/sidebar.mjs';
import { copyOfFixture, failingBuild, fixture, productFixture, root } from './helpers.mjs';

const CONFIG = 'docs/site/site.config.json';

/** Edits a copy of a fixture's configuration with `change`, and returns the call that resolves the copy. */
function resolveChanged(name, change, from = fixture) {
  const library = copyOfFixture(name, from);
  const file = join(library, CONFIG);
  const config = JSON.parse(readFileSync(file, 'utf8'));
  change(config);
  writeFileSync(file, JSON.stringify(config, null, 2));
  return () => resolveLibrary({ DOCS_LIBRARY: library });
}

/** Asserts that resolving throws a message that matches every pattern. */
function assertMessage(resolve, ...patterns) {
  assert.throws(resolve, (error) => {
    for (const pattern of patterns) assert.match(error.message, pattern);
    return true;
  });
}

const FIRST_GROUP = /its first group is "Start here" \(sidebar\[0\]\)/;
const OVERVIEW = /the first entry of "Start" \(sidebar\[0\]\.items\[0\]\) is not the landing page labelled Overview/;
const QUICK_START = /the second entry of "Start" \(sidebar\[0\]\.items\[1\]\) is not the quick start/;

describe("the navigation's shape", () => {
  it('is the one both fixtures have', () => {
    assert.doesNotThrow(() => resolveLibrary({ DOCS_LIBRARY: fixture }));
    assert.doesNotThrow(() => resolveLibrary({ DOCS_LIBRARY: productFixture }));
  });

  it('starts with the group Start', () => {
    const resolve = resolveChanged('sidebar-first-group', (config) => {
      config.sidebar[0].label = 'Start here';
    });
    assertMessage(
      resolve,
      /site\.config\.json: its sidebar does not have the navigation's shape/,
      FIRST_GROUP,
      /the navigation starts with the group "Start"/,
    );
  });

  it('has the landing page labelled Overview as the first entry', () => {
    const asString = resolveChanged('sidebar-overview-string', (config) => {
      config.sidebar[0].items[0] = 'index';
    });
    assertMessage(asString, OVERVIEW, /write \{ "slug": "index", "label": "Overview" \}/);
    const relabelled = resolveChanged('sidebar-overview-label', (config) => {
      config.sidebar[0].items[0] = { slug: 'index', label: 'Home' };
    });
    assertMessage(relabelled, OVERVIEW);
  });

  it('has the quick start as the second entry', () => {
    const another = resolveChanged('sidebar-quick-start-other', (config) => {
      config.sidebar[0].items[1] = 'guides/derive-a-key';
    });
    assertMessage(another, QUICK_START, /write "start\/quick-start"/);
    const missing = resolveChanged('sidebar-quick-start-missing', (config) => {
      config.sidebar[0].items = [{ slug: 'index', label: 'Overview' }];
    });
    assertMessage(missing, QUICK_START);
  });

  it('takes the quick start as an entry with a slug, too', () => {
    const resolve = resolveChanged('sidebar-quick-start-object', (config) => {
      config.sidebar[0].items[1] = { slug: 'start/quick-start', label: 'Begin here' };
    });
    assert.doesNotThrow(resolve);
  });

  it('gives a library a group Guides', () => {
    const resolve = resolveChanged('sidebar-no-guides', (config) => {
      config.sidebar[1].label = 'How-to';
    });
    assertMessage(resolve, /it has no group "Guides"/);
  });

  it('ends a library with the group Reference', () => {
    const resolve = resolveChanged('sidebar-last-group', (config) => {
      const [reference] = config.sidebar.splice(3, 1);
      config.sidebar.splice(2, 0, reference);
    });
    assertMessage(resolve, /its last group is "Concepts" \(sidebar\[3\]\)/, /ends with the group "Reference"/);
  });

  it("keeps a library's top-level groups open, and lets a nested group collapse", () => {
    const top = resolveChanged('sidebar-collapsed', (config) => {
      config.sidebar[1].collapsed = true;
    });
    assertMessage(top, /the group "Guides" \(sidebar\[1\]\) is collapsed/, /remove "collapsed"/);
    const nested = resolveChanged('sidebar-collapsed-nested', (config) => {
      config.sidebar[1].items.push({ label: 'More', collapsed: true, items: ['guides/ban-apis'] });
    });
    assert.doesNotThrow(nested);
  });

  it('has an entry in every group, but in the last one of a site with an API reference', () => {
    const filled = resolveChanged('sidebar-reference-filled', (config) => {
      config.sidebar.at(-1).items = [];
    });
    assert.doesNotThrow(filled);
    const empty = resolveChanged('sidebar-empty', (config) => {
      delete config.apiReference;
      config.sidebar[1].items.push({ label: 'More', items: [] });
      config.sidebar.at(-1).items = [];
    });
    assertMessage(
      empty,
      /the group "More" \(sidebar\[1\]\.items\[\d\]\) has no entry: list its pages, or remove it/,
      /the group "Reference" \(sidebar\[3\]\) has no entry/,
    );
  });

  it('asks a product only for its first section, which may stand beside collapsed ones', () => {
    const product = resolveChanged(
      'sidebar-product',
      (config) => {
        config.sidebar[1].collapsed = true;
      },
      productFixture,
    );
    assert.equal(product().config.kind, 'product');
    const broken = resolveChanged(
      'sidebar-product-first-section',
      (config) => {
        config.sidebar[0].label = 'Begin';
      },
      productFixture,
    );
    assertMessage(broken, /its first group is "Begin" \(sidebar\[0\]\)/);
  });

  it('is a list of groups, so a top-level link fails the schema first', () => {
    const resolve = resolveChanged('sidebar-top-level-link', (config) => {
      config.sidebar.push({ label: 'Changelog', link: 'https://example.test/' });
    });
    assertMessage(resolve, /sidebar\[4\] needs "items"/);
  });

  it('names every rule that is broken, in one message', () => {
    const resolve = resolveChanged('sidebar-everything', (config) => {
      config.sidebar[0] = { label: 'Start here', items: ['index'], collapsed: true };
      config.sidebar[1].label = 'How-to';
    });
    assertMessage(
      resolve,
      FIRST_GROUP,
      /the first entry of "Start here" \(sidebar\[0\]\.items\[0\]\) is not the landing page/,
      /the second entry of "Start here" \(sidebar\[0\]\.items\[1\]\) is not the quick start/,
      /it has no group "Guides"/,
      /the group "Start here" \(sidebar\[0\]\) is collapsed/,
    );
  });

  it('stops the build with its message, before Astro starts', () => {
    const output = failingBuild('sidebar-build', (library) => {
      const file = join(library, CONFIG);
      const config = JSON.parse(readFileSync(file, 'utf8'));
      config.sidebar[0].label = 'Start here';
      writeFileSync(file, JSON.stringify(config, null, 2));
    });
    assert.match(output, FIRST_GROUP);
    assert.doesNotMatch(output, /\[build\]/);
  });
});

describe('the contract', () => {
  it("CONTRACT.md's sidebar example has the navigation's shape", () => {
    const contract = readFileSync(join(root, 'CONTRACT.md'), 'utf8');
    const block = [...contract.matchAll(/```json\n("sidebar": \[[\s\S]*?\n\])\n```/g)];
    assert.equal(block.length, 1);
    const { sidebar } = JSON.parse(`{ ${block[0][1]} }`);
    assert.doesNotThrow(() => checkSidebar({ configName: 'CONTRACT.md', config: { sidebar, kind: 'library' } }));
  });
});
