// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The extractor writes a library's public API as the model schema/api-reference.schema.json describes, and stops,
// naming the file and the line, on a public member without documentation, on a reference to nothing and on a type the
// model lacks. These tests run it as a site's build will, on copies of the fixture. The .NET tests in extractor/ show
// the rest.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { EOL } from 'node:os';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { validate } from '../src/json-schema.mjs';
import { copyOfFixture, root, work } from './helpers.mjs';

const VAULT = 'src/NCode.Fixture/Vault.cs';
const LEDGER = 'src/NCode.Fixture/VaultLedger.cs';
const EXPECTED = join(root, 'test', 'expected', 'fixture-api.json');
const built = join(work, 'extractor');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const schema = read(join(root, 'schema', 'api-reference.schema.json'));
/** The types of the expected model, by ID. */
const expectedTypes = () =>
  new Map(
    read(EXPECTED).packages.flatMap((item) =>
      item.namespaces.flatMap((namespace) => namespace.types.map((type) => [type.id, type])),
    ),
  );

/** Runs `dotnet` from the repository's root, whose global.json names the SDK, and leaves no build server behind. */
function dotnet(...args) {
  const env = { ...process.env, DOTNET_NOLOGO: '1', MSBUILDDISABLENODEREUSE: '1', UseSharedCompilation: 'false' };
  const result = spawnSync('dotnet', args, { cwd: root, env, encoding: 'utf8', timeout: 600_000 });
  assert.equal(result.error, undefined, 'dotnet does not start: install the .NET SDK that global.json names');
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

/** Runs the extractor on projects of a library, given by name. */
function extract(library, ...names) {
  const file = join(work, 'out', 'api-reference.json');
  rmSync(file, { force: true });
  const projects = names.flatMap((name) => ['--project', `src/${name}/${name}.csproj`]);
  const command = [join(built, 'NCode.Docs.Extractor.dll'), '--root', library, '--output', file, ...projects];
  return { ...dotnet(...command), file };
}

/** What the extractor prints for a copy of the fixture's first package that `change` breaks. */
function failure(name, change) {
  const library = copyOfFixture(name);
  change(library);
  const { code, output } = extract(library, 'NCode.Fixture');
  assert.equal(code, 1, output);
  return output;
}

/** Whether the extractor printed a whole line, which .NET ends with the platform's line break, CRLF on Windows. */
const printsLine = (output, line) => output.includes(`${line}${EOL}`);

/** Replaces text, which has to be there, in a file of a library. */
function replace(library, file, from, to) {
  const path = join(library, file);
  const text = readFileSync(path, 'utf8');
  assert.ok(text.includes(from), `${file} holds ${from}`);
  writeFileSync(
    path,
    text.replace(from, () => to),
  );
}

/** The line of a file of a library that holds some text. */
const lineOf = (library, file, text) =>
  readFileSync(join(library, file), 'utf8')
    .split('\n')
    .findIndex((line) => line.includes(text)) + 1;

/** JSON with each list and object on one line where it fits in 120 columns, so a change to the model reads well. */
function pretty(value, indent = '') {
  const line = JSON.stringify(value);
  if (indent.length + line.length <= 110 || typeof value !== 'object') return line;
  const inner = `${indent}  `;
  return Array.isArray(value)
    ? `[\n${value.map((item) => inner + pretty(item, inner)).join(',\n')}\n${indent}]`
    : `{\n${Object.entries(value)
        .map(([key, item]) => `${inner}${JSON.stringify(key)}: ${pretty(item, inner)}`)
        .join(',\n')}\n${indent}}`;
}

describe('the extractor', () => {
  before(() => {
    const { code, output } = dotnet('build', 'extractor/NCode.Docs.Extractor', '--output', built);
    assert.equal(code, 0, output);
  });

  it('passes its own tests, whose coverage the Coverage gate reads', () => {
    const results = join(root, 'artifacts', 'test-results');
    rmSync(results, { recursive: true, force: true });
    const collect = ['--collect', 'XPlat Code Coverage', '--results-directory', results];
    const { code, output } = dotnet('test', 'extractor/NCode.Docs.Extractor.Tests', ...collect);
    assert.equal(code, 0, output);
    assert.ok(readdirSync(results, { recursive: true }).some((file) => file.endsWith('coverage.cobertura.xml')));
  });

  it("writes the model of the fixture's packages, which its schema allows", () => {
    const { code, output, file } = extract(copyOfFixture('api'), 'NCode.Fixture', 'NCode.Fixture.Streams');
    assert.equal(code, 0, output);
    const model = read(file);
    assert.deepEqual(validate(model, schema), []);
    // To accept a change, run this file with DOCS_UPDATE_EXPECTED=1 and review what it does to the expected model.
    if (process.env.DOCS_UPDATE_EXPECTED === '1') writeFileSync(EXPECTED, `${pretty(model)}\n`);
    assert.deepEqual(model, read(EXPECTED));
  });

  it("holds each extension block with its members, one of them on another package's type", () => {
    const [vault, streams] = read(EXPECTED).packages.map((item) =>
      item.namespaces.flatMap((namespace) => namespace.types).flatMap((type) => type.extensions ?? []),
    );
    const kinds = (blocks) =>
      blocks.map((block) => block.members.map((member) => `${member.static ? 'static ' : ''}${member.kind}`));
    assert.deepEqual(kinds(vault), [
      ['property', 'method'],
      ['static property', 'static method', 'static operator'],
      ['method'],
    ]);
    assert.deepEqual(kinds(streams), [['method']]);
    assert.equal(streams[0].receiver.type[0].id, 'T:NCode.Fixture.Vault');
  });

  it('gives each type the extension blocks whose receiver it is, of every package', () => {
    const types = expectedTypes();
    const blocks = ['T:NCode.Fixture.VaultMembers', 'T:NCode.Fixture.Streams.VaultStreams']
      .flatMap((id) => types.get(id).extensions)
      .filter((block) => block.receiver.type[0].id === 'T:NCode.Fixture.Vault');
    assert.equal(blocks.length, 3);
    assert.deepEqual(
      types.get('T:NCode.Fixture.Vault').extendedBy,
      blocks.map((block) => block.id),
    );
  });

  it('gives each reference an entry of the model or a page on learn.microsoft.com', () => {
    const targets = [];
    const ids = new Set();
    JSON.stringify(read(EXPECTED), (key, value) => {
      if (key === 'target') targets.push(value.id);
      else if (value?.id) ids.add(value.id);
      return value;
    });
    assert.deepEqual(
      targets.filter((id) => !ids.has(id)),
      [],
    );
    const pages = new Map(read(EXPECTED).links.map(({ id, href }) => [id, href]));
    const dotnet = 'https://learn.microsoft.com/dotnet/api/system.collections.generic.list-1';
    assert.equal(pages.get('T:System.Collections.Generic.List`1'), dotnet);
    assert.equal(
      pages.get('M:System.Collections.Generic.List`1.Add(`0)'),
      `${dotnet}.add#system-collections-generic-list-1-add(-0)`,
    );
  });

  it('takes the documentation an <inheritdoc> names from an interface, a base class and a cref', () => {
    const types = expectedTypes();
    const member = (type, name) => types.get(`T:NCode.Fixture.${type}`).members.find((item) => item.name === name);
    const find = member('IVaultLedger', 'Find');
    for (const name of ['Find', 'this']) {
      const heir = member('VaultLedger', name);
      assert.deepEqual(heir.documentation.summary, find.documentation.summary);
      assert.deepEqual(heir.parameters[0].documentation, find.parameters[0].documentation);
    }
    const clear = member('VaultLedger', 'Clear');
    assert.deepEqual(member('BoundedVaultLedger', 'Clear').documentation, clear.documentation);
    assert.deepEqual(member('BoundedVaultLedger', 'Clear').returns, clear.returns);
  });

  for (const [title, name, from, to, problem] of [
    [
      'a cref that names nothing',
      'cref',
      '<see cref="Clear"/>',
      '<see cref="Forget"/>',
      "<see> names 'Forget', which is nothing the project has",
    ],
    [
      'a <seealso> that names nothing',
      'seealso',
      '<seealso cref="List{T}.Add(T)"/>',
      '<seealso cref="T:NCode.Fixture.Lost"/>',
      "<seealso> names 'NCode.Fixture.Lost', which is neither in the reference nor in Microsoft's map of the .NET documentation",
    ],
    [
      'an <inheritdoc> that names nothing',
      'inheritdoc',
      '    /// <summary>Forgets every receipt.</summary>\n    /// <returns>The number of receipts the ledger held.</returns>',
      '    /// <inheritdoc/>',
      '<inheritdoc> names nothing to inherit from: the declaration overrides and implements nothing',
    ],
  ]) {
    it(`stops on ${title}`, () => {
      let line;
      const output = failure(`api-${name}`, (library) => {
        line = lineOf(library, LEDGER, from.split('\n')[0]);
        replace(library, LEDGER, from, to);
      });
      assert.ok(printsLine(output, `  ${LEDGER}:${line}: ${problem}`), output);
    });
  }

  it('stops on a public member without a <summary>', () => {
    let line;
    const output = failure('api-member', (library) => {
      replace(library, VAULT, '    /// <summary>The number of bytes the vault holds.</summary>\n', '');
      line = lineOf(library, VAULT, 'public int Length');
    });
    assert.ok(printsLine(output, `  ${VAULT}:${line}: the public member 'Vault.Length' has no <summary>`), output);
  });

  it('stops on a member of an extension block without a <summary>', () => {
    const file = 'src/NCode.Fixture/VaultMembers.cs';
    let line;
    const output = failure('api-extension', (library) => {
      replace(library, file, '        /// <summary>Whether the vault holds no bytes.</summary>\n', '');
      line = lineOf(library, file, 'public bool IsEmpty');
    });
    const member = 'VaultMembers.extension(Vault).IsEmpty';
    assert.ok(printsLine(output, `  ${file}:${line}: the public member '${member}' has no <summary>`), output);
  });

  it('stops on a type a PublicAPI file declares and the model lacks', () => {
    const file = 'src/NCode.Fixture/PublicAPI.Unshipped.txt';
    let line;
    const output = failure('api-type', (library) => {
      const path = join(library, file);
      writeFileSync(path, `${readFileSync(path, 'utf8')}NCode.Fixture.LostVault\n`);
      line = lineOf(library, file, 'LostVault');
    });
    const problem = "declares the public type 'NCode.Fixture.LostVault', which the reference model of";
    assert.ok(printsLine(output, `  ${file}:${line}: ${problem} src/NCode.Fixture/NCode.Fixture.csproj lacks`), output);
  });

  it('stops on a project without a PublicAPI file', () => {
    const output = failure('api-files', (library) => {
      for (const name of ['Shipped', 'Unshipped']) rmSync(join(library, `src/NCode.Fixture/PublicAPI.${name}.txt`));
    });
    const problem = 'the project has neither PublicAPI.Shipped.txt nor PublicAPI.Unshipped.txt beside it';
    assert.ok(output.includes(`  src/NCode.Fixture/NCode.Fixture.csproj: ${problem}`), output);
  });
});

describe("the extractor's packages", () => {
  it('are pinned exactly, in brackets, since NuGet reads a version without them as the lowest it may take', () => {
    const folder = join(root, 'extractor');
    const references = readdirSync(folder, { recursive: true })
      .filter((file) => file.endsWith('.csproj'))
      .flatMap((file) => readFileSync(join(folder, file), 'utf8').match(/<PackageReference\b[^>]*>/g) ?? []);
    assert.notEqual(references.length, 0);
    assert.deepEqual(
      references.filter((reference) => !/ Version="\[\d+(\.\d+)+\]"/.test(reference)),
      [],
    );
  });
});

describe("the reference model's schema", () => {
  const changed = (change) => {
    const copy = read(EXPECTED);
    change(copy, copy.packages[0].namespaces[0].types[0]);
    return validate(copy, schema);
  };

  it('allows the version it describes alone', () => {
    assert.deepEqual(
      changed((copy) => Object.assign(copy, { version: 1 })),
      ['version must be one of 2'],
    );
  });

  it('takes a line as a whole number from 1', () => {
    const at = 'packages[0].namespaces[0].types[0].source.firstLine';
    assert.deepEqual(
      changed((_, type) => Object.assign(type.source, { firstLine: 0 })),
      [`${at} must be at least 1`],
    );
    assert.deepEqual(
      changed((_, type) => Object.assign(type.source, { firstLine: 1.5 })),
      [`${at} must be an integer, not number`],
    );
  });
});
