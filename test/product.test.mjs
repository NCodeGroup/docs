// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The product master page: the rule that each section holds a page, the product fixture's built pages (its sections in
// the site bar and the section being read in the navigation, and its hero drawn from its title and description when it
// has no package), the failing builds of a product's sections, the product fixture in a browser (its layout at every
// width, its site bar and navigation at 1440, 800 and 390 px), and a library built the same whether it says kind
// library or leaves kind out.
//
// The browser is the headless Chromium that the locked playwright-core names. "pnpm run browser" downloads it.
// Where it is not installed the browser checks are skipped and say so; DOCS_REQUIRE_BROWSER=1 makes that a failure,
// as CI sets it.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright-core';
import { checkLayout, sitePages } from '../src/layout/check.mjs';
import { resolveLibrary } from '../src/library.mjs';
import { checkSections } from '../src/product.mjs';
import { groupsBefore, sections } from '../src/sections.ts';
import { build, copyOfFixture, failingBuild, pages, productFixture, serve, visit } from './helpers.mjs';

const configName = 'docs/site/site.config.json';

let executable;
let missing;
try {
  const server = await chromium.launchServer();
  executable = server.process().spawnfile;
  await server.close();
} catch (error) {
  if (process.env.DOCS_REQUIRE_BROWSER)
    throw new Error(
      `DOCS_REQUIRE_BROWSER is set, but the browser did not start. Run "pnpm run browser" first.\n${error.message}`,
    );
  missing = `the browser did not start, and "pnpm run browser" installs it: ${error.message.split('\n')[0]}`;
}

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
  ['Start', `${base}`],
  ['Server', `${base}server/configure/`],
  ['Clients', `${base}clients/web/`],
];
// Each page and the section that holds it; the entries a section's navigation lists.
const sectionOfPage = {
  'index.html': 'Start',
  'start/quick-start/index.html': 'Start',
  'server/configure/index.html': 'Server',
  'server/upgrade/index.html': 'Server',
  'clients/web/index.html': 'Clients',
  'clients/console/index.html': 'Clients',
};
const entriesOfSection = {
  Start: [`${base}`, `${base}start/quick-start/`],
  Server: [`${base}server/configure/`, `${base}server/upgrade/`],
  Clients: [`${base}clients/web/`, `${base}clients/console/`, 'https://github.com/NCodeGroup/FixtureProduct/issues'],
};

/** The links of a piece of HTML, as [href, aria-current, text]. */
function linksIn(html) {
  return [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/gs)].map(([, attributes, inner]) => [
    /href="([^"]*)"/.exec(attributes)?.[1],
    /aria-current="([^"]*)"/.exec(attributes)?.[1],
    // Read the text nodes, since stripping tags in one pass can leave a tag behind.
    [...`>${inner}<`.matchAll(/>([^<>]*)</g)].map((match) => match[1]).join(''),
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
      'server/configure/index.html',
      'server/upgrade/index.html',
      'start/quick-start/index.html',
    ]);
  });

  it('draws the hero of a site without a package from its title and description, with no install command', () => {
    const html = built.find(({ file }) => file === 'index.html')?.html ?? '';
    // The head holds the headline and the description; the site bar alone names the product.
    const start = html.indexOf('class="ncode-hero not-content"');
    assert.ok(start !== -1, 'the landing page has no hero');
    const hero = html.slice(start, html.indexOf('class="ncode-hero__actions"', start));
    assert.match(hero, /^class="ncode-hero not-content"><h1 id="_top"[^>]*>One server, two clients\.<\/h1>/);
    assert.match(
      hero,
      /class="ncode-hero__tagline"[^>]*>A stand-in product with a server and two clients, laid out on the product master page\.</,
    );
    assert.doesNotMatch(hero, /FixtureProduct/);
    assert.match(/<header\b.*?<\/header>/s.exec(html)?.[0] ?? '', /FixtureProduct/);
    assert.doesNotMatch(html, /ncode-hero__install/);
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

  it('a group keeps its saved-state index on the pages of every section', () => {
    // Only Server holds a nested group, Operate, whose index in the whole navigation is 2 (Start is 0, Server 1).
    const indexesOfSection = { Start: [], Server: ['2'], Clients: [] };
    for (const { file, html } of built) {
      if (file === '404.html') continue;
      const indexes = [...html.matchAll(/<sl-sidebar-restore[^>]*data-index="(\d+)"/g)].map(([, index]) => index);
      assert.deepEqual(indexes, indexesOfSection[sectionOfPage[file]], file);
    }
  });
});

