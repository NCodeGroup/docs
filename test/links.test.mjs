// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The functions the link checks rest on, without a build: the base path goes onto the HTML an
// author writes in a plain Markdown page, a built page's URLs are read from its tags alone, and a page of
// the API reference names only headings the page it links has.
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { addBaseToHtml } from '../src/links/base-links.mjs';
import { fragmentsWithoutTarget, siteAbsoluteUrls } from '../src/links/built-links.mjs';
import { work } from './helpers.mjs';

describe('the base path on HTML written in a Markdown page', () => {
  const add = (html) => addBaseToHtml('/Fixture', html, 'guides/x.md');

  it('goes onto the href of an <a> and the src of an <img>, however the value is quoted', () => {
    assert.equal(add('<a href="/x/">'), '<a href="/Fixture/x/">');
    assert.equal(add("<a class='k' href='/x/#y'>"), "<a class='k' href='/Fixture/x/#y'>");
    assert.equal(add('<a href=/x/>'), '<a href=/Fixture/x/>');
    assert.equal(
      add('<div>\n  <IMG alt="x" SRC="/x.png">\n</div>'),
      '<div>\n  <IMG alt="x" SRC="/Fixture/x.png">\n</div>',
    );
  });

  it('leaves every other link as it was written', () => {
    for (const html of [
      '<a href="https://example.test/x/">',
      '<a href="//example.test/x/">',
      '<a href="#y">',
      '<a href="../x/">',
      '<a name="/x/">',
      '<video poster="/x.png">',
      '</a>',
    ]) {
      assert.equal(add(html), html);
    }
  });

  it('adds nothing at the root of a domain', () => {
    assert.equal(addBaseToHtml('/', '<a href="/x/">', 'guides/x.md'), '<a href="/x/">');
  });

  it('refuses a link written with the base path, and names the page', () => {
    assert.throws(
      () => add('<a href="/Fixture/x/">'),
      /guides\/x\.md: the link \/Fixture\/x\/ starts with the site's base path \/Fixture\. Write it from the site's root, as \/x\//,
    );
  });
});

describe('the site-absolute URLs of a built page', () => {
  it('are the href, src, action, poster and srcset of its tags, however the value is quoted', () => {
    const html = `<a href="/a/">a</a> <a href='/b/'>b</a> <a href=/c/>c</a> <img src="/d.png" srcset="/e.png 1x, /f.png 2x">
      <form action="/g/"></form> <video poster="/h.png"></video> <A HREF="/i/">i</A> <a title="1 > 0" href="/j/">j</a>`;
    assert.deepEqual(siteAbsoluteUrls(html), [
      '/a/',
      '/b/',
      '/c/',
      '/d.png',
      '/e.png',
      '/f.png',
      '/g/',
      '/h.png',
      '/i/',
      '/j/',
    ]);
  });

  it('leave out every other URL', () => {
    assert.deepEqual(
      siteAbsoluteUrls(
        '<a href="https://example.test/">x</a> <a href="//example.test/">y</a> <a href="#z">z</a> <a href="../x/">w</a>',
      ),
      [],
    );
  });

  it('leave out HTML that the page shows as text, and what a comment, a script or a style holds', () => {
    const html = `<code>&lt;a href="/shown/"&gt;</code> <p>Write href="/prose/" there.</p> <!-- <a href="/comment/"> -->
      <script>const link = '<a href="/script/">';</script> <style>a[href="/style/"] { color: red }</style> <a href="/real/">real</a>`;
    assert.deepEqual(siteAbsoluteUrls(html), ['/real/']);
  });
});

describe('the headings a page of the API reference links', () => {
  /** Writes a built site from each page's address and HTML. */
  const site = (name, pages) => {
    const folder = join(work, 'links', name);
    rmSync(folder, { recursive: true, force: true });
    for (const [address, html] of Object.entries(pages)) {
      mkdirSync(join(folder, address), { recursive: true });
      writeFileSync(join(folder, address, 'index.html'), html);
    }
    return folder;
  };

  it('are each an element of the page the link leads to, whose anchor may be percent-encoded', () => {
    const folder = site('anchors', {
      start: '<h2 id="salt">Salt</h2><h2 id="größe">Size</h2>',
      'reference/api': `<a href="/Base/start/#salt">a</a> <a href="/Base/start/#gr%C3%B6%C3%9Fe">b</a>
        <a href="/Base/start/">c</a> <a href="/Base/start/?q=1#nope">d</a> <a href="#own">e</a>
        <a href="/Base/start/index.html#salt">h</a>`,
      'reference/api/vault': '<a href="/Base/start/#nowhere">f</a> <a href="/Base/reference/api/#%">g</a>',
    });
    assert.deepEqual(
      fragmentsWithoutTarget(folder, '/Base/').sort((a, b) => (a.url < b.url ? -1 : 1)),
      [
        { page: '/reference/api/vault/index.html', url: '/Base/reference/api/#%' },
        { page: '/reference/api/vault/index.html', url: '/Base/start/#nowhere' },
        { page: '/reference/api/index.html', url: '/Base/start/?q=1#nope' },
      ],
    );
  });

  it('are not looked for on a site without a reference, whose links the link validator checks', () => {
    const folder = site('no-reference', { start: '<a href="/start/#nope">a</a>' });
    assert.deepEqual(fragmentsWithoutTarget(folder, '/'), []);
  });
});
