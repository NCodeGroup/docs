// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A site's API reference as the build writes it and a browser shows it: the fixture's own packages, and the made-up
// model for what they don't have. The links leave the base path nowhere, and each part has the markup the brand's
// css/reference.css styles.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright-core';
import { checkLayout, sitePages } from '../src/layout/check.mjs';
import { resolveLibrary } from '../src/library.mjs';
import { referencePages } from '../src/reference/pages.mjs';
import { filterIndex } from '../src/reference/tree.mjs';
import { build, copyOfFixture, fixture, fixtureModel, page, productFixture, serve, visit } from './helpers.mjs';
import { longNamesModel, madeUpModel, paragraph } from './made-up-reference.mjs';

const BASE = '/Fixture/';
const VAULT = 'reference/api/ncode-fixture/vault/';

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

/** Writes a model, the made-up one by default, once `change` has edited it, and gives its file. */
function modelFile(name, change = () => {}, model = madeUpModel()) {
  change(model);
  const file = join(copyOfFixture(`${name}-model`), 'model.json');
  writeFileSync(file, JSON.stringify(model));
  return file;
}

/** The HTML of a built page. */
const read = (out, path) => readFileSync(join(out, path, 'index.html'), 'utf8');
/** What stands between the page's content element and its footer. */
const content = (html) => html.slice(html.indexOf('sl-markdown-content'), html.lastIndexOf('</main>'));
/** Markup as one line, without Astro's own marks. */
const flat = (html) => html.replace(/ data-astro-[\w-]+(="[^"]*")?/g, '').replace(/\s+/g, ' ');

describe("the fixture's API reference", () => {
  let out;
  before(() => {
    const result = build('reference', { args: ['--reference', fixtureModel] });
    assert.equal(result.code, 0, result.output);
    out = result.out;
  });

  it('has a page for each namespace and each type, at the addresses ADR-1042 gives', () => {
    for (const path of [
      '',
      'ncode-fixture/',
      'ncode-fixture/ivaultledger/',
      'ncode-fixture/sealreceipt/',
      'ncode-fixture/typedvault-1/',
      'ncode-fixture/vault/',
      'ncode-fixture/vaultmembers/',
      'ncode-fixture/vaultstates/',
      'ncode-fixture-streams/',
      'ncode-fixture-streams/vaultstreammode/',
      'ncode-fixture-streams/vaultstreams/',
      'ncode-fixture-streams-framing/',
      'ncode-fixture-streams-framing/pinnedvaultframewrittentostreamnotificationhandler/',
      'ncode-fixture-streams-framing/vaultframe/',
    ])
      assert.ok(existsSync(join(out, 'reference/api', path, 'index.html')), `${path} was not built`);
  });

  it("is one entry at the end of the navigation's last group, which leads to its index", () => {
    const html = flat(read(out, 'start/quick-start/'));
    const start = html.indexOf('id="starlight__sidebar"');
    const navigation = html.slice(start, html.indexOf('</nav>', start));
    const links = [...navigation.matchAll(/href="(\/Fixture\/reference\/[^"]*)"/g)].map(([, href]) => href);
    assert.deepEqual(links, [
      '/Fixture/reference/at-a-glance/',
      '/Fixture/reference/behaviour/',
      '/Fixture/reference/api/',
    ]);
    assert.match(navigation, /href="\/Fixture\/reference\/api\/"[^>]*> ?<span>API reference<\/span>/);
    assert.ok(!html.includes('class="ncode-rail"'), "a guide's page shows the reference's rail");
  });

  it('shows on its pages its own rail in the place of the navigation: the way back, its name and its tree', () => {
    const html = flat(read(out, VAULT));
    const start = html.indexOf('id="starlight__sidebar"');
    const rail = html.slice(start, html.indexOf('</nav>', html.indexOf('class="ncode-rail"')));
    assert.ok(!rail.includes('class="top-level'), "the rail holds the site's navigation");
    assert.ok(
      rail.includes(
        '<a class="refscope__back" href="/Fixture/"><svg aria-hidden="true"><use href="#i-arrow-left"></use></svg>Guides and concepts</a>',
      ),
    );
    assert.ok(rail.includes('<h2 class="refscope__title" id="ncode-reference-title">API reference</h2>'));
    // The branches that hold the page are open and marked, and the rest closed.
    assert.match(
      rail,
      /<details class="reftree__branch" open> ?<summary class="reftree__row reftree__row--trail">(?:(?!<\/summary>).)*<span class="reftree__label">NCode\.Fixture<\/span>/,
    );
    assert.match(
      rail,
      /<details class="reftree__branch"> ?<summary class="reftree__row">(?:(?!<\/summary>).)*<span class="reftree__label">Streams<\/span>/,
    );
    assert.ok(
      rail.includes(
        '<a class="reftree__link" href="/Fixture/reference/api/ncode-fixture/vault/" aria-current="page"><svg class="refglyph" role="img" aria-label="class"><title>class</title><use href="#i-kind-class"></use></svg><span class="reftree__label">Vault</span></a>',
      ),
    );
    // The page holds the symbols of the brand's sprite that the rail draws, and no other.
    for (const name of [
      'arrow-left',
      'chevron-down',
      'chevron-right',
      'close',
      'funnel',
      'kind-class',
      'kind-struct',
      'kind-interface',
      'kind-record',
      'kind-enum',
      'kind-delegate',
      'kind-extensions',
    ])
      assert.ok(rail.includes(`<symbol id="i-${name}"`), `the rail lacks the symbol i-${name}`);
    assert.equal(rail.split('<symbol ').length - 1, 12);
  });

  it("keeps each branch's state under a number after those of the navigation's groups", () => {
    const restores = (html) =>
      [...html.matchAll(/<sl-sidebar-restore data-index="(\d+)"/g)].map(([, index]) => Number(index));
    const groups = restores(read(out, 'start/quick-start/'));
    assert.deepEqual(groups, [...groups.keys()]);
    assert.deepEqual(restores(read(out, VAULT)), [groups.length, groups.length + 1, groups.length + 2]);
  });

  it('heads a type with its kind, its summary and the facts, each a link', () => {
    const html = flat(read(out, VAULT));
    assert.match(html, /<h1 id="_top">Vault <span class="refkind">class<\/span><\/h1>/);
    assert.match(html, /<p class="ncode-lead">Holds a secret in a pinned buffer/);
    assert.match(
      html,
      /<dt>Namespace<\/dt><dd><a href="\/Fixture\/reference\/api\/ncode-fixture\/">NCode\.Fixture<\/a>/,
    );
    assert.match(html, /<dt>Package<\/dt><dd><a href="https:\/\/www\.nuget\.org\/packages\/NCode\.Fixture">/);
    assert.match(
      html,
      /<dt>Source<\/dt><dd><a href="https:\/\/github\.com\/NCodeGroup\/Fixture\/blob\/[^/]+\/src\/NCode\.Fixture\/Vault\.cs#L\d+-L\d+">Vault\.cs<\/a>/,
    );
    // A guide's link takes the words of the page's title, and the page's own address the base.
    assert.match(html, /<dt>Guide<\/dt><dd><a href="\/Fixture\/concepts\/how-sealing-works\/">How sealing works<\/a>/);
    assert.match(html, /<title>Vault class \| /);
    assert.doesNotMatch(html, /Edit this page|Edit page/);
  });

  it('opens a page of a namespace or a type with its breadcrumb, above its title: package, namespace and type', () => {
    const crumb = (path) => {
      const html = flat(read(out, path));
      const start = html.indexOf('<nav class="refpath"');
      assert.ok(start < 0 || start < html.indexOf('<h1 id="_top">'), `the breadcrumb of ${path} is under its title`);
      return start < 0 ? undefined : html.slice(start, html.indexOf('</nav>', start) + '</nav>'.length);
    };
    const nav = (items) =>
      `<nav class="refpath" aria-label="Breadcrumb"><ol class="refpath__list">${items.map((item) => `<li class="refpath__item">${item}</li>`).join('')}</ol></nav>`;
    const link = (path, name) => `<a class="refpath__link" href="/Fixture/reference/api/${path}">${name}</a>`;
    assert.equal(
      crumb(VAULT),
      nav([
        `${link('#ncode-fixture', 'NCode.Fixture')} <span class="refkind">package</span>`,
        link('ncode-fixture/', 'NCode.Fixture'),
        '<span aria-current="page">Vault</span>',
      ]),
    );
    // A namespace that two packages declare names both, and a type names its own.
    assert.equal(
      crumb('reference/api/ncode-fixture-streams/'),
      nav([
        `${link('#ncode-fixture', 'NCode.Fixture')}, ${link('#ncode-fixture-streams', 'NCode.Fixture.Streams')} <span class="refkind">packages</span>`,
        '<span aria-current="page">NCode.Fixture.Streams</span>',
      ]),
    );
    assert.equal(
      crumb('reference/api/ncode-fixture-streams/vaultstreammode/'),
      nav([
        `${link('#ncode-fixture', 'NCode.Fixture')} <span class="refkind">package</span>`,
        link('ncode-fixture-streams/', 'NCode.Fixture.Streams'),
        '<span aria-current="page">VaultStreamMode</span>',
      ]),
    );
    assert.equal(crumb('reference/api/'), undefined);
  });

  it("writes beside its pages the index its rail's filter searches", () => {
    const written = JSON.parse(readFileSync(join(out, 'reference/api/filter.json'), 'utf8'));
    assert.deepEqual(written, filterIndex(referencePages(JSON.parse(readFileSync(fixtureModel, 'utf8'))).pages));
    assert.ok(written.types.some(({ name }) => name === 'VaultFrame'));
  });

  it("writes a declaration as the brand's quiet listing, each type it names a link", () => {
    const html = read(out, VAULT);
    assert.match(
      html,
      /<pre class="refdecl wide not-content"[^>]*><code><span class="line"><span class="tk-k">public<\/span> <span class="tk-k">sealed class<\/span> <span class="tk-t">Vault<\/span> : <a href="https:\/\/learn\.microsoft\.com\/dotnet\/api\/system\.idisposable"><span class="tk-t">IDisposable<\/span><\/a><\/span><\/code><\/pre>/,
    );
  });

  it('gives a member its anchor, its source and its parts', () => {
    const html = flat(content(read(out, VAULT)));
    const rent = html.slice(html.indexOf('id="rent-int-out-span-byte"'), html.indexOf('id="wrap-span-byte"'));
    assert.match(rent, /^id="rent-int-out-span-byte"> ?<span>Rent\(int, out Span&lt;byte&gt;\)<\/span>/);
    assert.match(rent, /<a class="refmember__source" href="[^"]+Vault\.cs#L\d+-L\d+" aria-label="Source of Rent/);
    assert.deepEqual(
      [...rent.matchAll(/<h4 class="refpart"[^>]*>([^<]+)</g)].map(([, title]) => title),
      ['Parameters', 'Returns', 'Exceptions'],
    );
    assert.match(
      rent,
      /out <a href="https:\/\/learn\.microsoft\.com\/dotnet\/api\/system\.span-1">Span&lt;byte&gt;<\/a>/,
    );
    assert.match(rent, /<a href="\/Fixture\/reference\/api\/ncode-fixture\/vault\/">Vault<\/a>: the vault that/);
  });

  it('links a member that the documentation names to its anchor, on the same page or on another', () => {
    const vault = '/Fixture/reference/api/ncode-fixture/vault/';
    const html = flat(content(read(out, VAULT)));
    assert.ok(html.includes(`<a href="${vault}#dispose"><code>Vault.Dispose()</code></a>`));
    assert.ok(
      html.includes(`<a href="${vault}#rent-int-out-span-byte"><code>Vault.Rent(int, out Span&lt;byte&gt;)</code></a>`),
    );
    const ledger = flat(content(read(out, 'reference/api/ncode-fixture/vaultledger/')));
    assert.match(ledger, /<a href="\/Fixture\/reference\/api\/ncode-fixture\/vaultledger\/#clear"><code>/);
  });

  it('lists the members other types declare for a type, and links each to its section', () => {
    const html = flat(content(read(out, VAULT)));
    assert.match(
      html,
      /<a href="\/Fixture\/reference\/api\/ncode-fixture-streams\/vaultstreams\/#[\w-]+">WriteTo\(Stream\)<\/a><span class="reflist__from">VaultStreams<\/span>/,
    );
  });

  it('writes an extension block with its receiver', () => {
    const html = flat(content(read(out, 'reference/api/ncode-fixture/vaultmembers/')));
    assert.match(html, /<h2 id="extensions-for-vault">Extensions for Vault<\/h2>/);
    assert.match(html, /<h2 id="extensions-for-readonlyspan-t">Extensions for ReadOnlySpan&lt;T&gt;<\/h2>/);
    assert.match(html, /<h4 class="refpart"[^>]*>Receiver<\/h4>/);
    assert.match(html, /<span>KeyLength <span class="refkind">static property<\/span><\/span>/);
  });

  it('marks an obsolete value of an enum, and says what to use', () => {
    const html = flat(content(read(out, 'reference/api/ncode-fixture/vaultstates/')));
    assert.match(html, /<tr id="sealedandreading">.*<span class="refmark refmark--obsolete">Obsolete<\/span>/);
    assert.match(html, /It is obsolete, and code that uses it gets a warning: Combine Sealed and Reading\./);
  });

  it("loads the brand's stylesheet for it, which a site without a reference does not", () => {
    const styles = (html) =>
      [...html.matchAll(/<link rel="stylesheet" href="\/Fixture(\/[^"]+\.css)"/g)].map(([, href]) => href);
    const loaded = (folder) =>
      styles(read(folder, 'start/quick-start/')).some((href) =>
        readFileSync(join(folder, href), 'utf8').includes('.refdecl'),
      );
    assert.equal(loaded(out), true);
    const library = copyOfFixture('reference-none');
    const file = join(library, 'docs/site/site.config.json');
    const config = JSON.parse(readFileSync(file, 'utf8'));
    delete config.apiReference;
    writeFileSync(file, JSON.stringify(config));
    const plain = build('reference-none', { library });
    assert.equal(plain.code, 0, plain.output);
    assert.equal(loaded(plain.out), false);
    assert.equal(existsSync(join(plain.out, 'reference/api')), false);
  });

  describe('in a browser', { skip: missing ?? false }, () => {
    let site;
    let browser;
    before(async () => {
      site = await serve(out, BASE);
      browser = await chromium.launch();
    });
    after(async () => {
      await browser?.close();
      await site?.close();
    });

    it('has every page in its column at every width', async () => {
      const pages = sitePages(resolveLibrary({ DOCS_LIBRARY: fixture }), out);
      assert.ok(pages.some(({ name, path }) => path === VAULT && name === `/${VAULT}`));
      assert.deepEqual(await checkLayout({ out, base: BASE, pages, browser: executable }), []);
    });

    it('opens and closes a branch, and keeps its state from page to page', async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const framing = () => tab.locator('.reftree__row > .reftree__label', { hasText: 'Framing' }).isVisible();
      await visit(tab, `${site.origin}${BASE}${VAULT}`);
      assert.equal(await framing(), false);
      await tab.locator('.reftree__row', { hasText: 'Streams' }).click();
      assert.equal(await framing(), true);
      await visit(tab, `${site.origin}${BASE}reference/api/ncode-fixture/sealreceipt/`);
      assert.equal(await framing(), true);
      await tab.locator('.reftree__row', { hasText: 'Streams' }).click();
      assert.equal(await framing(), false);
      await tab.close();
    });

    it("draws the tree's rows with the brand's parts, each name on one line, a long one cut", async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await visit(tab, `${site.origin}${BASE}reference/api/ncode-fixture-streams-framing/vaultframe/`);
      const row = await tab.evaluate(() => {
        const link = document.querySelector('.reftree__link[aria-current="page"]');
        const label = document.querySelector('.reftree__link[href$="handler/"] > .reftree__label');
        const glyph = link.querySelector('.refglyph').getBoundingClientRect();
        return {
          display: getComputedStyle(link).display,
          glyph: [glyph.width, glyph.height],
          lines: new Set([...label.getClientRects()].map(({ top }) => Math.round(top))).size,
          cut: label.scrollWidth > label.clientWidth,
          ellipsis: getComputedStyle(label).textOverflow,
        };
      });
      assert.deepEqual(row, { display: 'grid', glyph: [16, 16], lines: 1, cut: true, ellipsis: 'ellipsis' });
      await tab.close();
    });

    it('narrows the tree by a type and by a member as the reader types, and gives it back once cleared', async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await visit(tab, `${site.origin}${BASE}${VAULT}`);
      const field = tab.locator('.reffilter__field');
      const note = tab.locator('.reffilter__note');
      const shown = () =>
        tab
          .locator('.reftree .reftree__label')
          .evaluateAll((labels) => labels.filter((label) => label.checkVisibility()).map((label) => label.textContent));
      const focused = () => field.evaluate((element) => element === document.activeElement);
      const everything = await shown();
      // `/` focuses the field, which the script shows.
      await tab.keyboard.press('/');
      assert.equal(await focused(), true);
      await field.fill('VaultStreamMode');
      await tab.waitForFunction(() => document.querySelector('.reffilter__note').textContent !== '');
      assert.deepEqual(await shown(), ['NCode.Fixture', 'Streams', 'VaultStreamMode']);
      assert.equal(await note.textContent(), '1 type matches “VaultStreamMode”.');
      assert.equal(await tab.locator('.reftree__match').textContent(), 'VaultStreamMode');
      await field.fill('maxlength');
      assert.deepEqual(await shown(), ['NCode.Fixture', 'Vault', 'Vault.MaxLength']);
      assert.equal(await note.textContent(), '1 member matches “maxlength”.');
      await field.fill('zeroize');
      assert.equal(await tab.locator('.reftree').isVisible(), false);
      assert.equal(
        await note.textContent(),
        'No type or member matches “zeroize”. Clear the filter to see every type.',
      );
      await tab.locator('.reffilter__clear').click();
      assert.deepEqual(await shown(), everything);
      assert.equal(await note.textContent(), '');
      assert.equal(await focused(), true);
      await tab.close();
    });

    it('says when the filter cannot load its index, logs why, and loads it on the next try', async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const logged = tab
        .waitForEvent('console', {
          predicate: (message) =>
            message.type() === 'error' && message.text().startsWith("The filter's index did not load:"),
          timeout: 5000,
        })
        .then(
          () => true,
          () => false,
        );
      await visit(tab, `${site.origin}${BASE}${VAULT}`);
      // Set after the visit, so it runs before the route the visit sets, which lets the site's own requests through.
      await tab.route('**/reference/api/filter.json', (route) => route.fulfill({ status: 500 }));
      const field = tab.locator('.reffilter__field');
      const note = tab.locator('.reffilter__note');
      await field.fill('VaultStreamMode');
      await tab.waitForFunction(() => document.querySelector('.reffilter__note').textContent !== '');
      assert.equal(await note.textContent(), 'The filter could not load its index: type to try again.');
      assert.equal(await logged, true, 'the filter does not log why its index did not load');
      await tab.unroute('**/reference/api/filter.json');
      await field.fill('maxlength');
      await tab.waitForFunction(() => document.querySelector('.reffilter__note').textContent.includes('maxlength'));
      assert.equal(await note.textContent(), '1 member matches “maxlength”.');
      await tab.close();
    });

    it('cuts a name that its focused row lets out again on Escape, until the focus leaves the row', async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await visit(tab, `${site.origin}${BASE}reference/api/ncode-fixture-streams-framing/vaultframe/`);
      const cut = () => tab.locator('.reftree').evaluate((tree) => tree.classList.contains('reftree--cut'));
      await tab.locator('.reftree__link[href$="handler/"]').focus();
      await tab.keyboard.press('Escape');
      assert.equal(await cut(), true);
      await tab.keyboard.press('Tab');
      assert.equal(await cut(), false);
      await tab.close();
    });

    it('cuts a name that its hovered row lets out again on Escape, until the pointer leaves the row', async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await visit(tab, `${site.origin}${BASE}reference/api/ncode-fixture-streams-framing/vaultframe/`);
      const cut = () => tab.locator('.reftree').evaluate((tree) => tree.classList.contains('reftree--cut'));
      await tab.locator('.reftree__link[href$="handler/"]').hover();
      await tab.keyboard.press('Escape');
      assert.equal(await cut(), true, 'Escape does not cut the name of a hovered row');
      await tab.mouse.move(0, 0);
      assert.equal(await cut(), false);
      await tab.close();
    });

    it('lets a name out again when the pointer reaches its row after Escape cut the names', async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await visit(tab, `${site.origin}${BASE}reference/api/ncode-fixture-streams-framing/vaultframe/`);
      const cut = () => tab.locator('.reftree').evaluate((tree) => tree.classList.contains('reftree--cut'));
      // Two clicks leave the branch as it was and the focus on its row, which a click doesn't make :focus-visible,
      // so Escape cuts the names from inside the tree while the pointer is outside it.
      const streams = tab.locator('.reftree__row', { hasText: 'Streams' });
      await streams.click();
      await streams.click();
      await tab.mouse.move(0, 0);
      await tab.keyboard.press('Escape');
      assert.equal(await cut(), true, 'Escape does not cut the names of a tree that holds the focus');
      await tab.locator('.reftree__link[href$="handler/"]').hover();
      assert.equal(await cut(), false, 'a row the pointer reaches after Escape keeps its name cut');
      await tab.close();
    });

    it("leads from a member that matches to its anchor on its type's page", async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await visit(tab, `${site.origin}${BASE}reference/api/ncode-fixture/sealreceipt/`);
      await tab.locator('.reffilter__field').fill('maxlength');
      await tab.locator('.reftree__link', { hasText: 'Vault.MaxLength' }).click();
      await tab.waitForURL(/\/reference\/api\/ncode-fixture\/vault\/#maxlength$/);
      assert.equal(await tab.evaluate(() => document.getElementById('maxlength') !== null), true);
      await tab.close();
    });

    it('opens and closes the tree without a script, and hides the filter, which needs one', async () => {
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
      const tab = await context.newPage();
      await visit(tab, `${site.origin}${BASE}${VAULT}`);
      assert.equal(await tab.locator('.reffilter').isVisible(), false);
      await tab.locator('.reftree__row', { hasText: 'Streams' }).click();
      assert.equal(await tab.locator('.reftree__row > .reftree__label', { hasText: 'Framing' }).isVisible(), true);
      await context.close();
    });

    it('starts each part one bleed before the text, and what the part holds at the text', async () => {
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ]) {
        const tab = await browser.newPage({ viewport: { width, height } });
        await visit(tab, `${site.origin}${BASE}${VAULT}`);
        const starts = await tab.evaluate(() => {
          const left = (selector) => document.querySelector(selector).getBoundingClientRect().left;
          return {
            text: left('.sl-markdown-content > p'),
            declaration: left('.refdecl'),
            code: left('.refdecl .line'),
            listing: left('.reflisting'),
            table: left('.tableframe'),
            list: left('.reflist'),
            name: left('.reflist__name a'),
          };
        });
        for (const part of ['declaration', 'listing', 'table', 'list'])
          assert.ok(
            Math.abs(starts.text - starts[part] - 20) < 1.5,
            `${part} at ${width} px: ${JSON.stringify(starts)}`,
          );
        for (const part of ['code', 'name'])
          assert.ok(Math.abs(starts.text - starts[part]) < 1.5, `${part} at ${width} px: ${JSON.stringify(starts)}`);
        await tab.close();
      }
    });

    it('reports a part that leaves the room it has', async () => {
      const broken = build('reference-wide', { args: ['--reference', fixtureModel] });
      assert.equal(broken.code, 0, broken.output);
      const file = join(broken.out, VAULT, 'index.html');
      writeFileSync(
        file,
        readFileSync(file, 'utf8').replace(
          '</head>',
          '<style>.sl-markdown-content > .refdecl.wide { margin-inline-start: -60px; }</style></head>',
        ),
      );
      const problems = await checkLayout({
        out: broken.out,
        base: BASE,
        pages: [{ name: `/${VAULT}`, path: VAULT }],
        browser: executable,
      });
      assert.ok(problems.length > 0);
      assert.ok(
        problems.every(({ element }) => element.includes('refdecl')),
        JSON.stringify(problems),
      );
    });
  });
});

