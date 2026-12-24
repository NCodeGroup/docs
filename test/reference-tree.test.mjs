// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The navigation of an API reference as src/reference/tree.mjs works it out (ADR-1056): the tree of namespaces and
// types, the order of its pages, the breadcrumb of a page and what the rail's filter searches and keeps. The pages it
// reads are those of the fixture's model and of the made-up ones.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { alphabetical, referencePages } from '../src/reference/pages.mjs';
import {
  breadcrumbOf,
  KIND_GLYPHS,
  filterIndex,
  filterNote,
  glyphOf,
  matchFilter,
  referenceTree,
  treeOrder,
} from '../src/reference/tree.mjs';
import { fixtureModel } from './helpers.mjs';
import { longNamesModel, madeUpModel } from './made-up-reference.mjs';

const fixturePages = () => referencePages(JSON.parse(readFileSync(fixtureModel, 'utf8'))).pages;

/** A tree as lines: a namespace as `[label] path`, a type as `glyph label`, each step in two spaces further. */
const lines = (nodes, depth = 0) =>
  nodes.flatMap((node) => [
    `${'  '.repeat(depth)}[${node.label}] ${node.path ?? '-'}`,
    ...lines(node.namespaces, depth + 1),
    ...node.types.map((type) => `${'  '.repeat(depth + 1)}${type.glyph} ${type.label}`),
  ]);

/** A model of one package whose namespaces each hold one class, `Type`. */
const modelOf = (...namespaces) => ({
  version: 2,
  packages: [
    {
      name: 'Made.Up',
      project: 'src/Made.Up/Made.Up.csproj',
      namespaces: namespaces.map((name) => ({
        name,
        types: [{ id: `T:${name}.Type`, name: 'Type', kind: 'class', documentation: {} }],
      })),
    },
  ],
});

describe("the API reference's tree", () => {
  it('nests a namespace under the namespace it extends, labelled with the segments it adds', () => {
    assert.deepEqual(lines(referenceTree(fixturePages())), [
      '[NCode.Fixture] /reference/api/ncode-fixture/',
      '  [Streams] /reference/api/ncode-fixture-streams/',
      '    [Framing] /reference/api/ncode-fixture-streams-framing/',
      '      delegate PinnedVaultFrameWrittenToStreamNotificationHandler',
      '      struct VaultFrame',
      '    enum VaultStreamMode',
      '    extensions VaultStreams',
      '  class BoundedVaultLedger',
      '  interface IVaultLedger',
      '  record SealReceipt',
      '  class TypedVault<T>',
      '  class Vault',
      '  class VaultLedger',
      '  extensions VaultMembers',
      '  enum VaultStates',
    ]);
  });

  it('labels each namespace under no other in full when they share no start, and puts the global namespace last', () => {
    assert.deepEqual(lines(referenceTree(referencePages(longNamesModel()).pages)), [
      '[Another.Library.RemoteProviders.Facades] /reference/api/another-library-remoteproviders-facades/',
      '  interface IContainerMaterialProtector',
      '[Made.Up] /reference/api/made-up/',
      '  [RemoteProviders.Configuration] /reference/api/made-up-remoteproviders-configuration/',
      '    extensions DefaultRegistration',
      '  class ContainerRegistrationBuilder',
    ]);
    assert.deepEqual(
      referenceTree(referencePages(madeUpModel()).pages).map((node) => node.label),
      ['Made.Up', 'Global namespace'],
    );
  });

  it('puts the namespaces under no other under their common start, a node with no page', () => {
    const model = modelOf('NCode.Secrets.Azure', 'NCode.Secrets.AwsKms.Facades', 'NCode.Secrets.AwsKms');
    assert.deepEqual(lines(referenceTree(referencePages(model).pages)), [
      '[NCode.Secrets] -',
      '  [AwsKms] /reference/api/ncode-secrets-awskms/',
      '    [Facades] /reference/api/ncode-secrets-awskms-facades/',
      '      class Type',
      '    class Type',
      '  [Azure] /reference/api/ncode-secrets-azure/',
      '    class Type',
    ]);
  });

  it('nests no namespace under one whose name only starts with the same letters', () => {
    const model = modelOf('Made.Up', 'Made.Up.In', 'Made.Up.In.Boxes', 'Made.Upper', 'Other.Boxes');
    assert.deepEqual(
      lines(referenceTree(referencePages(model).pages)).filter((line) => line.includes('[')),
      [
        '[Made.Up] /reference/api/made-up/',
        '  [In] /reference/api/made-up-in/',
        '    [Boxes] /reference/api/made-up-in-boxes/',
        '[Made.Upper] /reference/api/made-upper/',
        '[Other.Boxes] /reference/api/other-boxes/',
      ],
    );
  });

  it("gives each kind of type the brand's mark, and a class of extension blocks its own", () => {
    for (const [kind, glyph] of [
      ['class', 'class'],
      ['record', 'record'],
      ['record struct', 'record'],
      ['struct', 'struct'],
      ['interface', 'interface'],
      ['enum', 'enum'],
      ['delegate', 'delegate'],
    ])
      assert.equal(glyphOf({ kind }), glyph, kind);
    assert.equal(glyphOf({ kind: 'class', extensions: [{}] }), 'extensions');
    assert.equal(glyphOf({ kind: 'class', extensions: [] }), 'class');
  });

  it("lists every mark a type's row may show, each a symbol of the brand's sprite", () => {
    assert.deepEqual(KIND_GLYPHS, ['class', 'record', 'struct', 'interface', 'enum', 'delegate', 'extensions']);
    const sprite = readFileSync(new URL('../vendor/brand/icons/sprite.svg', import.meta.url), 'utf8');
    for (const glyph of KIND_GLYPHS)
      assert.ok(sprite.includes(`<symbol id="i-kind-${glyph}"`), `the sprite lacks the symbol i-kind-${glyph}`);
  });

  it("orders names as the reference's index does, ignoring case, then as written", () => {
    assert.deepEqual(['b', 'B', 'a', 'A', 'IOStream', 'Id'].sort(alphabetical), ['A', 'a', 'B', 'b', 'Id', 'IOStream']);
  });

  it("lists its pages in the tree's order, a namespace before what it holds", () => {
    const order = treeOrder(referenceTree(fixturePages())).map(({ path }) => path.slice('/reference/api/'.length));
    assert.deepEqual(order.slice(0, 5), [
      'ncode-fixture/',
      'ncode-fixture-streams/',
      'ncode-fixture-streams-framing/',
      'ncode-fixture-streams-framing/pinnedvaultframewrittentostreamnotificationhandler/',
      'ncode-fixture-streams-framing/vaultframe/',
    ]);
    assert.equal(order.length, 15);
  });
});

