// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The landing page: its badges, its rules, the fixture's built landing page, failing builds, the page in a
// browser, and the glow a site turns on behind its head.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { BADGE_HOSTS, badges, checkBadgeImages } from '../src/badges.mjs';
import { checkLanding, isLandingEntry, LANDING_SLUG, SECTIONS } from '../src/landing.mjs';
import { checkLayout } from '../src/layout/check.mjs';
import { listPages, pageSlug, resolveLibrary } from '../src/library.mjs';
import { build, copyOfFixture, failingBuild, fixture, productFixture, root, serve, visit, work } from './helpers.mjs';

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

describe('the package badges', () => {
  const repository = { url: 'https://github.com/NCodeGroup/Buffers', branch: 'main' };
  const full = {
    id: 'NCode.Buffers',
    project: 'src/NCode.Buffers/NCode.Buffers.csproj',
    workflow: 'ci.yml',
    coverage: true,
    bestPractices: '16727',
  };

  it('draws every badge in order from a package that states everything', () => {
    assert.deepEqual(badges(full, repository), [
      {
        alt: 'NuGet version',
        src: 'https://img.shields.io/nuget/v/NCode.Buffers?logo=nuget',
        href: 'https://www.nuget.org/packages/NCode.Buffers/',
      },
      {
        alt: 'NuGet downloads',
        src: 'https://img.shields.io/nuget/dt/NCode.Buffers?logo=nuget',
        href: 'https://www.nuget.org/packages/NCode.Buffers/',
      },
      {
        alt: 'CI',
        src: 'https://github.com/NCodeGroup/Buffers/actions/workflows/ci.yml/badge.svg?branch=main',
        href: 'https://github.com/NCodeGroup/Buffers/actions/workflows/ci.yml?query=branch%3Amain',
      },
      {
        alt: 'Coverage',
        src: 'https://codecov.io/gh/NCodeGroup/Buffers/branch/main/graph/badge.svg',
        href: 'https://codecov.io/gh/NCodeGroup/Buffers',
      },
      {
        alt: 'Target framework',
        src: 'https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fraw.githubusercontent.com%2FNCodeGroup%2FBuffers%2Fmain%2Fsrc%2FNCode.Buffers%2FNCode.Buffers.csproj&query=%2F%2FTargetFramework%20%7C%20%2F%2FTargetFrameworks&label=target&logo=dotnet',
        href: 'https://www.nuget.org/packages/NCode.Buffers#supportedframeworks-body-tab',
      },
      {
        alt: 'OpenSSF Scorecard',
        src: 'https://api.scorecard.dev/projects/github.com/NCodeGroup/Buffers/badge',
        href: 'https://scorecard.dev/viewer/?uri=github.com/NCodeGroup/Buffers',
      },
      {
        alt: 'OpenSSF Best Practices',
        src: 'https://www.bestpractices.dev/projects/16727/badge',
        href: 'https://www.bestpractices.dev/projects/16727',
      },
      {
        alt: 'License',
        src: 'https://img.shields.io/github/license/NCodeGroup/Buffers',
        href: 'https://github.com/NCodeGroup/Buffers/blob/main/LICENSE.txt',
      },
    ]);
  });

  it('leaves out coverage and best practices when the package does not state them', () => {
    const alts = badges({ ...full, coverage: false, bestPractices: undefined }, repository).map((badge) => badge.alt);
    assert.deepEqual(alts, [
      'NuGet version',
      'NuGet downloads',
      'CI',
      'Target framework',
      'OpenSSF Scorecard',
      'License',
    ]);
  });

  it('draws nothing for a site without a package', () => {
    assert.deepEqual(badges(undefined, repository), []);
  });
});

