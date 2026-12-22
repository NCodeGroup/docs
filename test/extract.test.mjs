// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A site whose configuration names its projects in apiReference gets its reference from its own build: the build runs
// the extractor, names a .NET SDK it does not find, and stops with what the extractor says. A site without the key
// needs no .NET, and the workflows install the SDKs scripts/reference-sdks.mjs names (ADR-1051).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { resolveLibrary } from '../src/library.mjs';
import { checkSdks, referenceSdks, sdkOf } from '../src/reference/extract.mjs';
import { build, copyOfFixture, copyWithApiMap, failingBuild, fixtureModel, root } from './helpers.mjs';

const TOOLCHAIN_SDK = join(root, 'global.json');
const CONFIG = 'docs/site/site.config.json';

/** Changes a library's configuration in place. */
function configure(library, change) {
  const file = join(library, CONFIG);
  const config = JSON.parse(readFileSync(file, 'utf8'));
  change(config);
  writeFileSync(file, JSON.stringify(config, null, 2));
}
const withoutReference = (library) => configure(library, (config) => delete config.apiReference);

/** Writes the global.json that names a library's SDK. */
const pin = (library, sdk) => writeFileSync(join(library, 'global.json'), JSON.stringify({ sdk }));

/** A folder outside this repository, whose global.json covers every folder in it. */
const outside = realpathSync(mkdtempSync(join(tmpdir(), 'ncode-sdk-')));
after(() => rmSync(outside, { recursive: true, force: true }));

/** An environment whose PATH has no dotnet. The tests run node by its full path. */
const noDotnet = { PATH: join(outside, 'no-tools'), Path: join(outside, 'no-tools') };