describe('a product page that no section holds', () => {
  const library = copyOfFixture('product-unlisted-page', productFixture);
  writeFileSync(
    join(library, 'docs', 'site', 'extra.mdx'),
    '---\ntitle: Release notes\n---\n\nA page the sidebar does not list.\n',
  );
  const result = build('product-unlisted-page', { library });

  it('shows the whole navigation on a page no section holds, and marks no section', () => {
    assert.equal(result.code, 0, result.output);
    const html = readFileSync(join(result.out, 'extra', 'index.html'), 'utf8');
    const links = barSections(html);
    assert.deepEqual(
      links.map(([href, , text]) => [text, href]),
      sectionLinks,
    );
    assert.deepEqual(
      links.filter(([, current]) => current === 'true'),
      [],
    );
    const pane = /<sl-sidebar-pane.*?<\/sl-sidebar-pane>/s.exec(html)?.[0] ?? '';
    assert.ok(!pane.includes('ncode-section__name'), 'the navigation names a section');
    const navigation = pane.slice(
      pane.indexOf('<sl-sidebar-state-persist'),
      pane.indexOf('</sl-sidebar-state-persist>'),
    );
    assert.deepEqual(
      linksIn(navigation).map(([href]) => href),
      [...entriesOfSection.Start, ...entriesOfSection.Server, ...entriesOfSection.Clients],
    );
    const indexes = [...html.matchAll(/<sl-sidebar-restore[^>]*data-index="(\d+)"/g)].map(([, index]) => index);
    // Start is group 0, Server 1, Operate 2 and Clients 3.
    assert.deepEqual(indexes, ['0', '1', '2', '3']);
  });
});

describe('the saved-state index of a section', () => {
  const group = (label, entries) => ({ type: 'group', label, entries, collapsed: false, badge: undefined });
  const sidebar = [group('A', []), group('B', [group('Nested', [])]), group('C', [])];

  it('a group keeps its saved-state index: groupsBefore counts the groups ahead of each section', () => {
    assert.deepEqual(
      sidebar.map((entry) => groupsBefore(sidebar, { entries: entry.entries })),
      [1, 2, 4],
    );
    // A section the sidebar does not hold counts every group.
    assert.equal(groupsBefore(sidebar, { entries: [] }), 4);
  });
});

describe('the first page of a section', () => {
  const group = (label, entries) => ({ type: 'group', label, entries, collapsed: false, badge: undefined });
  const link = (label, href) => ({ type: 'link', label, href, isCurrent: false, badge: undefined, attrs: {} });

  it('links the first page of the site past an external link, and nothing when a section holds only external links', () => {
    const found = sections([
      group('A', [link('Issues', 'https://example.test/'), link('Start', '/Base/start/')]),
      group('B', [link('Issues', 'https://example.test/'), group('Nested', [link('Inner', '/Base/inner/')])]),
      group('C', [link('Issues', 'https://example.test/'), link('Mirror', '//mirror.test/')]),
    ]);
    assert.deepEqual(
      found.map((section) => section.href),
      ['/Base/start/', '/Base/inner/', undefined],
    );
  });

  it("the build's rule and the site bar agree on which sections hold a page", () => {
    const external = { label: 'Issues', link: 'https://example.test/' };
    const home = { label: 'Home', link: '/start/' };
    const configured = [
      { label: 'Slug', items: ['index'] },
      { label: 'Site link', items: [home] },
      { label: 'External', items: [external] },
      { label: 'Folder', items: [{ autogenerate: { directory: 'guides' } }] },
      { label: 'Nested', items: [{ label: 'Group', items: [external, home] }] },
    ];
    // The route sidebar Starlight resolves the same items to.
    const routed = [
      group('Slug', [link('Home', '/')]),
      group('Site link', [link('Home', '/start/')]),
      group('External', [link('Issues', 'https://example.test/')]),
      group('Folder', [link('A', '/guides/a/')]),
      group('Nested', [group('Group', [link('Issues', 'https://example.test/'), link('Home', '/start/')])]),
    ];
    const barless = sections(routed)
      .map((section, index) => (section.href === undefined ? index : -1))
      .filter((index) => index >= 0);
    let thrown = '';
    try {
      checkSections({ configName, config: { sidebar: configured } }, [{ slug: 'index' }, { slug: 'guides/a' }]);
    } catch (error) {
      thrown = error.message;
    }
    const named = [...thrown.matchAll(/sidebar\[(\d+)\]/g)].map(([, index]) => Number(index));
    assert.deepEqual(barless, named);
    assert.deepEqual(barless, [2]);
  });
});