describe('a badge image on the landing page', () => {
  const repository = { url: 'https://github.com/NCodeGroup/Buffers', branch: 'main' };
  const allowed = badges(
    { id: 'NCode.Buffers', project: 'Directory.Build.props', workflow: 'ci.yml', coverage: false },
    repository,
  ).map((badge) => badge.src);
  const page = 'docs/site/index.mdx';

  /** Runs the check on a built site whose index.html is `html`, or on one with no index.html. */
  function check(name, html) {
    const folder = join(work, 'badge-images', name);
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    if (html !== undefined) writeFileSync(join(folder, 'index.html'), html);
    checkBadgeImages({ page, allowed }).hooks['astro:build:done']({ dir: pathToFileURL(`${folder}/`) });
  }

  it('passes the badges Badges draws, other images, and a page that is not built', () => {
    const framework = allowed[3].replaceAll('&', '&amp;');
    check(
      'passes',
      [
        `<img src="${allowed[0]}" alt="NuGet version">`,
        `<img alt="Target framework" src="${framework}">`,
        '<img src="https://example.test/photo.png">',
        '<img src="/Fixture/_astro/a.svg">',
        '<img alt="none">',
        '<img src="data:image/svg+xml,%3Csvg%3E">',
      ].join('\n'),
    );
    check('not-built', undefined);
  });

  it('stops on a badge image Badges does not draw, from each badge service and a workflow, naming the page', () => {
    const strays = [
      'https://img.shields.io/badge/x-y-green',
      'https://codecov.io/gh/a/b/graph/badge.svg',
      'https://api.scorecard.dev/projects/github.com/a/b/badge',
      'https://www.bestpractices.dev/projects/9/badge',
      'https://github.com/a/b/actions/workflows/build.yml/badge.svg?branch=main',
    ];
    // The Codecov one (index 1) is in single quotes, so both attribute quotings are read.
    const html = strays.map((src, index) => (index === 1 ? `<img src='${src}'>` : `<img src="${src}">`)).join('\n');
    // One stray from each badge service: the first four are the four hosts the build knows.
    assert.deepEqual(new Set(strays.slice(0, 4).map((src) => new URL(src).host)), BADGE_HOSTS);
    assert.throws(
      () => check('five', html),
      (error) => {
        assert.ok(error.message.startsWith(`${page} shows 5 badge images outside <Badges />:`), error.message);
        assert.deepEqual(
          error.message.split('\n').slice(1, 6),
          strays.map((src) => `  ${src}`),
        );
        return true;
      },
    );
    assert.throws(() => check('one', `<img src="${strays[0]}">`), /docs\/site\/index\.mdx shows a badge image outside/);
  });

  it('stops on an image address with a host that cannot be read, and checks a protocol-relative badge', () => {
    assert.throws(
      () => check('unreadable', '<img src="https://">\n<img src="//">'),
      (error) => {
        assert.ok(error.message.startsWith(`${page} shows 2 images whose addresses cannot be read`), error.message);
        assert.deepEqual(error.message.split('\n').slice(1, 3), ['  https://', '  //']);
        return true;
      },
    );
    assert.throws(
      () => check('unreadable-one', '<img src="http://[">'),
      /docs\/site\/index\.mdx shows an image whose address cannot be read/,
    );
    assert.throws(
      () => check('protocol-relative', '<img src="//img.shields.io/badge/x-y-green">'),
      /docs\/site\/index\.mdx shows a badge image outside <Badges \/>/,
    );
    assert.throws(
      () => check('both', '<img src="https://img.shields.io/badge/x-y-green">\n<img src="https://">'),
      (error) => {
        assert.match(error.message, /shows a badge image outside/);
        assert.match(error.message, /shows an image whose address cannot be read/);
        return true;
      },
    );
  });
});

describe('the landing page entry', () => {
  it('recognises the landing page by the id Starlight gives it and by the toolchain slug', () => {
    assert.equal(isLandingEntry({ id: '' }), true);
    for (const id of ['guides', '404', 'index']) assert.equal(isLandingEntry({ id }), false, id);
    const found = listPages(resolveLibrary({ DOCS_LIBRARY: fixture })).filter((page) => page.slug === LANDING_SLUG);
    assert.deepEqual(
      found.map((page) => page.path),
      ['index.mdx'],
    );
    assert.notEqual(pageSlug('guides/index.mdx'), LANDING_SLUG);
  });
});

describe('the landing page rules', () => {
  const page = 'docs/site/index.mdx';
  const hero = {
    title: 'Secrets that clean up after themselves.',
    tagline: 'It seals a secret.',
    actions: [{ text: 'Get started' }, { text: 'How it works' }],
  };
  const headingsOf = (texts) => texts.map((text) => ({ depth: 2, text }));
  const check = (data, texts = SECTIONS) => checkLanding({ data, headings: headingsOf(texts), page });

  it('pass a landing page that keeps them', () => {
    check({ hero });
    check({ hero: { title: hero.title } }, ['Start here']);
    checkLanding({
      data: { hero },
      headings: [
        { depth: 3, text: 'Details' },
        ...headingsOf(SECTIONS.slice(0, 2)),
        { depth: 3, text: 'Details' },
        ...headingsOf(SECTIONS.slice(2)),
      ],
      page,
    });
  });

  it('stop on a hero image, and on a page without its index', () => {
    assert.throws(
      () => check({ hero: { ...hero, image: { file: 'a.svg' } } }),
      /it has a hero\.image: the landing page/,
    );
    assert.throws(() => check({ hero, tableOfContents: false }), /it sets tableOfContents: false/);
    assert.throws(() => check({ hero, template: 'splash' }), /it sets template: splash/);
  });

  it('stop on a missing headline, a line of two paragraphs and a third key', () => {
    assert.throws(() => check({}), /it has no hero\.title/);
    assert.throws(() => check({ hero: { ...hero, title: '' } }), /it has no hero\.title/);
    assert.throws(
      () => check({ hero: { ...hero, tagline: 'One.\nTwo.' } }),
      /hero\.tagline holds more than one paragraph/,
    );
    assert.throws(
      () => check({ hero: { ...hero, actions: [{}, {}, {}] } }),
      /it has 3 hero\.actions: give it at most two/,
    );
  });

  it('stop on a section that is not the landing page one, out of order or twice, and without Start here', () => {
    assert.throws(
      () => check({ hero }, ['Start here', 'Overview']),
      /its section "## Overview" is not one of the landing page's sections/,
    );
    assert.throws(
      () => check({ hero }, ['At a glance', 'Start here']),
      /its section "## Start here" comes after "## At a glance"/,
    );
    assert.throws(() => check({ hero }, ['Start here', 'Start here']), /its section "## Start here" comes twice/);
    assert.throws(() => check({ hero }, ['At a glance']), /it has no "## Start here" section/);
  });

  it('list every rule a page breaks in one message, and the sections only when one is wrong', () => {
    const actions = [{}, {}, {}];
    assert.throws(
      () => check({ hero: { ...hero, image: {}, actions } }),
      (error) => {
        assert.ok(error.message.startsWith(`${page} is the landing page`), error.message);
        assert.match(error.message, /it has a hero\.image/);
        assert.match(error.message, /it has 3 hero\.actions/);
        assert.doesNotMatch(error.message, /Its sections are/);
        return true;
      },
    );
    assert.throws(
      () => check({ hero }, ['Overview', 'Start here']),
      (error) => {
        assert.match(error.message, /\nIts sections are second-level headings from this list, in this order/);
        assert.ok(error.message.endsWith('"## In the package".'), error.message);
        return true;
      },
    );
  });
});