describe("a site's build", () => {
  it('writes the reference pages of the projects apiReference names, from the code beside them', () => {
    const library = copyOfFixture('extract');
    const file = join(library, 'src/NCode.Fixture/VaultStates.cs');
    const source = readFileSync(file, 'utf8');
    const changed = source.replace(/<summary>[^<]*<\/summary>/, '<summary>A summary of this test alone.</summary>');
    assert.notEqual(changed, source);
    writeFileSync(file, changed);
    const { code, output, out } = build('extract', { library, extract: true });
    assert.equal(code, 0, output);
    const html = (path) => readFileSync(join(out, 'reference/api', path, 'index.html'), 'utf8');
    assert.match(html('ncode-fixture'), /A summary of this test alone\./);
    assert.match(html('ncode-fixture-streams/vaultstreams'), /VaultStreams/);
  });

  it("stops with the extractor's message when the library's code or documentation stops it", () => {
    const library = copyOfFixture('extract-undocumented');
    const file = join(library, 'src/NCode.Fixture/PublicAPI.Unshipped.txt');
    writeFileSync(file, `${readFileSync(file, 'utf8')}NCode.Fixture.LostVault\n`);
    const { code, output } = build('extract-undocumented', { library, extract: true });
    assert.equal(code, 1, output);
    assert.match(output, /The library's API reference cannot be written:/);
    assert.match(output, /src\/NCode\.Fixture\/PublicAPI\.Unshipped\.txt:\d+: declares the public type/);
    assert.doesNotMatch(output, /\[build\]/);
  });

  it('names the SDK global.json asks for when there is no dotnet', () => {
    const library = copyOfFixture('extract-no-dotnet');
    pin(library, { version: '99.0.100' });
    const { code, output } = build('extract-no-dotnet', { library, extract: true, env: noDotnet });
    assert.equal(code, 1, output);
    assert.ok(output.includes(`needs the .NET SDK 99.0.100, which ${join(library, 'global.json')} asks for`), output);
    assert.match(output, /there is no dotnet on PATH/);
    assert.doesNotMatch(output, /Mounted/);
  });

  it('names the SDK global.json asks for when dotnet does not find it', () => {
    const library = copyOfFixture('extract-no-sdk');
    pin(library, { version: '99.0.100', rollForward: 'latestFeature' });
    const { code, output } = build('extract-no-sdk', { library, extract: true });
    assert.equal(code, 1, output);
    assert.ok(output.includes('needs the .NET SDK 99.0.100 (rollForward latestFeature), which '), output);
    assert.match(output, /dotnet finds none here:/);
  });

  it('stops with what dotnet says when the extractor does not build', () => {
    // NuGet takes its sources and its package folder from the environment: with both empty, the extractor's packages
    // do not restore, with no network.
    const source = join(outside, 'no-source');
    mkdirSync(source, { recursive: true });
    const library = copyOfFixture('extract-no-build');
    const env = { NUGET_PACKAGES: join(outside, 'no-packages'), RestoreSources: source };
    const { code, output } = build('extract-no-build', { library, extract: true, env });
    assert.equal(code, 1, output);
    assert.match(output, /The API reference's extractor does not build:/);
    assert.match(output, /NU1101/);
    assert.doesNotMatch(output, /\[build\]/);
  });

  it('runs no dotnet for a site without apiReference, or with a model it is given', () => {
    const library = copyOfFixture('extract-off');
    withoutReference(library);
    const off = build('extract-off', { library, extract: true, env: noDotnet });
    assert.equal(off.code, 0, off.output);
    assert.equal(existsSync(join(off.out, 'reference/api')), false);
    const given = build('extract-given', { args: ['--reference', fixtureModel], extract: true, env: noDotnet });
    assert.equal(given.code, 0, given.output);
    assert.equal(existsSync(join(given.out, 'reference/api/ncode-fixture/vault/index.html')), true);
  });
});

describe('apiReference', () => {
  const problem = (name, value) => {
    const library = copyOfFixture(`api-reference-${name}`);
    configure(library, (config) => {
      config.apiReference = value;
    });
    return () => resolveLibrary({ DOCS_LIBRARY: library });
  };

  it('names one or more project files, from the repository root with forward slashes', () => {
    assert.throws(problem('no-projects', {}), /apiReference needs "projects"/);
    assert.throws(problem('empty', { projects: [] }), /apiReference\.projects must have at least 1 entry/);
    const refused = ['src\\A\\A.csproj', '/src/A.csproj', '../A/A.csproj', 'src/A', '-x.csproj', '--x.csproj'];
    for (const [index, path] of refused.entries())
      assert.throws(
        problem(`form-${index}`, { projects: [path] }),
        /apiReference\.projects\[0\] .*does not have the form/,
      );
    assert.throws(problem('key', { projects: ['src/A/A.csproj'], exclude: [] }), /apiReference has an unknown key/);
  });

  it('stops a site that has an API map, naming both', () => {
    const output = failingBuild(
      'api-reference-and-map',
      (library) =>
        configure(library, (config) => {
          config.apiReference = { projects: ['src/NCode.Fixture/NCode.Fixture.csproj'] };
        }),
      copyWithApiMap('api-reference-map'),
    );
    assert.match(
      output,
      /docs\/site\/site\.config\.json turns the API reference on with "apiReference", and the site has an API map, docs\/site\/_components\/data\/api-map\.json/,
    );
  });
});

describe('the .NET SDKs a reference needs', () => {
  /** A library outside this repository, with the global.json it is given. */
  const libraryWith = (name, text) => {
    const folder = join(outside, name);
    mkdirSync(folder, { recursive: true });
    if (text !== undefined) writeFileSync(join(folder, 'global.json'), text);
    return { root: folder, configName: CONFIG, config: { apiReference: { projects: ['src/A/A.csproj'] } } };
  };
  const toolchain = readFileSync(TOOLCHAIN_SDK, 'utf8');

  it("are the library's, and the toolchain's when it is another", () => {
    const same = referenceSdks(libraryWith('same', toolchain));
    assert.equal(same.library.file, join(outside, 'same', 'global.json'));
    assert.equal(same.extractor, undefined);
    const other = referenceSdks(libraryWith('other', '{ "sdk": { "version": "99.0.100" } }'));
    assert.equal(other.library.version, '99.0.100');
    assert.equal(other.extractor.file, TOOLCHAIN_SDK);
    assert.deepEqual(referenceSdks({ root: outside, configName: CONFIG, config: {} }), {});
  });

  it('come from the nearest global.json, comments and a byte order mark included', () => {
    const { root: folder } = libraryWith(
      'nearest',
      '\uFEFF{\n  // the SDK, see https://example.test/\n  "sdk": { /* pinned */ "version": "99.0.100", "rollForward": "patch" }\n}',
    );
    mkdirSync(join(folder, 'inner'), { recursive: true });
    assert.deepEqual(sdkOf(join(folder, 'inner')), {
      file: join(folder, 'global.json'),
      version: '99.0.100',
      rollForward: 'patch',
    });
  });

  it('stop the build when no global.json names one, or the file is not JSON', () => {
    const message = /turns the API reference on with "apiReference", and no global\.json names the \.NET SDK/;
    assert.throws(() => referenceSdks(libraryWith('none')), message);
    assert.throws(() => referenceSdks(libraryWith('no-version', '{ "msbuild-sdks": {} }')), message);
    assert.throws(() => referenceSdks(libraryWith('not-json', 'sdk')), /global\.json is not valid JSON/);
  });

  it("stop the build when the toolchain's global.json names none, naming that file", () => {
    const { root: folder } = libraryWith('toolchain-no-version', '{ "msbuild-sdks": {} }');
    assert.throws(
      () => referenceSdks(libraryWith('pinned', toolchain), folder),
      (error) => error.message.startsWith(`${join(folder, 'global.json')} names no .NET SDK`),
    );
  });

  it('are each named when both are missing', () => {
    const library = libraryWith('both-missing', '{ "sdk": { "version": "99.0.100" } }');
    assert.throws(
      () => checkSdks(library, noDotnet),
      ({ message }) => {
        assert.equal(message.match(/The site's API reference needs the \.NET SDK/g).length, 2, message);
        assert.ok(message.includes(`${join(library.root, 'global.json')} asks for and which loads`), message);
        assert.ok(message.includes(`${TOOLCHAIN_SDK} asks for and which builds the toolchain's extractor`), message);
        return true;
      },
    );
  });

  it('are printed for the workflows by scripts/reference-sdks.mjs', () => {
    const printed = (library) => {
      const { INIT_CWD: _cwd, DOCS_CONTENT: _content, ...env } = process.env;
      const script = join(root, 'scripts', 'reference-sdks.mjs');
      return spawnSync(process.execPath, [script], { env: { ...env, DOCS_LIBRARY: library }, encoding: 'utf8' });
    };
    const library = copyOfFixture('extract-sdks');
    assert.equal(printed(library).stdout, `library=${TOOLCHAIN_SDK}\n`);
    // site.yml names a library at its repository's root by the folder and a dot.
    assert.equal(printed(`${library}/.`).stdout, `library=${TOOLCHAIN_SDK}\n`);
    pin(library, { version: '99.0.100' });
    assert.equal(printed(library).stdout, `library=${join(library, 'global.json')}\nextractor=${TOOLCHAIN_SDK}\n`);
    withoutReference(library);
    assert.equal(printed(library).stdout, '');
    rmSync(join(library, CONFIG));
    const failed = printed(library);
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /site\.config\.json/);
  });
});
