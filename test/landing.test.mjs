// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The landing page: its badges, its rules, the fixture's built landing page, failing builds, and the page in a
// browser.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { badges, checkBadgeImages } from '../src/badges.mjs';
import { checkLanding } from '../src/landing.mjs';
import { resolveLibrary } from '../src/library.mjs';
import { build, copyOfFixture, failingBuild, fixture, productFixture, work } from './helpers.mjs';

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
        '<img src="https://">',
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
    const html = strays
      .map((src) => (src.includes('codecov') ? `<img src='${src}'>` : `<img src="${src}">`))
      .join('\n');
    assert.throws(
      () => check('five', html),
      (error) => {
        assert.ok(error.message.startsWith(`${page} shows 5 badge images outside <Badges />:`), error.message);
        for (const src of strays) assert.ok(error.message.includes(`  ${src}`), src);
        return true;
      },
    );
    assert.throws(() => check('one', `<img src="${strays[0]}">`), /docs\/site\/index\.mdx shows a badge image outside/);
  });
});

describe('the landing page rules', () => {
  const page = 'docs/site/index.mdx';
  const hero = {
    title: 'Secrets that clean up after themselves.',
    tagline: 'It seals a secret.',
    actions: [{ text: 'Get started' }, { text: 'How it works' }],
  };
  const sections = [
    'Start here',
    'At a glance',
    'What it does, and what it does not',
    'Find your situation',
    'In the package',
  ];
  const headingsOf = (texts) => texts.map((text) => ({ depth: 2, text }));
  const check = (data, texts = sections) => checkLanding({ data, headings: headingsOf(texts), page });

  it('pass a landing page that keeps them', () => {
    check({ hero });
    check({ hero: { title: hero.title } }, ['Start here']);
    checkLanding({
      data: { hero },
      headings: [
        { depth: 3, text: 'Details' },
        ...headingsOf(sections.slice(0, 2)),
        { depth: 3, text: 'Details' },
        ...headingsOf(sections.slice(2)),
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
    assert.match(index, /class="ncode-hero__package"[^>]*>NCode\.Fixture</);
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
    assert.ok(output.includes(src), output);
  });
});