describe('the landing page in CONTRACT.md', () => {
  it('lists the sections and the badge hosts the toolchain checks', () => {
    const contract = readFileSync(join(root, 'CONTRACT.md'), 'utf8');
    const start = contract.indexOf('### The landing page');
    const end = contract.indexOf('## 4. ');
    assert.notEqual(start, -1);
    assert.notEqual(end, -1);
    const part = contract.slice(start, end);

    const prefix = '| `## ';
    const rows = part
      .split('\n')
      .filter((line) => line.startsWith(prefix))
      .map((line) => line.slice(prefix.length, line.indexOf('` |')));
    assert.deepEqual(rows, [...SECTIONS]);

    const from = part.indexOf('- shows an image from ');
    const to = part.indexOf(", or a workflow's");
    assert.notEqual(from, -1);
    assert.notEqual(to, -1);
    const hosts = part
      .slice(from, to)
      .split('`')
      .filter((_, index) => index % 2 === 1);
    assert.equal(hosts.length, BADGE_HOSTS.size);
    assert.deepEqual(new Set(hosts), BADGE_HOSTS);
  });
});

/** The text nodes of some HTML, joined: stripping tags in one pass can leave a tag behind. */
function textOf(html) {
  return [...`>${html}<`.matchAll(/>([^<>]*)</g)].map((match) => match[1]).join('');
}

describe('the fixture landing page', () => {
  const result = build('landing');
  const html = (file) => readFileSync(join(result.out, file), 'utf8');

  it('draws the hero, its install command, the badges and the situations', () => {
    assert.equal(result.code, 0, result.output);
    const index = html('index.html');
    assert.match(index, /class="ncode-hero not-content"/);
    // The fixture sets no heroGlow, so its head is plain.
    assert.doesNotMatch(index, /data-glow/);
    assert.doesNotMatch(index, /ncode-hero__package/);
    assert.match(index, /<h1 id="_top"[^>]*>Secrets that clean up after themselves\.<\/h1>/);

    const install = index.slice(index.indexOf('class="ncode-hero__install"'));
    assert.ok(textOf(install.slice(0, install.indexOf('</figure>'))).includes('dotnet add package NCode.Fixture'));

    const list = /<ul class="ncode-badges not-content">(.*?)<\/ul>/s.exec(index)?.[1] ?? '';
    const images = [...list.matchAll(/<img\b([^>]*)>/g)].map(([, attributes]) => ({
      alt: /alt="([^"]*)"/.exec(attributes)?.[1],
      src: /src="([^"]*)"/.exec(attributes)?.[1].replaceAll('&amp;', '&'),
    }));
    const { config } = resolveLibrary({ DOCS_LIBRARY: fixture });
    assert.deepEqual(
      images.map((image) => image.alt),
      [
        'NuGet version',
        'NuGet downloads',
        'CI',
        'Coverage',
        'Target framework',
        'OpenSSF Scorecard',
        'OpenSSF Best Practices',
        'License',
      ],
    );
    assert.deepEqual(
      images.map((image) => image.src),
      badges(config.package, config.repository).map((badge) => badge.src),
    );

    assert.ok(index.indexOf('id="in-the-package"') !== -1);
    assert.ok(index.indexOf('id="in-the-package"') < index.indexOf('ncode-badges'));
    assert.ok(index.indexOf('id="find-your-situation"') !== -1);
    assert.ok(index.indexOf('id="find-your-situation"') < index.indexOf('class="ncode-situations"'));
  });

  it('keeps Starlight hero on the 404 page, and no hero on another page', () => {
    assert.equal(result.code, 0, result.output);
    const notFound = html('404.html');
    assert.match(notFound, /class="hero"/);
    assert.doesNotMatch(notFound, /ncode-hero/);
    assert.doesNotMatch(html('guides/derive-a-key/index.html'), /ncode-hero/);
  });
});