describe('an API reference of what the fixture has none of', () => {
  let out;
  before(() => {
    const result = build('reference-made-up', { args: ['--reference', modelFile('reference-made-up')] });
    assert.equal(result.code, 0, result.output);
    out = result.out;
  });
  const at = (path) => flat(read(out, `reference/api/${path}/`));

  it('draws every block of a documentation comment', () => {
    const html = content(at('made-up/box-1'));
    assert.match(html, /<strong>Never<\/strong> share a box: <em>each<\/em> thread has its own\.<br>/);
    // A link with no words of its own takes the title of the page it leads to.
    assert.match(html, /<a href="\/Fixture\/start\/quick-start\/">Quick start<\/a>, /);
    assert.match(
      html,
      /<a href="https:\/\/example\.test\/a\?b=1&(?:#38|amp);c=2">elsewhere<\/a>, <code>value<\/code> and /,
    );
    // The words an author gave a reference are a link to the page of what it names.
    assert.match(html, /and <a href="\/Fixture\/reference\/api\/made-up\/box-1-lid\/">its lid<\/a>\./);
    assert.match(
      html,
      /<ol> ?<li><strong>Open<\/strong>: <p>Take the lid off\.<\/p>.*<li><strong>Close<\/strong><\/li>/,
    );
    assert.match(html, /<th scope="col">Size<\/th><th scope="col">Fits<\/th>/);
    assert.match(html, /<th scope="row">Small<\/th><td>A key\.<\/td>/);
    assert.match(html, /data-language="json"/);
    assert.match(html, /Declaration<\/h2>/);
    assert.match(html, /<p>A second paragraph\.<\/p>/);
  });

  it('says in words that a type is experimental and what an obsolete member means for code that uses it', () => {
    const html = at('made-up/box-1');
    assert.match(
      html,
      /<h1 id="_top">Box&lt;T&gt; <span class="refkind">class<\/span> <span class="refmark refmark--experimental">Experimental<\/span><\/h1>/,
    );
    assert.match(html, /gets the diagnostic <code>MADE001<\/code> until it suppresses it\./);
    assert.match(html, /<span>Close\(\) <span class="refmark refmark--obsolete">Obsolete<\/span><\/span>/);
    assert.match(
      html,
      /id="close".*<a class="refmember__source".*?It is obsolete, and code that uses it doesn't compile\./,
    );
    assert.match(at('made-up'), /Size<\/a> <span class="refmark refmark--obsolete">Obsolete<\/span>/);
  });

  it('gives a member every part it documents, and a value its further paragraphs', () => {
    const html = content(at('made-up/box-1'));
    const open = html.slice(html.indexOf('id="open-tkey"'), html.indexOf('id="open-int-string"'));
    assert.deepEqual(
      [...open.matchAll(/<h4 class="refpart"[^>]*>([^<]+)</g)].map(([, title]) => title),
      ['Type parameters', 'Returns', 'Remarks', 'Example', 'See also'],
    );
    assert.match(
      html,
      /<h4 class="refpart">Property value<\/h4> ?<p><code>T<\/code>: the value there\.<\/p> ?<p>It may be null\.<\/p>/,
    );
    assert.match(
      html,
      /<li><a href="https:\/\/example\.test\/boxes">https:\/\/<wbr>example\.<wbr>test\/<wbr>boxes<\/a><\/li>/,
    );
    assert.match(
      html,
      /<li><a href="https:\/\/learn\.microsoft\.com\/dotnet\/api\/system\.lazy-1"><code>Lazy&lt;T&gt;<\/code><\/a><\/li>/,
    );
  });

  it('draws a delegate, a nested type, a shared namespace and the types of no namespace', () => {
    const delegate = content(at('made-up/opener'));
    assert.match(
      delegate,
      /ref readonly <a href="https:\/\/learn\.microsoft\.com\/dotnet\/api\/system\.int32">int<\/a>/,
    );
    assert.match(delegate, /bool<\/a>: whether it opened\./);
    assert.match(at('made-up/box-1-lid'), /<h1 id="_top">Box&lt;T&gt;\.Lid /);
    assert.match(at('made-up'), /<dt>Package<\/dt><dd>.*>Made\.Up<\/a>.*<dt>Package<\/dt><dd>.*>Made\.Up\.More<\/a>/);
    assert.match(at('global'), /<h1 id="_top">Global namespace /);
    assert.match(at('global/helpers'), /<meta name="description" content="The public API of Helpers\."/);
  });

  it('has every page in its column at every width', { skip: missing ?? false }, async () => {
    const pages = sitePages(resolveLibrary({ DOCS_LIBRARY: fixture }), out).filter(({ name }) => name.startsWith('/'));
    assert.equal(pages.length, 11);
    assert.deepEqual(await checkLayout({ out, base: BASE, pages, browser: executable }), []);
  });
});

