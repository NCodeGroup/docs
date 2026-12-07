// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The names a site's own components may not use: a part the toolchain ships, and the landing page's parts.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { checkComponentNames, shippedComponents } from '../src/shipped.mjs';
import { copyOfFixture, failingBuild, fixture, root } from './helpers.mjs';

const COMPONENTS = 'docs/site/_components';
const SHIPS = (name) =>
  `has the name of a part the toolchain ships: remove it, and write import { ${name} } from '@ncodegroup/docs/components'`;
const LANDING = "has a name the landing page's parts keep: remove it;";

/** The library a copy of the fixture is, as the check reads it. */
const libraryOf = (folder) => ({ contentDirectory: join(folder, 'docs', 'site'), contentPath: 'docs/site' });

/** A copy of the fixture holding the given files under `_components/`, by path. */
const copyWith = (name, files) => {
  const folder = copyOfFixture(name);
  for (const [path, text] of Object.entries(files)) {
    const file = join(folder, COMPONENTS, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return folder;
};

describe('the names a site may not use', () => {
  it('passes the fixture, whose own ByteGrid is not named', () => {
    assert.doesNotThrow(() => checkComponentNames(libraryOf(fixture)));
  });

  it('passes a site with no _components folder', () => {
    const folder = copyOfFixture('shipped-none');
    rmSync(join(folder, COMPONENTS), { recursive: true, force: true });
    assert.doesNotThrow(() => checkComponentNames(libraryOf(folder)));
  });

  it('refuses a copy of a part the toolchain ships', () => {
    const folder = copyWith('shipped-part', { 'Pitfalls.astro': '<p>copy</p>\n' });
    assert.throws(
      () => checkComponentNames(libraryOf(folder)),
      (error) => {
        assert.match(error.message, /docs\/site\/_components\/Pitfalls\.astro has the name of a part/);
        assert.match(error.message, /import \{ Pitfalls \} from '@ncodegroup\/docs\/components'/);
        assert.doesNotMatch(error.message, /ByteGrid/);
        return true;
      },
    );
  });

  it('refuses the landing page parts', () => {
    const folder = copyWith('shipped-landing', { 'LandingHero.astro': '', 'HeroArt.astro': '' });
    assert.throws(
      () => checkComponentNames(libraryOf(folder)),
      (error) => {
        assert.ok(error.message.includes(`${COMPONENTS}/LandingHero.astro ${LANDING}`), error.message);
        assert.ok(error.message.includes(`${COMPONENTS}/HeroArt.astro ${LANDING}`), error.message);
        return true;
      },
    );
  });

  it('refuses a file at any depth', () => {
    const folder = copyWith('shipped-deep', { 'lib/Status.ts': 'export {};\n' });
    assert.throws(
      () => checkComponentNames(libraryOf(folder)),
      (error) => {
        assert.ok(error.message.includes(`${COMPONENTS}/lib/Status.ts ${SHIPS('Status')}`), error.message);
        return true;
      },
    );
  });

  it('lists several files in one message, in path order', () => {
    const folder = copyWith('shipped-several', { 'Status.astro': '', 'LandingPair.astro': '' });
    assert.throws(
      () => checkComponentNames(libraryOf(folder)),
      (error) => {
        const pair = error.message.indexOf(`${COMPONENTS}/LandingPair.astro`);
        const status = error.message.indexOf(`${COMPONENTS}/Status.astro`);
        assert.ok(pair > 0 && status > pair, error.message);
        return true;
      },
    );
  });

  it('takes the names to refuse as an argument', () => {
    const folder = copyOfFixture('shipped-names');
    assert.throws(
      () => checkComponentNames(libraryOf(folder), ['ByteGrid']),
      /_components\/ByteGrid\.astro has the name/,
    );
  });
});

describe('a name the build checks', () => {
  it('fails a site that copies a part, before Astro starts', () => {
    const output = failingBuild('shipped-build', (folder) => {
      writeFileSync(join(folder, COMPONENTS, 'Badges.astro'), '<p>copy</p>\n');
    });
    assert.ok(output.includes(`${COMPONENTS}/Badges.astro ${SHIPS('Badges')}`), output);
    assert.ok(!output.includes('[build]'), output);
  });
});

describe('the contract', () => {
  it('CONTRACT.md section 7 lists the components the toolchain ships', () => {
    const contract = readFileSync(join(root, 'CONTRACT.md'), 'utf8');
    const start = contract.indexOf("seven of this toolchain's own");
    assert.notEqual(start, -1);
    const prefix = '| `<';
    const names = contract
      .slice(start)
      .split('\n')
      .filter((line) => line.startsWith(prefix))
      .map((line) => /^\| `<(\w+)/.exec(line)[1]);
    assert.deepEqual([...names].sort(), shippedComponents());
  });
});