describe("a page's breadcrumb", () => {
  const pages = fixturePages();
  const at = (path) => pages.find((page) => page.path === `/reference/api/${path}`);

  it("names a type's package, its namespace and the type", () => {
    assert.deepEqual(breadcrumbOf(at('ncode-fixture-streams/vaultstreammode/'), pages), {
      packages: [{ name: 'NCode.Fixture', path: '/reference/api/#ncode-fixture' }],
      namespace: { name: 'NCode.Fixture.Streams', path: '/reference/api/ncode-fixture-streams/' },
      type: 'VaultStreamMode',
    });
  });

  it('names each package that declares a namespace', () => {
    assert.deepEqual(breadcrumbOf(at('ncode-fixture-streams/'), pages), {
      packages: [
        { name: 'NCode.Fixture', path: '/reference/api/#ncode-fixture' },
        { name: 'NCode.Fixture.Streams', path: '/reference/api/#ncode-fixture-streams' },
      ],
      namespace: { name: 'NCode.Fixture.Streams', path: '/reference/api/ncode-fixture-streams/' },
    });
  });

  it('is none on the index', () => {
    assert.equal(breadcrumbOf(at(''), pages), undefined);
  });
});

describe("the filter's index", () => {
  const index = filterIndex(fixturePages());

  it("holds each type in the tree's order, and each member with its anchor", () => {
    assert.deepEqual(index.types.slice(0, 3), [
      {
        name: 'PinnedVaultFrameWrittenToStreamNotificationHandler',
        path: '/reference/api/ncode-fixture-streams-framing/pinnedvaultframewrittentostreamnotificationhandler/',
      },
      { name: 'VaultFrame', path: '/reference/api/ncode-fixture-streams-framing/vaultframe/' },
      { name: 'VaultStreamMode', path: '/reference/api/ncode-fixture-streams/vaultstreammode/' },
    ]);
    assert.equal(index.types.length, 12);
    const rent = index.members.find((member) => member.name === 'Rent(int, out Span<byte>)');
    assert.deepEqual(
      { ...rent, type: index.types[rent.type].name },
      {
        type: 'Vault',
        name: 'Rent(int, out Span<byte>)',
        anchor: 'rent-int-out-span-byte',
      },
    );
    const values = index.members.filter((member) => index.types[member.type].name === 'VaultStates');
    assert.deepEqual(
      values.map((member) => member.anchor),
      ['none', 'sealed', 'reading', 'sealedandreading'],
    );
  });

  it('keeps each type and member whose name holds the text, ignoring case and the white space around it', () => {
    const found = matchFilter(index, ' LEDGER ');
    assert.equal(found.length, 6);
    assert.deepEqual(
      found.types.map(({ type, start }) => [index.types[type].name, start]),
      [
        ['BoundedVaultLedger', 12],
        ['IVaultLedger', 6],
        ['VaultLedger', 5],
      ],
    );
    assert.deepEqual(
      found.members.map(({ member }) => index.members[member].name),
      ['BoundedVaultLedger(int)'],
    );
    assert.equal(filterNote(found, ' LEDGER '), '3 types and 1 member match “LEDGER”.');
  });

  it('says how many match, and what to do when none does', () => {
    assert.equal(filterNote(matchFilter(index, 'keep'), 'keep'), '3 members match “keep”.');
    assert.equal(filterNote(matchFilter(index, 'VaultFrame('), 'VaultFrame('), '1 member matches “VaultFrame(”.');
    assert.equal(filterNote(matchFilter(index, 'VaultStreams'), 'VaultStreams'), '1 type matches “VaultStreams”.');
    assert.equal(
      filterNote(matchFilter(index, 'zeroize'), 'zeroize'),
      'No type or member matches “zeroize”. Clear the filter to see every type.',
    );
    assert.deepEqual(matchFilter(index, '  '), { length: 0, types: [], members: [] });
    assert.equal(filterNote(matchFilter(index, '  '), '  '), '');
  });
});