describe('a site without a package', () => {
  it('draws no badges', () => {
    const library = copyOfFixture('landing-no-package', productFixture);
    const file = join(library, 'docs/site/index.mdx');
    const source = readFileSync(file, 'utf8');
    const close = source.indexOf('\n---\n', 4) + '\n---\n'.length;
    const text = `${source.slice(0, close)}\nimport { Badges } from '@ncodegroup/docs/components';\n${source.slice(close)}\n## In the package\n\n<Badges />\n`;
    writeFileSync(file, text);
    const result = build('landing-no-package', { library });
    assert.equal(result.code, 0, result.output);
    const index = readFileSync(join(result.out, 'index.html'), 'utf8');
    assert.match(index, /id="in-the-package"/);
    assert.doesNotMatch(index, /ncode-badges/);
  });
});

describe('a landing page with no keys', () => {
  it('draws no row of keys when the landing page has no hero.actions', () => {
    const library = copyOfFixture('landing-no-actions');
    const file = join(library, 'docs/site/index.mdx');
    const source = readFileSync(file, 'utf8');
    const start = source.indexOf('  actions:\n');
    const endMarker = '      variant: secondary\n';
    const end = source.indexOf(endMarker, start) + endMarker.length;
    assert.ok(start !== -1 && end > start, "the fixture's landing page has no hero.actions");
    writeFileSync(file, source.slice(0, start) + source.slice(end));
    const result = build('landing-no-actions', { library });
    assert.equal(result.code, 0, result.output);
    const index = readFileSync(join(result.out, 'index.html'), 'utf8');
    assert.match(index, /class="ncode-hero not-content"/);
    assert.doesNotMatch(index, /ncode-hero__actions/);
  });
});

describe('a folder index page', () => {
  it('is no landing page: it keeps Starlight hero and the rules of any other page', () => {
    const library = copyOfFixture('landing-folder-index');
    writeFileSync(
      join(library, 'docs/site/guides/index.mdx'),
      '---\ntitle: Guides\ndescription: Each guide is one situation.\nhero:\n  title: Every guide\n---\n\n## Overview\n\nEach guide is one situation.\n',
    );
    const result = build('landing-folder-index', { library });
    assert.equal(result.code, 0, result.output);
    const index = readFileSync(join(result.out, 'guides/index.html'), 'utf8');
    assert.match(index, /class="hero"/);
    assert.doesNotMatch(index, /ncode-hero/);
  });
});

