// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The layout check: a Chromium-based browser driven over its DevTools pipe opens a page at a width, the check finds
// the browser and the built pages, measures each page at each width and words what it found, and "site.mjs check"
// runs it from the command line. A browser that does not start is reported by name.
//
// The browser is the headless Chromium that the locked playwright-core names. "pnpm run browser" downloads it.
// Where it is not installed the tests are skipped and say so; DOCS_REQUIRE_BROWSER=1 makes that a failure,
// as CI sets it.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { before, describe, it } from 'node:test';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { launchBrowser } from '../src/layout/browser.mjs';
import { checkLayout, findBrowser, htmlFiles, labelOwner, layoutMessage, sitePages } from '../src/layout/check.mjs';
import { resolveLibrary } from '../src/library.mjs';
import { build, copyOfFixture, fixture, root, work } from './helpers.mjs';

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

describe('the layout check', { skip: executable ? false : missing }, () => {
  const BASE = '/Fixture/';

  // Runs `node scripts/site.mjs check` on a built site, as the workflow does.
  function check(library, out) {
    const environment = { ...process.env, NO_COLOR: '1' };
    // A site URL, a library or a browser in the environment of whoever runs the tests is not the tests' input.
    for (const key of [
      'SITE_URL',
      'DOCS_LIBRARY',
      'DOCS_CONTENT',
      'DOCS_OUT',
      'DOCS_BROWSER',
      'CHROME_BIN',
      'INIT_CWD',
    ])
      delete environment[key];
    const result = spawnSync(
      process.execPath,
      [join(root, 'scripts', 'site.mjs'), 'check', library, '--out', out, '--browser', executable],
      { cwd: root, env: environment, encoding: 'utf8', timeout: 180_000 },
    );
    return { code: result.status ?? 1, output: `${result.stdout}\n${result.stderr}` };
  }

  it('opens a page at a width', async () => {
    const browser = await launchBrowser(executable);
    try {
      const page = await browser.newPage();
      await page.setWidth(1024);
      await page.goto('data:text/html,<p>A page</p>');
      assert.equal(await page.evaluate('innerWidth'), 1024);
    } finally {
      await browser.close();
    }
  });

  it('says when the browser does not start', async () => {
    await assert.rejects(launchBrowser(join(work, 'no-such-browser')), /did not start/);
  });

  it('fails a command the browser does not answer in time', async () => {
    const browser = await launchBrowser(executable);
    try {
      const page = await browser.newPage();
      await assert.rejects(
        page.evaluate('new Promise(() => {})', { timeout: 1000 }),
        /did not answer Runtime\.evaluate in 1 s/,
      );
    } finally {
      await browser.close();
    }
  });

  /** A server on another origin that takes every request and answers none, as a badge service can stall. */
  async function stalledOrigin() {
    const server = createServer(() => {});
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return {
      origin: `http://127.0.0.1:${server.address().port}`,
      close: () =>
        new Promise((closed) => {
          server.closeAllConnections();
          server.close(() => closed());
        }),
    };
  }

  it('draws an image from another origin as a blank badge, without waiting on that origin', async () => {
    const other = await stalledOrigin();
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end(
        `<!doctype html><img src="${other.origin}/badge.svg" alt="A badge"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='5' height='7'/%3E" alt="">`,
      );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const browser = await launchBrowser(executable);
    try {
      const page = await browser.newPage({ origin });
      await page.goto(`${origin}/`);
      assert.deepEqual(
        await page.evaluate('[...document.images].map((image) => [image.naturalWidth, image.naturalHeight])'),
        [
          [80, 20],
          [5, 7],
        ],
      );
    } finally {
      await browser.close();
      server.closeAllConnections();
      server.close();
      await other.close();
    }
  });

  it('passes a page whose image from another origin never answers', async () => {
    const other = await stalledOrigin();
    try {
      const folder = join(work, 'layout-other-origin');
      rmSync(folder, { recursive: true, force: true });
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        join(folder, 'index.html'),
        `<!doctype html><main><p>A page <img src="${other.origin}/badge.svg" alt="A badge"></p></main>`,
      );
      writeFileSync(join(folder, '404.html'), '<!doctype html><p>Not found</p>');
      assert.deepEqual(
        await checkLayout({
          out: folder,
          base: BASE,
          pages: [{ name: 'docs/site/index.mdx', path: '' }],
          browser: executable,
        }),
        [],
      );
    } finally {
      await other.close();
    }
  });

  it('fails a page that scrolls sideways on a phone, naming the text that reaches farthest, unless its element is named already', async () => {
    const folder = join(work, 'layout-sideways');
    rmSync(folder, { recursive: true, force: true });
    const word = 'x'.repeat(60);
    const page = (body) => `<!doctype html><style>
      * { margin: 0; font: 16px monospace; }
      .sl-container { width: 300px; }
    </style><main><div class="sl-container"><h2>Addresses</h2>${body}</div></main>`;
    const bodies = {
      // The word runs out of a box that keeps its place, and a shorter one after it runs out less far.
      word: `<p class="address">${word}</p><p>${'x'.repeat(45)}</p>`,
      breaks: `<p style="overflow-wrap: anywhere">${word}</p>`,
      scrolls: `<div data-scrolls style="overflow-x: auto">${word}</div>`,
      // Its box leaves the column, so the element is reported for that alone.
      reported: `<div class="wide" style="width: 700px">${word}${word}</div>`,
      // No text is past the window.
      box: `</div><div style="width: 700px; height: 10px">`,
      // Its box leaves the column and holds no text, so the element is reported and the page is not.
      empty: `<div class="bar" style="width: 700px; height: 10px"></div>`,
    };
    for (const [name, body] of Object.entries(bodies)) {
      mkdirSync(join(folder, name), { recursive: true });
      writeFileSync(join(folder, name, 'index.html'), page(body));
    }
    const problems = await checkLayout({
      out: folder,
      base: BASE,
      pages: Object.keys(bodies).map((name) => ({ name, path: `${name}/` })),
      browser: executable,
    });
    const of = (name) =>
      problems
        .filter((problem) => problem.page === name)
        .map(({ width, element, heading, problem }) => `${width} ${element} ${heading} ${problem}`);
    const found = of('word').map(
      (line) =>
        /^(\d+) p\.address Addresses makes the page scroll (\d+) px sideways: its text is wider than its box, so let a long word in it break, or shorten it$/.exec(
          line,
        ) ?? assert.fail(line),
    );
    assert.deepEqual(
      found.map(([, width]) => width),
      ['390', '375'],
    );
    // The word is as wide in both windows, so it runs 15 px farther past the narrower one.
    assert.equal(found[1][2] - found[0][2], 15);
    assert.deepEqual(of('breaks'), []);
    assert.deepEqual(of('scrolls'), []);
    assert.equal(of('reported').length, 5);
    for (const line of of('reported'))
      assert.match(line, /^\d+ div\.wide Addresses extends 400 px past the content column$/);
    assert.equal(of('empty').length, 5);
    for (const line of of('empty'))
      assert.match(line, /^\d+ div\.bar Addresses extends 400 px past the content column$/);
    assert.deepEqual(of('box'), [
      '390 the page undefined scrolls 310 px sideways',
      '375 the page undefined scrolls 325 px sideways',
    ]);
  });

  it('passes a callout and a card whose titles hold a long word', async () => {
    const library = copyOfFixture('layout-titles');
    writeFileSync(
      join(library, 'docs', 'site', 'guides', 'long-titles.mdx'),
      [
        '---',
        'title: Long titles',
        '---',
        '',
        "import { Card } from '@ncodegroup/docs/components';",
        '',
        ':::caution[Never read a buffer from `SecureMemoryPool<T>.SharedOrRentedBuffer` after disposing it]',
        'Another caller may hold it.',
        ':::',
        '',
        '<Card title="SecureMemoryPool.SharedOrRentedBuffer">A card.</Card>',
        '',
      ].join('\n'),
    );
    const result = build('layout-titles', { library });
    assert.equal(result.code, 0, result.output);
    const problems = await checkLayout({
      out: result.out,
      base: BASE,
      pages: [{ name: 'docs/site/guides/long-titles.mdx', path: 'guides/long-titles/' }],
      browser: executable,
    });
    assert.deepEqual(
      problems.map(({ width, element }) => `${element} at ${width} px`),
      [],
      `a title's long word runs out of its box:\n${layoutMessage(problems)}`,
    );
  });

  it('finds the browser the environment names, else the one the toolchain installs', async () => {
    assert.equal(await findBrowser({ DOCS_BROWSER: 'a', CHROME_BIN: 'b' }), 'a');
    assert.equal(await findBrowser({ CHROME_BIN: 'b' }), 'b');
    assert.equal(await findBrowser({}), executable);
  });

  it('lists the pages that the build wrote', () => {
    const folder = join(work, 'layout-pages');
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(join(folder, 'start', 'quick-start'), { recursive: true });
    writeFileSync(join(folder, 'index.html'), '');
    writeFileSync(join(folder, 'start', 'quick-start', 'index.html'), '');
    assert.deepEqual(sitePages(resolveLibrary({ DOCS_LIBRARY: fixture }), folder), [
      { name: 'docs/site/index.mdx', path: '' },
      { name: 'docs/site/start/quick-start.mdx', path: 'start/quick-start/' },
    ]);
  });

  it('lists the pages of the API reference after them, by address, and a page of the library there once', () => {
    const library = copyOfFixture('layout-reference');
    const folder = join(work, 'layout-reference');
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(join(library, 'docs/site/reference/api'), { recursive: true });
    writeFileSync(join(library, 'docs/site/reference/api/own.mdx'), '');
    for (const path of ['', 'reference/api', 'reference/api/a-library/vault-1', 'reference/api/own']) {
      mkdirSync(join(folder, path), { recursive: true });
      writeFileSync(join(folder, path, 'index.html'), '');
    }
    assert.deepEqual(sitePages(resolveLibrary({ DOCS_LIBRARY: library }), folder), [
      { name: 'docs/site/index.mdx', path: '' },
      { name: 'docs/site/reference/api/own.mdx', path: 'reference/api/own/' },
      { name: '/reference/api/', path: 'reference/api/' },
      { name: '/reference/api/a-library/vault-1/', path: 'reference/api/a-library/vault-1/' },
    ]);
  });

  it('words the problems the check found', () => {
    const message = layoutMessage([
      {
        page: 'docs/site/a.mdx',
        width: 390,
        element: 'table.x',
        heading: 'Reference',
        problem: 'is 40 px past the column',
      },
      { page: 'docs/site/b.mdx', width: 1280, element: 'div.y', problem: 'hides 12 px of content sideways' },
    ]);
    assert.ok(message.startsWith('The layout check found 2 problems:\n'));
    assert.ok(
      message.includes('\n  docs/site/a.mdx at 390 px: table.x, under "Reference", is 40 px past the column\n'),
    );
    assert.ok(message.includes('\n  docs/site/b.mdx at 1280 px: div.y, hides 12 px of content sideways\n'));
    assert.ok(message.includes('data-scrolls'));
  });

  it('fails a Markdown table too wide for the column, naming it and saying how to make it fit', async () => {
    // The fixture keeps the table in a file that is no page, so the fixture itself passes the check.
    const library = copyOfFixture('layout-table');
    const site = join(library, 'docs', 'site');
    renameSync(join(site, '_too-wide-table.md'), join(site, 'guides', 'too-wide-table.md'));
    // A table of three columns or fewer is named without `…`, and a head cell without text is left out of the name.
    const page = join(site, 'guides', 'too-wide-table.md');
    const word = 'Unbreakable'.repeat(12);
    writeFileSync(
      page,
      [
        readFileSync(page, 'utf8'),
        '## Narrow',
        '',
        '|  | Kind | Note |',
        '| --- | --- | --- |',
        `| \`Vault\` | Unmanaged | ${word} |`,
        '',
        '## Unnamed',
        '',
        '|  |  |',
        '| --- | --- |',
        `| \`Vault\` | ${word} |`,
        '',
      ].join('\n'),
    );
    const result = build('layout-table', { library });
    assert.equal(result.code, 0, result.output);
    const problems = await checkLayout({
      out: result.out,
      base: BASE,
      browser: executable,
      pages: [{ name: 'docs/site/guides/too-wide-table.md', path: 'guides/too-wide-table/' }],
    });
    // On a phone the table stacks, so it fits there.
    assert.deepEqual(
      problems.filter((problem) => problem.heading === 'Compared').map((problem) => problem.width),
      [1440, 1280, 1024],
    );
    const message = layoutMessage(problems);
    assert.match(
      message,
      /\n {2}docs\/site\/guides\/too-wide-table\.md at 1280 px: Markdown table "Type \| Allocation \| Zeroing \| …", under "Compared", hides \d+ px of its content sideways: a Markdown table must fit the column, so lay it out as a card per entry or give it fewer columns\n/,
    );
    assert.match(
      message,
      /\n {2}docs\/site\/guides\/too-wide-table\.md at 1280 px: Markdown table "Kind \| Note", under "Narrow", hides \d+ px of its content sideways: a Markdown table must fit the column/,
    );
    assert.match(
      message,
      /\n {2}docs\/site\/guides\/too-wide-table\.md at 1280 px: Markdown table, under "Unnamed", hides \d+ px of its content sideways: a Markdown table must fit the column/,
    );
  });

  it('fails an inline component that stands apart from its sentence, and passes one in its sentence, its table cell or a paragraph of its own', async () => {
    const library = copyOfFixture('layout-inline');
    const mark = '<Proof to="/reference/behaviour/" label="A test" />';
    writeFileSync(
      join(library, 'docs', 'site', 'guides', 'stranded.mdx'),
      [
        '---',
        'title: Stranded',
        '---',
        '',
        "import Proof from '@site/components/Proof.astro';",
        "import { Card } from '@ncodegroup/docs/components';",
        '',
        mark,
        '',
        '## In its sentence',
        '',
        `A mark ends the sentence it supports. ${mark}`,
        `Two marks end this one. ${mark}${mark}`,
        '',
        `<p>Evidence ${mark} ${mark}</p>`,
        '',
        '| Claim | Evidence |',
        '| --- | --- |',
        `| Zeroed on dispose | ${mark} |`,
        '',
        '## After a paragraph',
        '',
        'A sentence, and its marks on the line below.',
        `${mark} ${mark}`,
        '',
        '## After a card',
        '',
        `<Card title="A card">Card text.</Card> ${mark}`,
        '',
        '## Under a code block',
        '',
        '- An item with code.',
        '',
        '  ```cs',
        '  var x = 1;',
        '  ```',
        `  ${mark}`,
        '',
      ].join('\n'),
    );
    const result = build('layout-inline', { library });
    assert.equal(result.code, 0, result.output);
    const problems = (
      await checkLayout({
        out: result.out,
        base: BASE,
        browser: executable,
        pages: [{ name: 'docs/site/guides/stranded.mdx', path: 'guides/stranded/' }],
      })
    ).filter((problem) => problem.problem.startsWith('stands apart'));
    assert.deepEqual(
      problems.map(({ width, element, heading }) => ({ width, element, heading })),
      ['Stranded', 'After a paragraph', 'After a paragraph', 'After a card', 'Under a code block'].map((heading) => ({
        width: 1440,
        element: 'a.proof.not-content',
        heading,
      })),
    );
    assert.match(
      layoutMessage(problems),
      /\n {2}docs\/site\/guides\/stranded\.mdx at 1440 px: a\.proof\.not-content, under "After a card", stands apart from the text it belongs to: /,
    );
  });

  it('fails a sidebar label that takes more than one line, in a collapsed group too, once at each width of the rail', async () => {
    const library = copyOfFixture('layout-sidebar-label');
    const file = join(library, 'docs', 'site', 'site.config.json');
    const config = JSON.parse(readFileSync(file, 'utf8'));
    const label = 'A link whose label is too long for one line';
    // A nested group may be collapsed (CONTRACT.md section 2), and the check opens it.
    config.sidebar
      .find((group) => group.label === 'Reference')
      .items.push({ label: 'More', collapsed: true, items: [{ label, link: 'https://example.test/' }] });
    writeFileSync(file, JSON.stringify(config, null, 2));
    const result = build('layout-sidebar-label', { library });
    assert.equal(result.code, 0, result.output);
    const problems = await checkLayout({
      out: result.out,
      base: BASE,
      browser: executable,
      pages: [
        { name: 'docs/site/start/quick-start.mdx', path: 'start/quick-start/' },
        { name: 'docs/site/reference/behaviour.mdx', path: 'reference/behaviour/' },
      ],
      library: resolveLibrary({ DOCS_LIBRARY: library }),
    });
    // Named once at each width, by the file that sets it, and not again for the second page; below 50rem the navigation
    // is a menu.
    assert.deepEqual(
      problems,
      [1440, 1280, 1024].map((width) => ({
        page: 'docs/site/site.config.json',
        width,
        element: `sidebar label "${label}"`,
        problem: 'takes 2 lines in the navigation: give its entry a shorter "label"',
      })),
    );
    const message = layoutMessage(problems);
    assert.ok(
      message.includes(
        `\n  docs/site/site.config.json at 1024 px: sidebar label "${label}", takes 2 lines in the navigation: give its entry a shorter "label"\n`,
      ),
    );
    assert.ok(message.includes('Keep each sidebar label on one line'));
  });

  it("fails a group's heading that takes more than one line, once at each width of the rail", async () => {
    const library = copyOfFixture('layout-sidebar-group');
    const file = join(library, 'docs', 'site', 'site.config.json');
    const config = JSON.parse(readFileSync(file, 'utf8'));
    const label = 'A group whose heading is too long for one line';
    // The heading of a nested group, collapsed, holding a link whose label fits.
    config.sidebar
      .find((group) => group.label === 'Reference')
      .items.push({ label, collapsed: true, items: [{ label: 'More', link: 'https://example.test/' }] });
    writeFileSync(file, JSON.stringify(config, null, 2));
    const result = build('layout-sidebar-group', { library });
    assert.equal(result.code, 0, result.output);
    const problems = await checkLayout({
      out: result.out,
      base: BASE,
      browser: executable,
      pages: [{ name: 'docs/site/start/quick-start.mdx', path: 'start/quick-start/' }],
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

  it('fails a sidebar label that fits on one line with less than 8 px to spare, naming the page that sets it', async () => {
    const result = build('layout-sidebar-spare');
    assert.equal(result.code, 0, result.output);
    const path = 'start/quick-start/';
    const file = join(result.out, path, 'index.html');
    // Leaves "Quick start" 4 px of room past its text, whatever the machine's fonts make of its width: a label that
    // just fits in one browser wraps in another that sets its text a few px wider (CONTRACT.md, section 8).
    const tighten = [
      'document.fonts.ready.then(() => {',
      "  const label = [...document.querySelectorAll('#starlight__sidebar a > span:first-child')].find(",
      "    (span) => span.textContent.trim() === 'Quick start',",
      '  );',
      '  const range = document.createRange();',
      '  range.selectNodeContents(label);',
      '  const link = label.parentElement;',
      '  const style = getComputedStyle(link);',
      '  const room = link.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd);',
      '  link.style.paddingInlineEnd = `${parseFloat(style.paddingInlineEnd) + room - range.getBoundingClientRect().width - 4}px`;',
      '});',
    ];
    writeFileSync(file, readFileSync(file, 'utf8').replace('</head>', `<script>${tighten.join('\n')}</script></head>`));
    const problems = await checkLayout({
      out: result.out,
      base: BASE,
      browser: executable,
      pages: [{ name: `docs/site/${path.slice(0, -1)}.mdx`, path }],
      library: resolveLibrary({ DOCS_LIBRARY: fixture }),
    });
    assert.deepEqual(
      problems,
      [1440, 1280, 1024].map((width) => ({
        page: 'docs/site/start/quick-start.mdx',
        width,
        element: 'sidebar label "Quick start"',
        problem:
          'fits on one line with less than 8 px to spare, so a browser that sets its text a few px wider wraps it: give the page a shorter "sidebar.label" in its frontmatter',
      })),
      'the check passes a label that fits with less than 8 px to spare',
    );
  });

  it('names the page whose frontmatter sets a sidebar label that wraps, and the setting that shortens it', async () => {
    const library = copyOfFixture('layout-sidebar-owner');
    const page = join(library, 'docs', 'site', 'guides', 'derive-a-key.mdx');
    const label = 'A guide whose label is too long for one line';
    // A page that an autogenerated group lists takes its label from its own frontmatter.
    writeFileSync(page, readFileSync(page, 'utf8').replace('  label: Derive a key\n', `  label: ${label}\n`));
    const result = build('layout-sidebar-owner', { library });
    assert.equal(result.code, 0, result.output);
    const problems = await checkLayout({
      out: result.out,
      base: BASE,
      browser: executable,
      pages: [{ name: 'docs/site/start/quick-start.mdx', path: 'start/quick-start/' }],
      library: resolveLibrary({ DOCS_LIBRARY: library }),
    });
    assert.deepEqual(
      problems,
      [1440, 1280, 1024].map((width) => ({
        page: 'docs/site/guides/derive-a-key.mdx',
        width,
        element: `sidebar label "${label}"`,
        problem: 'takes 2 lines in the navigation: give the page a shorter "sidebar.label" in its frontmatter',
      })),
      'the message names the page where the label wraps, not the page that sets it',
    );
  });

  it('names the page that sets a wrapped sidebar label from the command line', () => {
    const library = copyOfFixture('layout-sidebar-owner-cli');
    const page = join(library, 'docs', 'site', 'guides', 'derive-a-key.mdx');
    const label = 'A guide whose label is too long for one line';
    writeFileSync(page, readFileSync(page, 'utf8').replace('  label: Derive a key\n', `  label: ${label}\n`));
    const built = build('layout-sidebar-owner-cli', { library });
    assert.equal(built.code, 0, built.output);
    const result = check(library, built.out);
    assert.equal(result.code, 1, result.output);
    assert.ok(
      result.output.includes(
        `\n  docs/site/guides/derive-a-key.mdx at 1440 px: sidebar label "${label}", takes 2 lines in the navigation: give the page a shorter "sidebar.label" in its frontmatter\n`,
      ),
      result.output,
    );
  });

  it("fails a label of the API reference's tree that takes more than one line, or that its focused row cuts", async () => {
    const result = build('layout-tree-label');
    assert.equal(result.code, 0, result.output);
    const path = 'reference/api/ncode-fixture-streams-framing/vaultframe/';
    const file = join(result.out, path, 'index.html');
    // A short name made to wrap, and a long one that its focused row keeps cut.
    const broken = [
      '.reftree__link[href$="/vaultframe/"] > .reftree__label { white-space: normal; overflow-wrap: anywhere; }',
      '.reftree__link[href$="/vaultframe/"] > .reftree__label { width: 2rem; }',
      '.reftree .reftree__link:focus-visible > .reftree__label { position: static !important; white-space: nowrap !important; overflow: hidden !important; }',
    ];
    writeFileSync(file, readFileSync(file, 'utf8').replace('</head>', `<style>${broken.join('\n')}</style></head>`));
    const problems = await checkLayout({
      out: result.out,
      base: BASE,
      browser: executable,
      pages: [{ name: `/${path}`, path }],
    });
    assert.deepEqual(
      problems.map(({ page, width, element }) => `${page} ${width} ${element}`),
      [1440, 1280, 1024].flatMap((width) => [
        `/${path} ${width} reference label "PinnedVaultFrameWrittenToStreamNotificationHandler"`,
        `/${path} ${width} reference label "VaultFrame"`,
      ]),
    );
    for (const [at, { problem }] of problems.entries())
      assert.match(
        problem,
        at % 2 === 0
          ? /^is cut, and its row does not show all of it when it has the focus: /
          : /^takes \d+ lines in the API reference's tree, where a label stays on one line \(ADR-1056\)$/,
      );
  });

  describe('on a built site', () => {
    before(() => {
      const result = build('layout');
      assert.equal(result.code, 0, result.output);
    });

    it('passes every page of the fixture at every width', async () => {
      const out = join(work, 'out', 'layout');
      const pages = sitePages(resolveLibrary({ DOCS_LIBRARY: fixture }), out);
      // A site with no pages would pass vacuously.
      const paths = pages.map((page) => page.path);
      assert.ok(paths.includes(''));
      assert.ok(paths.includes('reference/behaviour/'));
      assert.ok(paths.includes('concepts/how-sealing-works/'));
      const problems = await checkLayout({ out, base: BASE, pages, browser: executable });
      assert.deepEqual(problems, []);
    });

    it('closes the site when the browser does not start', async () => {
      // A server left open would keep the test process from exiting.
      await assert.rejects(
        checkLayout({
          out: join(work, 'out', 'layout'),
          base: BASE,
          pages: [],
          browser: join(work, 'no-such-browser'),
        }),
        /did not start/,
      );
    });

    it('reports an element past the column and a box that hides its content, and leaves a marked scroller alone', async () => {
      const library = copyOfFixture('layout-wide');
      writeFileSync(
        join(library, 'docs', 'site', 'guides', 'wide.md'),
        [
          '---',
          'title: Wide',
          '---',
          '',
          '<div class="too-wide" style="width: 72rem">A row wider than any content column.</div>',
          '',
          '<div class="hides" style="overflow-x: auto"><div style="width: 72rem">Content past the right edge.</div></div>',
          '',
          '<div class="marked" data-scrolls style="overflow-x: auto"><div style="width: 72rem">Content that scrolls by design.</div></div>',
          '',
        ].join('\n'),
      );
      const result = build('layout-wide', { library });
      assert.equal(result.code, 0, result.output);
      const problems = await checkLayout({
        out: result.out,
        base: BASE,
        pages: [{ name: 'docs/site/guides/wide.md', path: 'guides/wide/' }],
        browser: executable,
      });
      for (const problem of problems) {
        assert.equal(problem.heading, 'Wide');
        assert.match(
          problem.problem,
          /^(extends \d+ px past the content column|hides \d+ px of its content sideways)$/,
        );
      }
      const at = (width) => problems.filter((problem) => problem.width === width).map((problem) => problem.element);
      for (const width of [1440, 1280, 1024, 390, 375]) assert.deepEqual(at(width), ['div.too-wide', 'div.hides']);
    });

    it('passes the fixture from the command line, naming the folder it read and the page it leaves out', () => {
      const out = join(work, 'out', 'layout');
      const result = check(fixture, out);
      assert.equal(result.code, 0, result.output);
      // Its count and the build's add up: the build counts every HTML file, and the check loads each but the not-found
      // page.
      const loaded = sitePages(resolveLibrary({ DOCS_LIBRARY: fixture }), out).length;
      assert.equal(htmlFiles(out).length, loaded + 1);
      assert.ok(
        result.output.includes(
          `The layout of ${loaded} pages fits their content columns at 1440, 1280, 1024, 390, 375 px: every page in ${out} but 404.html.\n`,
        ),
        result.output,
      );
    });

    it('fails from the command line, naming the page, the width and the element', () => {
      const library = copyOfFixture('layout-cli');
      const component = join(library, 'docs', 'site', '_components', 'MemoryMap.astro');
      const text = readFileSync(component, 'utf8');
      // The attribute, not the comment above it that also names data-scrolls.
      const changed = text.replace(' data-scrolls tabindex', ' tabindex');
      assert.notEqual(changed, text);
      writeFileSync(component, changed);
      const built = build('layout-cli', { library });
      assert.equal(built.code, 0, built.output);
      const result = check(library, built.out);
      assert.equal(result.code, 1, result.output);
      assert.match(
        result.output,
        /docs\/site\/concepts\/how-sealing-works\.mdx at 1440 px: section\.memory-map\.not-content, under "Layout in memory", hides \d+ px of its content sideways/,
      );
      assert.match(result.output, /data-scrolls/);
    });

    it('says when the site is not built', () => {
      const empty = join(work, 'layout-empty');
      rmSync(empty, { recursive: true, force: true });
      mkdirSync(empty, { recursive: true });
      const result = check(fixture, empty);
      assert.equal(result.code, 1, result.output);
      assert.match(result.output, /No built site in/);
    });
  });
});

describe('the owner of a sidebar label', () => {
  it('a link entry is matched under a base path', () => {
    const library = {
      configName: 'docs/site/site.config.json',
      contentPath: 'docs/site',
      config: { sidebar: ['guides/other', { label: 'Redeem a code', link: '/guides/redeem/' }] },
    };
    const owner = labelOwner(library, '/Fixture/', '/Fixture/guides/redeem/');
    assert.equal(owner.file, 'docs/site/site.config.json');
    assert.equal(owner.advice, 'give its entry a shorter "label"');
  });
});