describe('the product fixture in a browser', { skip: executable ? false : missing }, () => {
  let out;
  let site;
  let browser;

  before(async () => {
    const result = build('product-browser', { library: productFixture });
    assert.equal(result.code, 0, result.output);
    out = result.out;
    site = await serve(out, base);
    browser = await chromium.launch();
  });

  after(async () => {
    await browser?.close();
    await site?.close();
  });

  /** A page of the built site at a window size. */
  async function open(path, width, height) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await visit(page, `${site.origin}${base}${path}`);
    await page.evaluate(() => document.fonts.ready);
    return page;
  }

  it('passes the layout check on every page at every width', async () => {
    const found = sitePages(resolveLibrary({ DOCS_LIBRARY: productFixture }), out);
    // A site with no pages would pass vacuously.
    assert.equal(found.length, 6);
    assert.deepEqual(await checkLayout({ out, base, pages: found, browser: executable }), []);
  });

  it('shows the sections in the site bar at 1440 px, the current one marked, and only its entries in the navigation', async () => {
    const page = await open('server/upgrade/', 1440, 900);
    try {
      const links = page.locator('header nav.ncode-sections a');
      assert.equal(await links.count(), 3);
      for (let index = 0; index < 3; index += 1) assert.ok(await links.nth(index).isVisible());
      const found = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('span'));
        probe.style.color = 'var(--nc-color-primary-text)';
        const accent = getComputedStyle(probe).color;
        probe.remove();
        return [...document.querySelectorAll('header nav.ncode-sections a')].map((link) => {
          const style = getComputedStyle(link);
          return {
            text: link.textContent.trim(),
            current: link.getAttribute('aria-current'),
            weight: style.fontWeight,
            edge: style.borderBottomWidth,
            edgeColour: style.borderBottomColor,
            accent,
          };
        });
      });
      const current = found.filter((link) => link.current === 'true');
      assert.deepEqual(
        current.map((link) => link.text),
        ['Server'],
      );
      assert.notEqual(current[0].accent, 'rgba(0, 0, 0, 0)', 'the brand defines no primary text colour');
      assert.deepEqual(
        { weight: current[0].weight, edge: current[0].edge, edgeColour: current[0].edgeColour },
        { weight: '600', edge: '2px', edgeColour: current[0].accent },
      );
      assert.deepEqual(
        found.filter((link) => link.current !== 'true').map((link) => link.weight),
        ['400', '400'],
      );
      assert.equal(await page.locator('.ncode-sections--menu').isVisible(), false);
      assert.equal((await page.locator('.sidebar-content .ncode-section__name').textContent()).trim(), 'Server');
      const entries = await page
        .locator('.sidebar-content a')
        .evaluateAll((all) => all.filter((link) => link.offsetParent).map((link) => link.textContent.trim()));
      assert.deepEqual(entries, ['Configure the server', 'Upgrade the server']);
      assert.ok(await page.locator('.sidebar-content summary', { hasText: 'Operate' }).isVisible());
    } finally {
      await page.context().close();
    }
  });

  it('keeps the sections in the bar beside the search at 800 px', async () => {
    const page = await open('server/upgrade/', 800, 900);
    try {
      const boxes = [];
      const links = page.locator('header nav.ncode-sections a');
      for (let index = 0; index < 3; index += 1) {
        assert.ok(await links.nth(index).isVisible());
        boxes.push(await links.nth(index).boundingBox());
      }
      const search = await page.locator('site-search button[data-open-modal]').boundingBox();
      const last = boxes[2];
      assert.ok(
        last.x + last.width <= search.x,
        `the sections reach ${last.x + last.width} px, the search starts at ${search.x} px`,
      );
      const [scroll, client] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      assert.ok(scroll <= client, `the page scrolls sideways: ${scroll} px in ${client} px`);
    } finally {
      await page.context().close();
    }
  });

  it('keeps what the search field shows inside its edge, and its keys where they fit', async () => {
    for (const width of [800, 820, 900, 1440]) {
      const page = await open('server/upgrade/', width, 900);
      try {
        const found = await page.evaluate(() => {
          const field = document.querySelector('site-search > button[data-open-modal]');
          const border = Number.parseFloat(getComputedStyle(field).borderRightWidth);
          const edge = field.getBoundingClientRect().right - border;
          const shown = [...field.children].filter((part) => part.getClientRects().length > 0);
          return {
            past: shown.filter((part) => part.getBoundingClientRect().right > edge + 0.5).map((part) => part.localName),
            keys: shown.some((part) => part.localName === 'kbd'),
          };
        });
        assert.deepEqual(found.past, [], `at ${width} px these reach past the search field's edge`);
        if (width === 1440) assert.ok(found.keys, 'the search field shows no keys at 1440 px');
      } finally {
        await page.context().close();
      }
    }
  });

  it('lists the sections above the entries in the menu at 390 px', async () => {
    const page = await open('clients/web/', 390, 844);
    try {
      assert.equal(await page.locator('header nav.ncode-sections').isVisible(), false);
      await page.locator('.sl-menu-button').click();
      const menu = page.locator('.ncode-sections--menu');
      await menu.waitFor({ state: 'visible' });
      const links = menu.locator('a');
      assert.equal(await links.count(), 3);
      const marked = await links.evaluateAll((all) =>
        all.filter((link) => link.getAttribute('aria-current') === 'true').map((link) => link.textContent.trim()),
      );
      assert.deepEqual(marked, ['Clients']);
      const name = page.locator('.ncode-section__name');
      assert.equal((await name.textContent()).trim(), 'Clients');
      const above = await menu.boundingBox();
      const below = await name.boundingBox();
      assert.ok(
        above.y + above.height <= below.y,
        `the menu ends at ${above.y + above.height} px, the name starts at ${below.y} px`,
      );
    } finally {
      await page.context().close();
    }
    for (const file of Object.keys(sectionOfPage)) {
      const phone = await open(file.replace(/index\.html$/, ''), 390, 844);
      try {
        const [scroll, client] = await phone.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.clientWidth,
        ]);
        assert.ok(scroll <= client, `${file} scrolls sideways on a phone: ${scroll} px in ${client} px`);
      } finally {
        await phone.context().close();
      }
    }
  });
});

describe('a product section whose name takes more than one line', { skip: executable ? false : missing }, () => {
  it('fails the layout check, once at each width of the rail', async () => {
    const library = copyOfFixture('product-section-name', productFixture);
    const file = join(library, 'docs', 'site', 'site.config.json');
    const config = JSON.parse(readFileSync(file, 'utf8'));
    const label = 'A section whose name is too long for one line';
    // The navigation names the section being read above its entries.
    config.sidebar.find((section) => section.label === 'Server').label = label;
    writeFileSync(file, JSON.stringify(config, null, 2));
    const result = build('product-section-name', { library });
    assert.equal(result.code, 0, result.output);
    const problems = await checkLayout({
      out: result.out,
      base,
      browser: executable,
      pages: [{ name: 'docs/site/server/configure.mdx', path: 'server/configure/' }],
      library: resolveLibrary({ DOCS_LIBRARY: library }),
    });
    assert.deepEqual(
      problems,
      [1440, 1280, 1024].map((width) => ({
        page: 'docs/site/site.config.json',
        width,
        element: `sidebar label "${label}"`,
        problem: 'takes 2 lines in the navigation: give its group a shorter "label"',
      })),
    );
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
