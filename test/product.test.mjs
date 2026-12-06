// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The product master page: the rule that each section holds a page, the product fixture's built pages
// (its sections in the site bar and the section being read in the navigation), the failing builds of a
// product's sections, and a library built the same whether it says kind library or leaves kind out.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, it } from 'node:test';
import { checkSections } from '../src/product.mjs';
import { build, copyOfFixture, failingBuild, pages, productFixture } from './helpers.mjs';

const configName = 'docs/site/site.config.json';

describe("a product's sections", () => {
  it('passes when every section holds a page, by slug, nested group or folder', () => {
    const sidebar = [
      { label: 'Start', items: ['index'] },
      { label: 'Server', items: [{ label: 'Operate', items: [{ slug: 'server/upgrade' }] }] },
      { label: 'Clients', items: [{ autogenerate: { directory: 'clients/' } }] },
    ];
    const pages = [{ slug: 'index' }, { slug: 'server/upgrade' }, { slug: 'clients/web' }];
    assert.doesNotThrow(() => checkSections({ configName, config: { sidebar } }, pages));
  });

  it('names each section that holds no page, with its place in sidebar', () => {
    const sidebar = [
      { label: 'Links', items: [{ label: 'Issues', link: 'https://example.test/' }] },
      { label: 'Start', items: ['index'] },
      { label: 'Empty', items: [{ autogenerate: { directory: 'empty' } }] },
    ];
    const pages = [{ slug: 'index' }, { slug: 'emptyish/x' }];
    assert.throws(
      () => checkSections({ configName, config: { sidebar } }, pages),
      (error) => {
        assert.match(error.message, /docs\/site\/site\.config\.json: on a product site/);
        assert.match(error.message, /the section "Links" \(sidebar\[0\]\) has none/);
        assert.match(error.message, /the section "Empty" \(sidebar\[2\]\) has none/);
        assert.doesNotMatch(error.message, /sidebar\[1\]/);
        return true;
      },
    );
  });
});

const base = '/FixtureProduct/';
const sectionLinks = [
  ['Start here', `${base}`],
  ['Server', `${base}server/configure/`],
  ['Clients', `${base}clients/web/`],
];
// Each page and the section that holds it; the entries a section's navigation lists.
const sectionOfPage = {
  'index.html': 'Start here',
  'quick-start/index.html': 'Start here',
  'server/configure/index.html': 'Server',
  'server/upgrade/index.html': 'Server',
  'clients/web/index.html': 'Clients',
  'clients/console/index.html': 'Clients',
};
const entriesOfSection = {
  'Start here': [`${base}`, `${base}quick-start/`],
  Server: [`${base}server/configure/`, `${base}server/upgrade/`],
  Clients: [`${base}clients/web/`, `${base}clients/console/`, 'https://github.com/NCodeGroup/FixtureProduct/issues'],
};

/** The links of a piece of HTML, as [href, aria-current, text]. */
function linksIn(html) {
  return [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/gs)].map(([, attributes, inner]) => [
    /href="([^"]*)"/.exec(attributes)?.[1],
    /aria-current="([^"]*)"/.exec(attributes)?.[1],
    inner.replace(/<[^>]*>/g, ''),
  ]);
}

/** The site bar's list of sections on a page. */
function barSections(html) {
  const header = /<header class="header"[^>]*>(.*?)<\/header>/s.exec(html)?.[1] ?? '';
  const nav = /<nav class="ncode-sections[^"]*"[^>]*>(.*?)<\/nav>/s.exec(header)?.[1];
  assert.ok(nav, 'the site bar has no list of sections');
  return linksIn(nav);
}

