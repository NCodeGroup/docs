// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The landing page: its badges, its rules, the fixture's built landing page, failing builds, and the page in a
// browser.
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { badges, checkBadgeImages } from '../src/badges.mjs';
import { checkLanding } from '../src/landing.mjs';
import { work } from './helpers.mjs';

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