describe('a landing page that breaks a rule', () => {
  /** Builds a copy of the fixture whose landing page has `from` replaced by `to`, and returns the build's output. */
  function broken(name, from, to) {
    return failingBuild(name, (library) => {
      const file = join(library, 'docs/site/index.mdx');
      const text = readFileSync(file, 'utf8');
      assert.ok(text.includes(from), `the fixture's landing page has no ${JSON.stringify(from)}`);
      writeFileSync(
        file,
        text.replace(from, () => to),
      );
    });
  }
  const landing = /docs\/site\/index\.mdx is the landing page/;

  it('stops on a hero image', () => {
    const output = broken(
      'landing-image',
      'hero:\n  title:',
      'hero:\n  image:\n    file: ./_assets/lifecycle.svg\n    alt: A vault\n  title:',
    );
    assert.match(output, landing);
    assert.match(output, /it has a hero\.image/);
  });

  it('stops on tableOfContents false', () => {
    const output = broken('landing-toc', 'hero:\n', 'tableOfContents: false\nhero:\n');
    assert.match(output, landing);
    assert.match(output, /it sets tableOfContents: false/);
  });

  it('stops on a missing headline', () => {
    const output = broken('landing-title', '  title: Secrets that clean up after themselves.\n', '');
    assert.match(output, landing);
    assert.match(output, /it has no hero\.title/);
  });

  it('stops on a line of two paragraphs', () => {
    const output = broken(
      'landing-tagline',
      '    vault is disposed.\n',
      '    vault is disposed.\n\n    A second paragraph.\n',
    );
    assert.match(output, landing);
    assert.match(output, /more than one paragraph/);
  });

  it('stops on a third key', () => {
    const output = broken(
      'landing-actions',
      '      variant: secondary\n',
      '      variant: secondary\n    - text: The API\n      link: /reference/api/\n      variant: minimal\n',
    );
    assert.match(output, landing);
    assert.match(output, /it has 3 hero\.actions/);
  });

  it('stops on a section that is not one of the landing page sections', () => {
    const output = broken('landing-section', '## At a glance', '## Overview');
    assert.match(output, landing);
    assert.match(output, /its section "## Overview" is not one of the landing page's sections/);
  });

  it('stops without Start here', () => {
    const output = broken('landing-start', '## Start here\n\n', '');
    assert.match(output, landing);
    assert.match(output, /it has no "## Start here" section/);
  });

  it('stops on a badge image outside Badges', () => {
    const src = 'https://img.shields.io/badge/build-passing-green';
    const output = broken('landing-badge', '<Badges />\n', `<Badges />\n\n![Build](${src})\n`);
    assert.match(output, /docs\/site\/index\.mdx shows a badge image outside <Badges \/>/);
    assert.match(output, /^\s+https:\/\/img\.shields\.io\/badge\/build-passing-green$/m);
  });
});

describe('the fixture landing page in a browser', { skip: executable ? false : missing }, () => {
  const base = '/Fixture/';
  const heroParts = ['h1', 'ncode-hero__tagline', 'ncode-hero__actions', 'ncode-hero__install'];
  let site;
  let browser;

  before(async () => {
    const result = build('landing-browser');
    assert.equal(result.code, 0, result.output);
    site = await serve(result.out, base);
    browser = await chromium.launch();
  });

  after(async () => {
    await browser?.close();
    await site?.close();
  });

  /** The landing page at a window size and colour scheme, with its page errors collected in `errors`. */
  async function open(width, colorScheme) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme });
    const page = await context.newPage();
    page.errors = [];
    page.on('pageerror', (error) => page.errors.push(error.message));
    await visit(page, `${site.origin}${base}`);
    await page.evaluate(() => document.fonts.ready);
    return page;
  }

  /** What the page measures, in the page: the hero's parts, the badges' flow and the column they stay in. */
  function measure(parts) {
    const hero = document.querySelector('.ncode-hero');
    const part = (name) => hero.querySelector(name.includes('__') ? `.${name}` : name);
    const boxes = parts.map((name) => ({ name, box: part(name).getBoundingClientRect() }));
    const list = document.querySelector('.ncode-badges');
    const items = [...list.querySelectorAll(':scope > li')].map((item) => item.getBoundingClientRect());
    const listBox = list.getBoundingClientRect();
    const column = document.querySelector('.sl-markdown-content').getBoundingClientRect();
    const heroBox = hero.getBoundingClientRect();
    const tolerance = 0.5;
    const flow = items.every((box, index) => {
      if (index === 0) return true;
      const before = items[index - 1];
      if (box.top < before.top - tolerance) return false;
      return Math.abs(box.top - before.top) > tolerance || box.left >= before.right - tolerance;
    });
    const contained = items.every(
      (box) =>
        box.left >= listBox.left - tolerance &&
        box.right <= listBox.right + tolerance &&
        box.top >= listBox.top - tolerance &&
        box.bottom <= listBox.bottom + tolerance,
    );
    const probe = document.body.appendChild(document.createElement('span'));
    const read = (property, value) => {
      probe.style.cssText = `${property}: ${value}`;
      return getComputedStyle(probe)[property === 'font' ? 'fontSize' : property];
    };
    const style = (element) => getComputedStyle(element);
    const heading = [...document.querySelectorAll('.sl-heading-wrapper.level-h2')].filter(
      (wrapper) => wrapper.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    const result = {
      boxes,
      badgeCount: items.length,
      flow,
      contained,
      listRight: listBox.right,
      columnLeft: column.left,
      columnRight: column.right,
      columnWidth: column.width,
      heroLeft: heroBox.left,
      heroRight: heroBox.right,
      heroWidth: heroBox.width,
      imageHeights: [...list.querySelectorAll('img')].map((image) => image.getBoundingClientRect().height),
      // The wrapper also holds the anchor link's hidden label.
      headingBefore: heading.at(-1)?.querySelector('h2')?.textContent.trim(),
      taglineColour: style(part('ncode-hero__tagline')).color,
      secondaryText: read('color', 'var(--nc-color-text-secondary)'),
      h1Size: style(part('h1')).fontSize,
      pageTitleSize: read('font-size', 'var(--sl-text-h1)'),
      buttons: hero.querySelectorAll('.ncode-hero__actions a.sl-link-button').length,
      installText: part('ncode-hero__install').textContent,
      installWidth: part('ncode-hero__install').getBoundingClientRect().width,
      installRight: part('ncode-hero__install').getBoundingClientRect().right,
      heroBorder: style(hero).borderBottomStyle,
      tocWidth: document.querySelector('.ncode-columns starlight-toc')?.getBoundingClientRect().width ?? 0,
      hasToc: document.documentElement.hasAttribute('data-has-toc'),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
    probe.remove();
    return result;
  }

  /** The hero's parts have height and sit one under the other. */
  function assertHeroParts(found) {
    assert.deepEqual(
      found.boxes.map((part) => part.name),
      heroParts,
    );
    let top = Number.NEGATIVE_INFINITY;
    for (const { name, box } of found.boxes) {
      assert.ok(box.height > 0, `${name} has no height`);
      assert.ok(box.top > top, `${name} is not under the part before it`);
      top = box.top;
    }
  }

  /** The badges: eight, in one wrapping block that stays in the column, each image 20 px high, under its heading. */
  function assertBadges(found) {
    assert.equal(found.badgeCount, 8);
    assert.ok(found.flow, 'the badges are not in their order, one after the other');
    assert.ok(found.contained, 'a badge lies outside the list');
    assert.ok(found.listRight <= found.columnRight + 0.5, 'the badges reach past the column');
    assert.deepEqual(found.imageHeights, Array(8).fill(20));
    assert.equal(found.headingBefore, 'In the package');
  }

  it('draws the hero parts in order, keeps the index, and shows one row of badges under In the package, in both themes at 1440 px', async () => {
    for (const scheme of ['light', 'dark']) {
      const page = await open(1440, scheme);
      try {
        const found = await page.evaluate(measure, heroParts);
        assertHeroParts(found);
        assert.equal(found.taglineColour, found.secondaryText, `${scheme}: the tagline's colour`);
        assert.equal(found.h1Size, found.pageTitleSize, `${scheme}: the headline's size`);
        assert.equal(found.buttons, 2);
        assert.ok(found.installText.includes('dotnet add package NCode.Fixture'));
        assert.ok(found.installWidth <= 448, `the install command is ${found.installWidth} px wide`);
        assert.equal(found.heroBorder, 'solid');
        assert.ok(found.tocWidth > 0, 'the page lost its index');
        assertBadges(found);
        const situations = await page.evaluate(() => {
          const list = document.querySelector('.ncode-situations > ul');
          const items = [...list.children].map((item) => item.getBoundingClientRect().top);
          return { display: getComputedStyle(list).display, tops: items };
        });
        assert.equal(situations.display, 'grid');
        assert.equal(situations.tops.length, 2);
        assert.equal(situations.tops[0], situations.tops[1]);
        assert.deepEqual(page.errors, []);
      } finally {
        await page.context().close();
      }
    }
  });

  it('fits a phone window in both themes, with the headline at a page title size', async () => {
    for (const scheme of ['light', 'dark']) {
      const page = await open(390, scheme);
      try {
        const found = await page.evaluate(measure, heroParts);
        assert.ok(found.scrollWidth <= found.clientWidth, `${scheme}: the page scrolls sideways`);
        assert.ok(found.hasToc, 'the page lost its index');
        assertHeroParts(found);
        assert.equal(found.h1Size, found.pageTitleSize, `${scheme}: the headline's size`);
        assert.ok(found.installRight <= found.columnRight + 0.5, 'the install command reaches past the column');
        assertBadges(found);
        assert.deepEqual(page.errors, []);
      } finally {
        await page.context().close();
      }
    }
  });

  it('keeps the hero no wider than the content column at 1024 px, in both themes', async () => {
    for (const scheme of ['light', 'dark']) {
      const page = await open(1024, scheme);
      try {
        const found = await page.evaluate(measure, heroParts);
        assert.ok(found.scrollWidth <= found.clientWidth, `${scheme}: the page scrolls sideways`);
        assertHeroParts(found);
        assert.ok(found.heroWidth <= found.columnWidth + 0.5, `${scheme}: the hero is wider than the column`);
        assert.ok(found.heroLeft >= found.columnLeft - 0.5, `${scheme}: the hero starts left of the column`);
        assert.ok(found.heroRight <= found.columnRight + 0.5, `${scheme}: the hero reaches past the column`);
        assert.ok(
          found.installRight <= found.columnRight + 0.5,
          `${scheme}: the install command reaches past the column`,
        );
        assertBadges(found);
        assert.deepEqual(page.errors, []);
      } finally {
        await page.context().close();
      }
    }
  });
});