describe('the product fixture', () => {
  const result = build('product', { library: productFixture });
  const built = result.code === 0 ? pages(result.out) : [];

  it('builds its pages', () => {
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(built.map((entry) => entry.file).sort(), [
      '404.html',
      'clients/console/index.html',
      'clients/web/index.html',
      'index.html',
      'quick-start/index.html',
      'server/configure/index.html',
      'server/upgrade/index.html',
    ]);
  });

  it('names its sections in the site bar, each linking its first page, and marks the one each page is in', () => {
    for (const { file, html } of built) {
      const links = barSections(html);
      assert.deepEqual(
        links.map(([href, , text]) => [text, href]),
        sectionLinks,
        file,
      );
      const marked = links.filter(([, current]) => current === 'true').map(([, , text]) => text);
      assert.deepEqual(marked, file === '404.html' ? [] : [sectionOfPage[file]], file);
    }
  });

  it('shows only the section being read in the navigation, after the list of sections for the menu', () => {
    for (const { file, html } of built) {
      if (file === '404.html') continue;
      const label = sectionOfPage[file];
      const pane = /<sl-sidebar-pane.*?<\/sl-sidebar-pane>/s.exec(html)?.[0] ?? '';
      const menu = pane.indexOf('class="ncode-sections ncode-sections--menu');
      const name = pane.indexOf('class="ncode-section__name"');
      assert.ok(menu >= 0 && menu < name, `${file}: the menu lists the sections before the section's name`);
      assert.match(pane.slice(name), new RegExp(`^class="ncode-section__name"[^>]*>${label}<`), file);
      const entries = pane.slice(name, pane.indexOf('</sl-sidebar-state-persist>'));
      assert.deepEqual(
        linksIn(entries).map(([href]) => href),
        entriesOfSection[label],
        file,
      );
    }
  });
});

describe('a product site that breaks the rules of its sections', () => {
  /** Edits the product copy's site.config.json. */
  const editConfig = (edit) => (library) => {
    const path = join(library, 'docs', 'site', 'site.config.json');
    const config = JSON.parse(readFileSync(path, 'utf8'));
    edit(config, library);
    writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
  };

  it('stops on a top-level sidebar entry that is not a group', () => {
    const output = failingBuild(
      'product-entry-not-group',
      editConfig((config) => config.sidebar.push('quick-start')),
      productFixture,
    );
    assert.match(output, /docs\/site\/site\.config\.json is not a valid site configuration/);
    assert.match(output, /sidebar\[3\] must be an object, not string/);
  });

  it('stops on a section that holds only a link to another site', () => {
    const output = failingBuild(
      'product-section-link-only',
      editConfig((config) =>
        config.sidebar.push({
          label: 'Elsewhere',
          items: [{ label: 'Status', link: 'https://status.example.test/' }],
        }),
      ),
      productFixture,
    );
    assert.match(output, /docs\/site\/site\.config\.json: on a product site/);
    assert.match(output, /the section "Elsewhere" \(sidebar\[3\]\) has none/);
  });

  it('stops on a section whose folder holds no page', () => {
    const output = failingBuild(
      'product-section-no-page',
      editConfig((config, library) => {
        config.sidebar.push({ label: 'Drafts', items: [{ autogenerate: { directory: 'drafts' } }] });
        // A file whose name starts with an underscore is no page.
        mkdirSync(join(library, 'docs', 'site', 'drafts'), { recursive: true });
        writeFileSync(join(library, 'docs', 'site', 'drafts', '_notes.md'), '# Notes\n');
      }),
      productFixture,
    );
    assert.match(output, /the section "Drafts" \(sidebar\[3\]\) has none/);
  });
});

describe('a library site', () => {
  it('is built byte for byte the same whether it says kind library or leaves kind out', () => {
    const leftOut = copyOfFixture('kind-left-out');
    const library = copyOfFixture('kind-library');
    const path = join(library, 'docs', 'site', 'site.config.json');
    const config = JSON.parse(readFileSync(path, 'utf8'));
    config.kind = 'library';
    writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);

    const first = build('kind-left-out', { library: leftOut });
    const second = build('kind-library', { library });
    assert.equal(first.code, 0, first.output);
    assert.equal(second.code, 0, second.output);

    const files = (out) =>
      readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(out, join(entry.parentPath, entry.name)).split(sep).join('/'))
        .sort();
    const names = files(first.out);
    assert.deepEqual(files(second.out), names);
    for (const name of names) {
      assert.ok(readFileSync(join(first.out, name)).equals(readFileSync(join(second.out, name))), name);
    }
  });
});