describe('an API reference of long names', () => {
  let out;
  before(() => {
    const model = modelFile('reference-long-names', undefined, longNamesModel());
    const result = build('reference-long-names', { args: ['--reference', model] });
    assert.equal(result.code, 0, result.output);
    out = result.out;
  });
  const at = (path) => flat(read(out, `reference/api/${path}/`));

  it('fits its column at every width, or wraps inside it', { skip: missing ?? false }, async () => {
    const pages = sitePages(resolveLibrary({ DOCS_LIBRARY: fixture }), out).filter(({ name }) => name.startsWith('/'));
    assert.equal(pages.length, 7);
    assert.deepEqual(await checkLayout({ out, base: BASE, pages, browser: executable }), []);
  });

  it('breaks a long name between its words, in a heading, a list and a table', () => {
    const name =
      'Add<wbr>Remote<wbr>Container<wbr>Provider<wbr>If<wbr>It<wbr>Is<wbr>Configured<wbr>And<wbr>Reachable(<wbr>IConfiguration)';
    const registration = at('made-up-remoteproviders-configuration/defaultregistration');
    assert.ok(registration.includes(`<span>${name} <span class="refkind">method</span></span>`));
    assert.ok(at('made-up/containerregistrationbuilder').includes(`">${name}</a><span class="reflist__from">`));
    const protector = at('another-library-remoteproviders-facades/icontainermaterialprotector');
    assert.match(protector, /<th scope="row"><code>protected<wbr>Container<wbr>Destination<\/code><\/th>/);
    assert.match(protector, /<code>ArgumentOutOfRangeException<\/code>/);
    assert.match(protector, /<code>Remote<wbr>Container<wbr>Provider<wbr>Unavailable<wbr>Exception<\/code>/);
  });
});

