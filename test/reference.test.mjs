// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The API reference's pages are worked out from its model before Astro starts: which pages there are, at which
// address, what stands on each, how a name and a sentence read as HTML, and which model is refused. What a built page
// holds is test/reference-pages.test.mjs's.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { listPages, resolveLibrary } from '../src/library.mjs';
import { sourceUrl } from '../src/links/source-links.mjs';
import {
  breakableHtml,
  calledOn,
  dotnetPage,
  kindOf,
  marks,
  meaning,
  plainText,
  referenceMarkup,
} from '../src/reference/markup.mjs';
import { MODEL_VERSION, readReference } from '../src/reference/model.mjs';
import { memberName, namedType, referencePages } from '../src/reference/pages.mjs';
import { fixture, fixtureModel, root, work } from './helpers.mjs';
import { entry, keyword, madeUpModel, named, paragraph, text } from './made-up-reference.mjs';

const library = resolveLibrary({ DOCS_LIBRARY: fixture });
const sitePages = listPages(library);

/** Reads the made-up model after `change` has edited it. */
function read(name, change = () => {}, pages = sitePages) {
  const model = madeUpModel();
  const changed = change(model) ?? model;
  const folder = join(work, 'references');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${name}.json`);
  writeFileSync(file, typeof changed === 'string' ? changed : JSON.stringify(changed));
  return readReference(file, library, pages);
}

const { pages, types, members, navigation } = referencePages(madeUpModel());
const typeOf = (id) => types.get(id);
const sectionsOf = (id) => typeOf(id).sections.map(({ title, id: anchor }) => `${title} #${anchor}`);
const membersOf = (id, title) =>
  typeOf(id)
    .sections.find((section) => section.title === title)
    .members.map(({ name, id: anchor }) => `${name} #${anchor}`);

describe("the API reference's pages", () => {
  it('are the index, then each namespace with its types, at the addresses ADR-1042 gives', () => {
    assert.deepEqual(
      pages.map(({ kind, name, path }) => `${kind} ${name} ${path}`),
      [
        'index API reference /reference/api/',
        'namespace Global namespace /reference/api/global/',
        'type Helpers /reference/api/global/helpers/',
        'namespace Made.Up /reference/api/made-up/',
        'type Box<T> /reference/api/made-up/box-1/',
        'type Box<T>.Lid /reference/api/made-up/box-1-lid/',
        'type BoxMembers /reference/api/made-up/boxmembers/',
        'type Label /reference/api/made-up/label/',
        'type Measure /reference/api/made-up/measure/',
        'type Opener /reference/api/made-up/opener/',
        'type Size /reference/api/made-up/size/',
      ],
    );
  });

  it('are named in the navigation, the index as Overview and then each namespace', () => {
    assert.deepEqual(navigation, {
      label: 'API',
      items: [
        { label: 'Overview', link: '/reference/api/' },
        {
          label: 'Global namespace',
          link: '/reference/api/global/',
          attrs: { title: 'Global namespace', 'data-wraps': true },
        },
        { label: 'Made.\u200bUp', link: '/reference/api/made-up/', attrs: { title: 'Made.Up', 'data-wraps': true } },
      ],
    });
  });

  it('are named under the outermost namespace above them, one that only starts with the same letters aside', () => {
    const model = madeUpModel();
    const names = ['Made.Up', 'Made.Up.In', 'Made.Up.In.Boxes', 'Made.Upper', 'Other.Boxes', ''];
    model.packages = [{ ...model.packages[0], namespaces: names.map((name) => ({ name, types: [] })) }];
    assert.deepEqual(
      referencePages(model).navigation.items.map(({ label, attrs }) => [label.replaceAll('\u200b', ''), attrs?.title]),
      [
        ['Overview', undefined],
        ['Global namespace', 'Global namespace'],
        ['Made.Up', 'Made.Up'],
        ['In', 'Made.Up.In'],
        ['In.Boxes', 'Made.Up.In.Boxes'],
        ['Made.Upper', 'Made.Upper'],
        ['Other.Boxes', 'Other.Boxes'],
      ],
    );
  });

  it('list the packages on the index and the kinds of type on a namespace, which packages may share', () => {
    const [index, , , madeUp] = pages;
    assert.deepEqual(
      index.sections.map(({ title, id, namespaces }) => [
        title,
        id,
        namespaces.map(({ page, count }) => `${page.name} ${count}`),
      ]),
      [
        ['Made.Up', 'made-up', ['Global namespace 1', 'Made.Up 6']],
        ['Made.Up.More', 'made-up-more', ['Made.Up 1']],
      ],
    );
    assert.deepEqual(
      madeUp.packages.map(({ name }) => name),
      ['Made.Up', 'Made.Up.More'],
    );
    assert.deepEqual(
      madeUp.sections.map(({ title, types: held }) => `${title}: ${held.map(({ name }) => name).join(' ')}`),
      ['Classes: Box<T> Box<T>.Lid BoxMembers Label', 'Structs: Measure Size', 'Delegates: Opener'],
    );
  });

  it('hold the sections of a type in the order of the guidelines, and give each its anchor before the members', () => {
    assert.deepEqual(sectionsOf('T:Made.Up.Box`1'), [
      'Declaration #declaration',
      'Type parameters #type-parameters',
      'Remarks #remarks',
      'Examples #examples',
      'Constructors #constructors',
      'Fields #fields',
      'Indexers #indexers',
      'Methods #methods',
      'Events #events',
      'Extensions #extensions',
      'See also #see-also',
    ]);
    // A field named as a section takes the next number.
    assert.deepEqual(membersOf('T:Made.Up.Box`1', 'Fields'), ['Declaration #declaration-2']);
    assert.ok(typeOf('T:Made.Up.Box`1').anchors.has('declaration-2'));
  });

  it('keep the overloads of a method together, the one with fewer parameters first', () => {
    assert.deepEqual(membersOf('T:Made.Up.Box`1', 'Methods'), [
      'Open<TKey>() #open-tkey',
      'Open(int, string[]) #open-int-string',
      'Close() #close',
    ]);
  });

  it('name an operator in its anchor, where its symbol has no letters', () => {
    assert.deepEqual(membersOf('T:Made.Up.Size', 'Operators'), ['operator +(Size, Size) #operator-addition-size-size']);
  });

  it('list what other types declare for a type, from an extension block and from a method with `this`', () => {
    const extensions = typeOf('T:Made.Up.Box`1').sections.find(({ title }) => title === 'Extensions');
    assert.deepEqual(
      extensions.entries.map(({ name, from, path }) => `${name} ${from.name} ${path}`),
      [
        'Create() BoxMembers /reference/api/made-up/boxmembers/#create',
        'Empty(Box<T>) Helpers /reference/api/global/helpers/#empty-box-t',
        'IsOpen BoxMembers /reference/api/made-up/boxmembers/#isopen',
      ],
    );
    assert.deepEqual(sectionsOf('T:Made.Up.BoxMembers'), [
      'Declaration #declaration',
      'Extensions for Box<T> #extensions-for-box-t',
    ]);
  });

  it('give each member its address by its documentation ID: the page of its type, and its anchor there', () => {
    for (const [id, address] of [
      ['F:Made.Up.Box`1.Declaration', '/reference/api/made-up/box-1/#declaration-2'],
      ['M:Made.Up.Box`1.Open(System.Int32,System.String)', '/reference/api/made-up/box-1/#open-int-string'],
      [
        'M:Made.Up.Size.op_Addition(Made.Up.Size,Made.Up.Size)',
        '/reference/api/made-up/size/#operator-addition-size-size',
      ],
      ['P:Made.Up.BoxMembers.<G>$1.IsOpen', '/reference/api/made-up/boxmembers/#isopen'],
      ['M:Helpers.Empty', '/reference/api/global/helpers/#empty-box-t'],
      ['M:Made.Up.Box`1.Nope', undefined],
    ])
      assert.equal(members.get(id), address, id);
    const ofFixture = referencePages(JSON.parse(readFileSync(fixtureModel, 'utf8'))).members;
    assert.equal(
      ofFixture.get('F:NCode.Fixture.VaultStates.Sealed'),
      '/reference/api/ncode-fixture/vaultstates/#sealed',
    );
  });

  it('are refused when two entries get one address, which ignores case', () => {
    const model = madeUpModel();
    model.packages[0].namespaces[0].types.push(entry('class', 'T:Made.Up.SIZE', 'SIZE'));
    assert.throws(() => referencePages(model), {
      message:
        'The API reference gives one address, /reference/api/made-up/size/, to T:Made.Up.SIZE and to T:Made.Up.Size: rename one of them, since an address ignores case (ADR-1042).',
    });
    const spaced = madeUpModel();
    spaced.packages[0].namespaces.push({ name: 'Made_Up', types: [entry('class', 'T:Made_Up.A', 'A')] });
    assert.doesNotThrow(() => referencePages(spaced));
    spaced.packages[0].namespaces.push({ name: 'made.up', types: [entry('class', 'T:made.up.A', 'A')] });
    assert.throws(() => referencePages(spaced), /to the namespace Made\.Up and to the namespace made\.up: /);
  });
});

describe('a name in the API reference', () => {
  it('is a member as C# calls it', () => {
    const parameters = [
      { name: 'a', modifier: 'this', type: [keyword('int')] },
      { name: 'b', modifier: 'ref readonly', type: [named('T')] },
    ];
    assert.equal(memberName({ kind: 'indexer', name: 'this', parameters }), 'this[int, ref readonly T]');
    assert.equal(memberName({ kind: 'method', name: 'M', parameters }), 'M(int, ref readonly T)');
    assert.equal(memberName({ kind: 'constructor', name: 'Box' }), 'Box()');
    assert.equal(memberName({ kind: 'event', name: 'Opened' }), 'Opened');
  });

  it('names the type a line is of, and none for an array, a pointer, a tuple or a type parameter', () => {
    const span = [named('Span', 'T:System.Span`1'), text('<'), named('Key', 'T:Key'), text('>')];
    assert.equal(namedType(span), 'T:System.Span`1');
    assert.equal(namedType([...span, text('?')]), 'T:System.Span`1');
    assert.equal(namedType([named('Outer', 'T:Outer'), text('.'), named('Inner', 'T:Outer.Inner')]), 'T:Outer.Inner');
    assert.equal(namedType([...span, text('[]')]), undefined);
    assert.equal(namedType([named('Key', 'T:Key'), text('*')]), undefined);
    assert.equal(namedType([text('('), ...span, text(', '), ...span, text(')')]), undefined);
    assert.equal(namedType([named('T')]), undefined);
  });

  it('says its kind, and that it is static, except for an operator', () => {
    assert.equal(kindOf({ kind: 'class', static: true }), 'static class');
    assert.equal(kindOf({ kind: 'property' }), 'property');
    assert.equal(kindOf({ kind: 'operator', static: true }), 'operator');
  });
});

describe('the markup of the API reference', () => {
  const markup = referenceMarkup({
    entryPage: (id) => ({ 'T:Key': '/Base/key/', 'M:Key.Turn(System.Int32)': '/Base/key/#turn-int' })[id],
    learnPage: (id) => (id === 'T:System.Lazy`1' ? 'https://learn.microsoft.com/dotnet/api/system.lazy-1' : undefined),
    link: ({ href, text: words, whole }) => `[${href}|${words}|${whole}]`,
  });
  const span = 'https://learn.microsoft.com/dotnet/api/system.span-1';
  const key = { id: 'T:Key', name: 'Key' };

  it("links a type's page in the reference and a .NET type's page, and no other type", () => {
    assert.equal(dotnetPage('T:System.Span`1'), span);
    assert.equal(dotnetPage('T:SystemX.Y'), undefined);
    assert.equal(markup.type([named('Key', 'T:Key')]), '<a href="/Base/key/">Key</a>');
    assert.equal(markup.type([named('Other', 'T:Other.Type')]), '<code>Other</code>');
    assert.equal(markup.type([named('T')]), '<code>T</code>');
  });

  it('makes a type one link when it names one page, and a link for each when it names several', () => {
    const open = [named('Span', 'T:System.Span`1'), text('<')];
    assert.equal(markup.type([...open, keyword('byte'), text('>')]), `<a href="${span}">Span&lt;byte&gt;</a>`);
    assert.equal(
      markup.type([...open, named('Key', 'T:Key'), text('>')]),
      `<a href="${span}">Span</a>&lt;<a href="/Base/key/">Key</a>&gt;`,
    );
  });

  it("links a keyword of C# to its type's page, but not in a declaration", () => {
    const int = 'https://learn.microsoft.com/dotnet/api/system.int32';
    assert.equal(markup.type([keyword('int'), text('[]')]), `<a href="${int}">int[]</a>`);
    assert.equal(markup.type([keyword('void')]), '<code>void</code>');
    assert.equal(
      markup.type([text('('), keyword('int'), text(', '), keyword('int'), text(')')]),
      '<code>(int, int)</code>',
    );
    assert.equal(
      markup.declarationLine([
        keyword('int'),
        text(' '),
        named('Key', 'T:Key'),
        text(' < '),
        { kind: 'literal', text: '1' },
      ]),
      '<span class="tk-k">int</span> <a href="/Base/key/"><span class="tk-t">Key</span></a> &lt; <span class="tk-n">1</span>',
    );
  });

  it('escapes the text of a comment', () => {
    assert.equal(markup.inlines([text('a < b & "c"')]).includes('<'), false);
    assert.equal(
      markup.symbol({ id: 'M:Vault.Rent', name: 'Vault.Rent(int, out Span<byte>)' }),
      '<code>Vault.Rent(int, out Span&lt;byte&gt;)</code>',
    );
    assert.equal(
      markup.inlines([
        { kind: 'typeparamref', name: 'T' },
        { kind: 'keyword', text: 'null' },
      ]),
      '<code>T</code><code>null</code>',
    );
  });

  it('hands a link over with its words, and says whether it is all its paragraph holds', () => {
    const link = { kind: 'link', href: '/a/' };
    assert.equal(markup.inlines([link]), '[/a/|undefined|true]');
    assert.equal(markup.inlines([{ ...link, content: [text('b')] }, text('.')]), '[/a/|b|false].');
    assert.equal(markup.seeAlso({ href: '/a/' }), '[/a/|undefined|true]');
    assert.equal(markup.seeAlso({ target: key }), '<a href="/Base/key/"><code>Key</code></a>');
  });

  it('links the words an author gave a reference when its page is known, and never inside another link', () => {
    const run = { id: 'M:Other.Run', name: 'Other.Run()' };
    assert.equal(markup.seeAlso({ target: key, content: [text('the key')] }), '<a href="/Base/key/">the key</a>');
    assert.equal(markup.inlines([{ kind: 'see', target: key, content: [text('it')] }]), '<a href="/Base/key/">it</a>');
    assert.equal(markup.seeAlso({ target: run, content: [text('run it')] }), 'run it');
    const inside = { kind: 'emphasis', content: [{ kind: 'link', href: '/a/' }] };
    assert.equal(markup.seeAlso({ target: key, content: [inside] }), '<em>[/a/|undefined|true]</em>');
    assert.equal(
      markup.seeAlso({ target: key, content: [{ kind: 'see', target: run, content: [text('run')] }] }),
      'run',
    );
  });

  it('links a member of the library to its anchor, by its name or by the words an author gave it', () => {
    const turn = { id: 'M:Key.Turn(System.Int32)', name: 'Key.Turn(int)' };
    assert.equal(markup.symbol(turn), '<a href="/Base/key/#turn-int"><code>Key.Turn(int)</code></a>');
    assert.equal(markup.seeAlso({ target: turn, content: [text('turn')] }), '<a href="/Base/key/#turn-int">turn</a>');
  });

  it('writes a reference inside a link as its words or its name, with no link of its own', () => {
    const content = [
      text('How '),
      { kind: 'see', target: key },
      { kind: 'emphasis', content: [{ kind: 'see', target: key, content: [text(' turns')] }] },
    ];
    const words = 'How <code>Key</code><em> turns</em>';
    assert.equal(markup.inlines([{ kind: 'link', href: '/a/', content }]), `[/a/|${words}|true]`);
    assert.equal(markup.seeAlso({ href: '/a/', content }), `[/a/|${words}|true]`);
  });

  it('writes a link inside a link as its words, or as its address when it has none', () => {
    const content = [
      { kind: 'link', href: '/b/', content: [text('b')] },
      text(' and '),
      { kind: 'emphasis', content: [{ kind: 'link', href: '/c/' }] },
    ];
    const words = 'b and <em>/c/</em>';
    assert.equal(markup.inlines([{ kind: 'link', href: '/a/', content }]), `[/a/|${words}|true]`);
    assert.equal(markup.seeAlso({ href: '/a/', content }), `[/a/|${words}|true]`);
  });

  it('shows what a reference names as code, and links it when its page is known', () => {
    const lazy = { id: 'T:System.Lazy`1', name: 'Lazy<T>' };
    assert.equal(markup.symbol(key), '<a href="/Base/key/"><code>Key</code></a>');
    assert.equal(
      markup.symbol(lazy),
      '<a href="https://learn.microsoft.com/dotnet/api/system.lazy-1"><code>Lazy&lt;T&gt;</code></a>',
    );
    assert.equal(markup.symbol({ id: 'M:Other.Run', name: 'Other.Run()' }), '<code>Other.Run()</code>');
    assert.equal(markup.inlines([{ kind: 'see', target: key }]), '<a href="/Base/key/"><code>Key</code></a>');
  });

  it('breaks a name too long for a narrow column between its words, and keeps a shorter one whole', () => {
    const broken = (words, whole) => breakableHtml(words, whole).replaceAll('<wbr>', '|');
    assert.equal(broken('Vault.Rent(int, out Span<byte>)'), 'Vault.Rent(int, out Span&lt;byte&gt;)');
    assert.equal(broken('AddKeyProvider(IConfiguration)'), 'Add|Key|Provider(|IConfiguration)');
    assert.equal(broken('IXMLHttpRequestFactory'), 'IXML|Http|Request|Factory');
    assert.equal(broken('Set the option Keys:Remote_Providers:Main1'), 'Set the option Keys:|Remote_|Providers:|Main1');
    assert.equal(broken('0123456789abcdef0123456789abcdef'), '0123456789abcdef0123|456789abcdef');
    assert.equal(broken('ArgumentOutOfRangeException', 28), 'ArgumentOutOfRangeException');
  });

  it('breaks a type of several names between them too, when it is long', () => {
    const line = [named('Dictionary', 'T:Key'), text('<'), named('ContainerName', 'T:Key'), text('>')];
    const link = (name) => `<a href="/Base/key/">${name}</a>`;
    assert.equal(markup.type(line), `${link('Dictionary')}&lt;<wbr>${link('ContainerName')}&gt;`);
  });

  it('refuses a part of a sentence it does not know', () => {
    assert.throws(() => markup.inlines([{ kind: 'math' }]), {
      message: 'The API reference draws no math in a sentence.',
    });
  });

  it('says a value in one sentence, its type first', () => {
    const type = [named('T')];
    const result = (...documentation) => markup.result({ type, documentation });
    assert.equal(result(paragraph('The value.')), '<code>T</code>: the value.');
    assert.equal(result(paragraph('Zero, or more.')), '<code>T</code>: Zero, or more.');
    assert.equal(result(paragraph({ kind: 'code', text: '0' }, ' alone.')), '<code>T</code>: <code>0</code> alone.');
    assert.equal(result({ kind: 'codeBlock', text: 'x' }), '<code>T</code>');
    assert.equal(markup.result({ type }), '<code>T</code>');
  });

  it('marks an obsolete and an experimental entry in words, and says what each means', () => {
    const says = (value) => meaning(value).map(({ content }) => plainText(content));
    assert.equal(marks({}), '');
    assert.match(marks({ obsolete: {} }), />Obsolete</);
    assert.match(marks({ experimental: { diagnosticId: 'A1' } }), />Experimental</);
    assert.deepEqual(says({}), []);
    assert.deepEqual(says({ obsolete: {} }), ['It is obsolete, and code that uses it gets a warning.']);
    assert.deepEqual(says({ obsolete: { error: true, message: 'Use B.' } }), [
      "It is obsolete, and code that uses it doesn't compile: Use B.",
    ]);
    assert.deepEqual(says({ experimental: { diagnosticId: 'A1' } }), [
      'It is experimental, and code that uses it gets the diagnostic A1 until it suppresses it.',
    ]);
    assert.match(says({ experimental: { diagnosticId: 'A1', message: 'Try it.' } })[0], /suppresses it: Try it\.$/);
  });

  it('says what the members of an extension block are called on', () => {
    const type = [named('Vault')];
    assert.equal(
      calledOn({ receiver: { type }, members: [] }),
      'Each member below is called on the type <code>Vault</code>.',
    );
    assert.equal(
      calledOn({ receiver: { name: 'v', type }, members: [{ kind: 'method' }] }),
      'Each member below is called on a <code>Vault</code>.',
    );
    assert.equal(
      calledOn({ receiver: { name: 'v', type: [named('IVault')] }, members: [{ kind: 'operator' }] }),
      'Each member below is called on an <code>IVault</code>, or on the type for a static member.',
    );
  });

  it("gives a paragraph's words alone for a page's description", () => {
    assert.equal(
      plainText([
        text('a'),
        { kind: 'break' },
        { kind: 'strong', content: [text('b')] },
        { kind: 'see', target: { id: 'T:System.Collections.Generic.List`1', name: 'List<T>' } },
        { kind: 'paramref', name: 'c' },
        { kind: 'link', href: '/d/' },
      ]),
      'a bList<T>c/d/',
    );
  });
});

describe('a source link', () => {
  const repository = { url: 'https://github.com/NCodeGroup/Fixture', branch: 'main' };

  it('names the commit, or the branch without one, and marks the lines', () => {
    const url = 'https://github.com/NCodeGroup/Fixture/blob';
    assert.equal(sourceUrl({ repository, commit: 'abc' }, 'src/A B.cs'), `${url}/abc/src/A%20B.cs`);
    assert.equal(sourceUrl({ repository }, 'a.cs', { first: 3, last: 3 }), `${url}/main/a.cs#L3`);
    assert.equal(sourceUrl({ repository }, 'a.cs', { first: 3, last: 9 }), `${url}/main/a.cs#L3-L9`);
  });
});

describe('a reference model', () => {
  it("of the fixture's packages reads, and says which links lead to a page and an anchor it has", () => {
    const reference = readReference(fixtureModel, library, sitePages);
    assert.equal(reference.path, fixtureModel);
    assert.equal(reference.holds('/reference/api/'), true);
    assert.equal(reference.holds('/reference/api/ncode-fixture/vault/#maxlength'), true);
    assert.equal(reference.holds('/reference/api/ncode-fixture/vault/#_top'), true);
    assert.equal(reference.holds('/reference/api/ncode-fixture/vault/#nope'), false);
    assert.equal(reference.holds('/reference/api/ncode-fixture/vault/#%'), false);
    assert.equal(reference.holds('/reference/api/ncode-fixture/nope/'), false);
    assert.equal(reference.holds('/start/quick-start/'), false);
  });

  it('has the version its schema gives', () => {
    const schema = JSON.parse(readFileSync(join(root, 'schema/api-reference.schema.json'), 'utf8'));
    assert.deepEqual(schema.properties.version.enum, [MODEL_VERSION]);
  });

  it('of what the fixture has none of reads too', () => {
    assert.equal(read('whole').navigation.label, 'API');
  });

  it('of another version is refused, before anything else in it is read', () => {
    const version = (value) => () => read('version', (model) => ({ ...model, version: value, packages: 'none' }));
    assert.throws(
      version(3),
      /^Error: The reference model .*version\.json has version 3, and this toolchain draws version 2: write the model with the extractor of the same checkout \(ADR-1041\)\.$/,
    );
    assert.throws(version(undefined), /has version undefined, and this toolchain draws version 2/);
    assert.throws(() => read('null', () => 'null'), /has version undefined/);
  });

  it('is refused when it is no JSON, or does not match its schema', () => {
    assert.throws(() => read('text', () => '{'), /^Error: The reference model .*text\.json could not be read: /);
    assert.throws(
      () =>
        read('shape', (model) => {
          model.packages[0].name = 1;
        }),
      /shape\.json is not a reference model \(schema\/api-reference\.schema\.json\):\n {2}.*packages/,
    );
  });

  it('is refused when a page of the site stands at an address of the reference', () => {
    const own = [
      { slug: 'reference/api', path: 'reference/api.mdx' },
      { slug: 'reference/api/more', path: 'reference/api/more.md' },
      { slug: 'reference/api-map', path: 'reference/api-map.mdx' },
    ];
    assert.throws(
      () => read('taken', undefined, own.slice(0, 1)),
      /^Error: docs\/site\/reference\/api\.mdx has an address under \/reference\/api\/, where .*: move or rename it/,
    );
    assert.throws(
      () => read('taken', undefined, own),
      /^Error: docs\/site\/reference\/api\.mdx and docs\/site\/reference\/api\/more\.md have an address/,
    );
  });

  it('is refused for a link of the documentation that leads nowhere, by the file and the line', () => {
    const linked = (href) => () =>
      read('links', (model) => {
        const [box] = model.packages[0].namespaces[0].types;
        box.members[0].documentation.seealso = [{ href }];
      });
    for (const href of ['/', '/start/quick-start/', '/start/quick-start/#x', 'https://a.test/', 'mailto:a@b.test'])
      assert.doesNotThrow(linked(href), href);
    const at =
      "The library's documentation can't be shown in its API reference:\n  src/NCode.Fixture/Vault.cs:29: the documentation of M:Made.Up.Box`1.#ctor links to ";
    for (const href of ['/start/nowhere/', '/start/quick-start', '/reference/api/made-up/box-1/#nowhere']) {
      assert.throws(linked(href), {
        message: `${at}${href}, which is no page of the site, or no heading of the page: write a page by its path from the site's root, with its trailing slash`,
      });
    }
    for (const href of ['quick-start', 'javascript:alert(1)', '//a.test/'])
      assert.throws(linked(href), {
        message: `${at}${href}: write a page of the site from its root, such as /start/quick-start/, or a full URL`,
      });
  });

  it('is refused for code in a language the code blocks do not know', () => {
    assert.throws(
      () =>
        read('language', (model) => {
          model.packages[0].namespaces[1].types[0].documentation.remarks = [
            { kind: 'codeBlock', language: 'nope', text: 'x' },
          ];
        }),
      /Vault\.cs:29: the documentation of T:Helpers has code in nope, which is not a language the code blocks highlight/,
    );
  });
});
