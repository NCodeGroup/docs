// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A made-up reference model, for the tests of the API reference: it holds what the fixture's own packages don't, such
// as a nested type, a delegate, a type in no namespace, a namespace two packages share, an obsolete and an experimental
// entry, two entries that want one anchor and every block a documentation comment can hold. Its source files are the
// fixture's, so a page made from it reads as the fixture's own.

export const keyword = (text) => ({ kind: 'keyword', text });
export const named = (text, id) => ({ kind: 'name', text, ...(id && { id }) });
export const text = (words) => ({ kind: 'text', text: words });
export const paragraph = (...content) => ({
  kind: 'paragraph',
  content: content.map((part) => (typeof part === 'string' ? text(part) : part)),
});

const source = { file: 'src/NCode.Fixture/Vault.cs', firstLine: 29, lastLine: 94 };
const BOX = 'T:Made.Up.Box`1';
const box = [named('Box', BOX), text('<'), named('T'), text('>')];

/** An entry of the model: a type or a member, with a declaration that is its name alone unless `more` gives one. */
export const entry = (kind, id, name, more = {}) => ({
  id,
  name,
  kind,
  declaration: [[keyword('public'), text(' '), named(name)]],
  documentation: {},
  source,
  ...more,
});

/** The model. Each call makes a new one, so a test can change what it gets. */
export function madeUpModel() {
  return {
    version: 2,
    packages: [
      {
        name: 'Made.Up',
        project: 'src/Made.Up/Made.Up.csproj',
        namespaces: [
          {
            name: 'Made.Up',
            types: [
              entry('class', BOX, 'Box', {
                typeParameters: [{ name: 'T', documentation: [paragraph('What the box holds.')] }],
                baseType: [keyword('object')],
                experimental: { diagnosticId: 'MADE001' },
                documentation: {
                  summary: [paragraph('Holds one value & its label.'), paragraph('A second paragraph.')],
                  remarks: [
                    paragraph(
                      { kind: 'strong', content: [text('Never')] },
                      ' share a box: ',
                      { kind: 'emphasis', content: [text('each')] },
                      ' thread has its own.',
                      { kind: 'break' },
                      { kind: 'link', href: '/start/quick-start/' },
                      ', ',
                      { kind: 'link', href: 'https://example.test/a?b=1&c=2', content: [text('elsewhere')] },
                      ', ',
                      { kind: 'paramref', name: 'value' },
                      ' and ',
                      {
                        kind: 'see',
                        target: { id: 'T:Made.Up.Box`1.Lid', name: 'Box<T>.Lid' },
                        content: [text('its lid')],
                      },
                      '.',
                    ),
                    {
                      kind: 'list',
                      style: 'number',
                      items: [
                        {
                          term: [paragraph('Open')],
                          description: [paragraph('Take the lid off.'), { kind: 'codeBlock', text: 'box.Open();' }],
                        },
                        { term: [paragraph('Close')] },
                      ],
                    },
                    {
                      kind: 'list',
                      style: 'table',
                      header: { term: [paragraph('Size')], description: [paragraph('Fits')] },
                      items: [{ term: [paragraph('Small')], description: [paragraph('A key.')] }],
                    },
                    { kind: 'codeBlock', language: 'json', text: '{ "size": "small" }' },
                  ],
                  examples: [
                    [{ kind: 'codeBlock', text: 'var box = new Box<int>();' }],
                    [{ kind: 'codeBlock', text: 'var box = new Box<string>();' }],
                  ],
                  seealso: [
                    { href: '/reference/api/made-up/box-1/#close' },
                    { href: 'https://example.test/boxes' },
                    { target: { id: 'T:System.Lazy`1', name: 'Lazy<T>' } },
                  ],
                },
                members: [
                  entry('constructor', 'M:Made.Up.Box`1.#ctor', 'Box'),
                  entry('field', 'F:Made.Up.Box`1.Declaration', 'Declaration'),
                  entry('indexer', 'P:Made.Up.Box`1.Item(System.Int32)', 'this', {
                    parameters: [{ name: 'index', type: [keyword('int')] }],
                    value: {
                      type: [named('T')],
                      documentation: [paragraph('The value there.'), paragraph('It may be null.')],
                    },
                  }),
                  entry('method', 'M:Made.Up.Box`1.Open(System.Int32,System.String)', 'Open', {
                    parameters: [
                      { name: 'count', type: [keyword('int')], documentation: [paragraph('How often.')] },
                      { name: 'words', modifier: 'params', type: [keyword('string'), text('[]')] },
                    ],
                  }),
                  entry('method', 'M:Made.Up.Box`1.Close', 'Close', {
                    obsolete: { error: true },
                    returns: { type: [keyword('bool')] },
                  }),
                  entry('method', 'M:Made.Up.Box`1.Open', 'Open', {
                    typeParameters: [{ name: 'TKey', documentation: [paragraph('The key.')] }],
                    returns: {
                      type: [
                        named('IDictionary', 'T:System.Collections.Generic.IDictionary`2'),
                        text('<'),
                        keyword('int'),
                        text(', '),
                        ...box,
                        text('>'),
                      ],
                      documentation: [paragraph('A map of the boxes.')],
                    },
                    documentation: {
                      summary: [paragraph('Opens the box.')],
                      remarks: [paragraph('It stays open.')],
                      examples: [[{ kind: 'codeBlock', text: 'box.Open<int>();' }]],
                      seealso: [{ target: { id: 'M:Made.Up.Box`1.Close', name: 'Box<T>.Close()' } }],
                    },
                  }),
                  entry('event', 'E:Made.Up.Box`1.Opened', 'Opened'),
                ],
              }),
              entry('class', `${BOX}.Lid`, 'Lid', { containingType: BOX }),
              entry('delegate', 'T:Made.Up.Opener', 'Opener', {
                parameters: [{ name: 'box', modifier: 'ref readonly', type: [keyword('int')] }],
                returns: { type: [keyword('bool')], documentation: [paragraph('Whether it opened.')] },
              }),
              entry('struct', 'T:Made.Up.Size', 'Size', {
                obsolete: { message: 'Use Measure.' },
                members: [
                  entry('operator', 'M:Made.Up.Size.op_Addition(Made.Up.Size,Made.Up.Size)', 'operator +', {
                    static: true,
                    parameters: [
                      { name: 'left', type: [named('Size', 'T:Made.Up.Size')] },
                      { name: 'right', type: [named('Size', 'T:Made.Up.Size')] },
                    ],
                  }),
                ],
              }),
              entry('record', 'T:Made.Up.Label', 'Label'),
              entry('record struct', 'T:Made.Up.Measure', 'Measure'),
            ],
          },
          {
            name: '',
            types: [
              entry('class', 'T:Helpers', 'Helpers', {
                static: true,
                members: [
                  entry('method', 'M:Helpers.Empty', 'Empty', {
                    static: true,
                    parameters: [{ name: 'box', modifier: 'this', type: box }],
                    documentation: { summary: [paragraph('Empties a box.')] },
                  }),
                ],
              }),
            ],
          },
        ],
      },
      {
        name: 'Made.Up.More',
        project: 'src/Made.Up.More/Made.Up.More.csproj',
        namespaces: [
          {
            name: 'Made.Up',
            types: [
              entry('class', 'T:Made.Up.BoxMembers', 'BoxMembers', {
                static: true,
                extensions: [
                  {
                    id: 'T:Made.Up.BoxMembers.<G>$1',
                    declaration: [[keyword('extension'), text('('), ...box, text(' box)')]],
                    typeParameters: [{ name: 'T' }],
                    receiver: { name: 'box', modifier: 'in', type: box },
                    documentation: { summary: [paragraph('What every box can do.')] },
                    source,
                    members: [
                      entry('property', 'P:Made.Up.BoxMembers.<G>$1.IsOpen', 'IsOpen', {
                        value: { type: [keyword('bool')], documentation: [paragraph('Whether the box is open.')] },
                      }),
                      entry('method', 'M:Made.Up.BoxMembers.<G>$1.Create', 'Create', { static: true }),
                    ],
                  },
                ],
              }),
            ],
          },
        ],
      },
    ],
    links: [{ id: 'T:System.Lazy`1', href: 'https://learn.microsoft.com/dotnet/api/system.lazy-1' }],
  };
}