describe('a site with an API reference', () => {
  /** Builds a copy of the fixture with one more page, and the fixture's own reference. */
  const withPage = (name, body) => {
    const library = copyOfFixture(name);
    writeFileSync(join(library, 'docs/site/guides/linked.md'), page(body));
    return build(name, { library, args: ['--reference', fixtureModel] });
  };

  it('links its pages from a page of the site, by a page and by a member', () => {
    const result = withPage(
      'reference-linked',
      'See [`Vault`](/reference/api/ncode-fixture/vault/) and [its limit](/reference/api/ncode-fixture/vault/#maxlength).',
    );
    assert.equal(result.code, 0, result.output);
    assert.match(
      read(result.out, 'guides/linked/'),
      /href="\/Fixture\/reference\/api\/ncode-fixture\/vault\/#maxlength"/,
    );
  });

  it('stops the build on a link to a page or a member the reference does not have', () => {
    const result = withPage(
      'reference-dead',
      'See [one](/reference/api/ncode-fixture/nope/) and [another](/reference/api/ncode-fixture/vault/#nope).',
    );
    assert.notEqual(result.code, 0);
    assert.match(result.output, /\/Fixture\/reference\/api\/ncode-fixture\/nope\/\n.*╰── invalid link/);
    assert.match(result.output, /\/Fixture\/reference\/api\/ncode-fixture\/vault\/#nope\n.*╰── invalid link/);
  });

  it('stops the build on a link of the documentation to a heading a page of the site does not have', () => {
    const model = modelFile('reference-anchor', ({ packages }) => {
      packages[0].namespaces[1].types[0].documentation.remarks = [
        paragraph({ kind: 'link', href: '/start/quick-start/#nowhere' }),
      ];
    });
    const result = build('reference-anchor', { args: ['--reference', model] });
    assert.notEqual(result.code, 0);
    assert.match(
      result.output,
      /A link of the API reference names a heading that the page it leads to does not have:\n {2}\/reference\/api\/global\/helpers\/index\.html links to \/Fixture\/start\/quick-start\/#nowhere/,
    );
  });

  it('stops the build on a model of another version, which DOCS_REFERENCE may name too', () => {
    const model = modelFile('reference-version', (changed) => {
      changed.version = 3;
    });
    const result = build('reference-version', { env: { DOCS_REFERENCE: model } });
    assert.notEqual(result.code, 0);
    assert.match(result.output, /has version 3, and this toolchain draws version 2/);
  });

  it('may be a product, whose last section then holds the reference', () => {
    // The product has none of the pages the made-up documentation links to.
    const model = modelFile('reference-product', ({ packages }) => {
      packages[0].namespaces[0].types[0].documentation = {};
    });
    const result = build('reference-product', { library: productFixture, args: ['--reference', model] });
    assert.equal(result.code, 0, result.output);
    assert.ok(existsSync(join(result.out, 'reference/api/made-up/box-1/index.html')));
    // Below 50rem, a page of the reference lists the product's sections above its rail, as every other page does.
    const html = flat(read(result.out, 'reference/api/made-up/box-1/'));
    const menu = html.indexOf('<nav class="ncode-sections ncode-sections--menu');
    assert.ok(
      menu >= 0 && html.indexOf('<nav class="ncode-rail"', menu) > menu,
      'a reference page of a product lacks its sections above the rail',
    );
  });
});