describe('a landing page whose site sets heroGlow', () => {
  const base = '/Fixture/';
  const library = copyOfFixture('landing-glow');
  const configFile = join(library, 'docs/site/site.config.json');
  writeFileSync(configFile, JSON.stringify({ ...JSON.parse(readFileSync(configFile, 'utf8')), heroGlow: true }));
  const result = build('landing-glow', { library });
  const html = (file) => readFileSync(join(result.out, file), 'utf8');

  it('marks the head for the glow, on the landing page alone', () => {
    assert.equal(result.code, 0, result.output);
    assert.match(html('index.html'), /class="ncode-hero not-content" data-glow>/);
    assert.doesNotMatch(html('404.html'), /data-glow/);
    assert.doesNotMatch(html('guides/derive-a-key/index.html'), /data-glow/);
  });

  describe('in a browser', { skip: executable ? false : missing }, () => {
    let site;
    let browser;

    before(async () => {
      assert.equal(result.code, 0, result.output);
      site = await serve(result.out, base);
      browser = await chromium.launch();
    });

    after(async () => {
      await browser?.close();
      await site?.close();
    });

    /** The landing page at a window width and colour scheme, with its page errors collected in `errors`. */
    async function open(width, colorScheme) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme });
      const page = await context.newPage();
      page.errors = [];
      page.on('pageerror', (error) => page.errors.push(error.message));
      await visit(page, `${site.origin}${base}`);
      await page.evaluate(() => document.fonts.ready);
      return page;
    }

    /**
     * What the page measures, in the page: the glow's box and paint, the room around the head, and the head's parts
     * with the glow and without it. `headline` replaces the headline's words first, when it is given.
     */
    function measure(headline) {
      const hero = document.querySelector('.ncode-hero');
      const title = hero.querySelector('h1');
      if (headline) title.textContent = headline;
      const sides = ({ left, top, right, bottom }) => ({ left, top, right, bottom });
      const box = (element) => sides(element.getBoundingClientRect());
      /** Where the head and each of its parts stand, and the headline's words, which are narrower than a headline that fills the column. */
      const parts = () => {
        const words = document.createRange();
        words.selectNodeContents(title);
        return {
          hero: box(hero),
          words: sides(words.getBoundingClientRect()),
          tagline: box(hero.querySelector('.ncode-hero__tagline')),
          actions: box(hero.querySelector('.ncode-hero__actions')),
          install: box(hero.querySelector('.ncode-hero__install')),
        };
      };
      const glow = getComputedStyle(title, '::before');
      // The glow is placed from the headline's own box.
      const headlineBox = box(title);
      const left = headlineBox.left + Number.parseFloat(glow.left);
      const top = headlineBox.top + Number.parseFloat(glow.top);
      const found = {
        lit: parts(),
        headline: headlineBox,
        glow: { left, top, right: left + Number.parseFloat(glow.width), bottom: top + Number.parseFloat(glow.height) },
        paint: {
          content: glow.content,
          display: glow.display,
          position: glow.position,
          zIndex: glow.zIndex,
          pointerEvents: glow.pointerEvents,
          mask: glow.maskImage,
        },
        // The room the page leaves around the head: the panel's padding, under the bar above it and beside the navigation.
        panel: box(hero.closest('.content-panel')),
        rem: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
      hero.removeAttribute('data-glow');
      found.plain = parts();
      found.plainContent = getComputedStyle(title, '::before').content;
      return found;
    }

    it('draws one disc centred on the headline and wider than it, inside the room around the head, and moves no part of the head, in both themes at 1440, 1024 and 390 px', async () => {
      for (const width of [1440, 1024, 390]) {
        for (const scheme of ['light', 'dark']) {
          const page = await open(width, scheme);
          try {
            const at = `${scheme} at ${width} px`;
            const found = await page.evaluate(measure);
            assert.deepEqual(
              { ...found.paint, mask: found.paint.mask.startsWith('radial-gradient(') },
              {
                content: '""',
                display: 'block',
                position: 'absolute',
                zIndex: '-1',
                pointerEvents: 'none',
                mask: true,
              },
              at,
            );
            const { glow, headline, panel } = found;
            const { words } = found.lit;
            // The whole headline stands inside the disc's box, which reaches past its words on every side.
            assert.ok(glow.left < words.left, `${at}: the glow starts after the headline's first letter`);
            assert.ok(glow.right > words.right, `${at}: the glow ends before the headline's last letter`);
            assert.ok(glow.top < words.top, `${at}: the glow starts under the headline's top`);
            assert.ok(glow.bottom > found.lit.tagline.bottom, `${at}: the glow ends over the tagline's foot`);
            const off = (glow.left + glow.right) / 2 - (headline.left + headline.right) / 2;
            assert.ok(Math.abs(off) <= 0.5, `${at}: the glow is ${off} px off the headline's centre`);
            // It stays in the room the page leaves: under the bar above the head, and beside the navigation.
            assert.ok(glow.top >= panel.top - 0.5, `${at}: the glow reaches over the panel's top`);
            // On a phone the panel's padding is the window's edge, which nothing reaches past to be scrolled to.
            if (width >= 1024) assert.ok(glow.left >= panel.left - 0.5, `${at}: the glow reaches under the navigation`);
            assert.ok(glow.right <= found.clientWidth + 0.5, `${at}: the glow reaches past the window's edge`);
            assert.ok(found.scrollWidth <= found.clientWidth, `${at}: the page scrolls sideways`);
            assert.deepEqual(found.lit, found.plain, `${at}: the glow moves a part of the head`);
            assert.equal(found.plainContent, 'none', `${at}: a head without the attribute draws a glow`);
            assert.deepEqual(page.errors, []);
          } finally {
            await page.context().close();
          }
        }
      }
    });

    it('gives a short headline a disc of the least width that starts where a long one does, at 1440 and 390 px', async () => {
      for (const width of [1440, 390]) {
        const page = await open(width, 'dark');
        try {
          const at = `at ${width} px`;
          const long = await page.evaluate(measure);
          await page.reload();
          await page.evaluate(() => document.fonts.ready);
          const found = await page.evaluate(measure, 'Keys');
          const { glow } = found;
          const { words } = found.lit;
          // 14rem each way from its centre, or half the window where that is less.
          const least = 2 * Math.min(14 * found.rem, width / 2);
          assert.ok(words.right - words.left < least / 2, `${at}: the headline is not a short one`);
          assert.ok(
            Math.abs(glow.right - glow.left - least) <= 0.5,
            `${at}: the glow is ${glow.right - glow.left} px wide`,
          );
          assert.ok(Math.abs(glow.left - long.glow.left) <= 0.5, `${at}: the glow starts at ${glow.left} px`);
          assert.ok(glow.left < words.left && glow.right > words.right, `${at}: the headline stands outside the glow`);
          assert.ok(glow.right <= found.clientWidth + 0.5, `${at}: the glow reaches past the window's edge`);
          assert.ok(found.scrollWidth <= found.clientWidth, `${at}: the page scrolls sideways`);
          assert.deepEqual(found.lit, found.plain, `${at}: the glow moves a part of the head`);
        } finally {
          await page.context().close();
        }
      }
    });

    it("keeps the head's words at 4.5 to 1 over the glow at its strongest, in both themes", async () => {
      for (const scheme of ['light', 'dark']) {
        const page = await open(1440, scheme);
        try {
          const found = await page.evaluate(() => {
            const hero = document.querySelector('.ncode-hero');
            const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
            /** The pixel that painting `layers` one over the other leaves: sRGB bytes, then its alpha. */
            const pixel = (...layers) => {
              canvas.clearRect(0, 0, 1, 1);
              for (const layer of layers) {
                canvas.fillStyle = layer;
                canvas.fillRect(0, 0, 1, 1);
              }
              return [...canvas.getImageData(0, 0, 1, 1).data];
            };
            const painted = (...layers) => pixel(...layers).slice(0, 3);
            const luminance = (colour) => {
              const [red, green, blue] = colour.map((byte) => {
                const channel = byte / 255;
                return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
              });
              return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
            };
            const contrast = (one, other) => {
              const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
              return (light + 0.05) / (dark + 0.05);
            };
            // The sheet the head stands on: the nearest ground under it that is painted.
            let ground;
            for (let element = hero; element && !ground; element = element.parentElement) {
              const colour = getComputedStyle(element).backgroundColor;
              if (pixel(colour)[3] === 255) ground = colour;
            }
            if (!ground) return { ground: null };
            const sheet = painted(ground);
            // The glow's tint with nothing masked off it, which is what its centre shows.
            const lit = painted(ground, getComputedStyle(hero.querySelector('h1'), '::before').backgroundColor);
            const words = (selector) => painted(getComputedStyle(hero.querySelector(selector)).color);
            return {
              glow: contrast(lit, sheet),
              headline: contrast(words('h1'), lit),
              tagline: contrast(words('.ncode-hero__tagline'), lit),
            };
          });
          assert.notEqual(found.ground, null, `${scheme}: nothing under the head paints a ground`);
          // A glow nobody can see would keep every contrast, so it has to tint the sheet.
          assert.ok(found.glow >= 1.15, `${scheme}: the glow is ${found.glow.toFixed(2)} to 1 against the sheet`);
          assert.ok(found.headline >= 4.5, `${scheme}: the headline is ${found.headline.toFixed(2)} to 1`);
          assert.ok(found.tagline >= 4.5, `${scheme}: the tagline is ${found.tagline.toFixed(2)} to 1`);
        } finally {
          await page.context().close();
        }
      }
    });

    it('leaves the glow out on paper, in forced colours and for a reader who asks for more contrast', async () => {
      const page = await open(1440, 'light');
      try {
        const display = () =>
          page.evaluate(() => getComputedStyle(document.querySelector('.ncode-hero > h1'), '::before').display);
        assert.equal(await display(), 'block');
        await page.emulateMedia({ media: 'print' });
        assert.equal(await display(), 'none', 'on paper');
        await page.emulateMedia({ media: 'screen', forcedColors: 'active' });
        assert.equal(await display(), 'none', 'in forced colours');
        await page.emulateMedia({ forcedColors: 'none', contrast: 'more' });
        assert.equal(await display(), 'none', 'with more contrast asked for');
        await page.emulateMedia({ contrast: 'no-preference' });
        assert.equal(await display(), 'block');
      } finally {
        await page.context().close();
      }
    });

    it('passes the layout check at every width', async () => {
      const problems = await checkLayout({
        out: result.out,
        base,
        browser: executable,
        pages: [{ name: 'docs/site/index.mdx', path: '' }],
      });
      assert.deepEqual(problems, []);
    });
  });
});
