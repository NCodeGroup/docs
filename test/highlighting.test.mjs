// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Guards the C# 14 extension-block grammar patch against a Shiki update: the patched grammar scopes
// an extension block as a declaration, one version of Shiki is locked, and a built page colours it in the brand's code
// roles; a changed line takes the brand's success or danger colours.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createHighlighter } from 'shiki';
import csharp from 'shiki/langs/csharp.mjs';
import { withExtensionBlocks } from '../src/highlighting/csharp-extension-blocks.mjs';
import { build, root } from './helpers.mjs';

const code = `public static class BufferExtensions
{
    extension<T>(Span<T> span)
        where T : unmanaged
    {
        public SecureSpanLifetime<T> GetSecureLifetime() => new(span);
    }

    extension(CryptographicOperations)
    {
        public static void ZeroMemory<T>(Span<T> buffer) where T : unmanaged { }
    }
}`;

test('C# 14 extension blocks are highlighted as declarations', async () => {
  const highlighter = await createHighlighter({ themes: ['github-dark'], langs: withExtensionBlocks(csharp) });
  const tokens = highlighter
    .codeToTokensBase(code, { lang: 'cs', theme: 'github-dark', includeExplanation: true })
    .flat()
    .flatMap((token) => token.explanation)
    .map((part) => [part.content.trim(), part.scopes.at(-1).scopeName]);
  const scopesOf = (text) => tokens.filter(([content]) => content === text).map(([, scope]) => scope);

  assert.deepEqual(scopesOf('extension'), ['storage.type.extension.cs', 'storage.type.extension.cs']);
  assert.deepEqual(scopesOf('public'), [
    'storage.modifier.public.cs',
    'storage.modifier.public.cs',
    'storage.modifier.public.cs',
  ]);
  assert.deepEqual(scopesOf('CryptographicOperations'), ['entity.name.type.cs']);
  assert.deepEqual(scopesOf('span').slice(0, 1), ['entity.name.variable.parameter.cs']);
  assert.deepEqual(scopesOf('where'), ['storage.modifier.where.cs', 'storage.modifier.where.cs']);
  assert.ok(scopesOf('}').every((scope) => scope === 'punctuation.curlybrace.close.cs'));
  highlighter.dispose();
});

test('one version of shiki is locked: the grammar is patched for the highlighter that uses it', () => {
  // pnpm-lock.yaml is read as text, without a YAML package (ADR-1000): each locked shiki is a `  shiki@<version>:` key.
  const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
  const versions = [...lock.matchAll(/^ {2}'?shiki@(\d[^:'(]*)/gm)].map((match) => match[1]);
  assert.ok(versions.length > 0, 'pnpm-lock.yaml locks no shiki');
  assert.deepEqual(
    [...new Set(versions)],
    [JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies.shiki],
  );
});

test('a built page colours the members of an extension block and its changed lines', () => {
  const result = build('highlighting');
  assert.equal(result.code, 0, result.output);
  const html = readFileSync(join(result.out, 'guides/extension-members/index.html'), 'utf8');
  // "extension" and the "public" inside the block are keywords, as "static class" is outside it, and a called member is a name.
  assert.match(html, /<span style="--0:var\(--nc-color-code-keyword\)">extension<\/span>/);
  assert.match(
    html,
    /<span style="--0:var\(--nc-color-code-keyword\)">public<\/span><span[^>]*> <\/span><span style="--0:var\(--nc-color-code-keyword\)">void<\/span>/,
  );
  assert.match(html, /<span style="--0:var\(--nc-color-code-name\)">CopyTo<\/span>/);
  // The listing is drawn in the page's own theme, not on a screen.
  assert.doesNotMatch(html, /--nc-color-(on-)?screen/);
  // ec.config.mjs gives an inserted line the success colours and a deleted line the danger colours.
  assert.match(html, /class="ec-line[^"]*\bins\b/);
  const css = readdirSync(join(result.out, '_astro'))
    .filter((name) => /^ec\..+\.css$/.test(name))
    .map((name) => readFileSync(join(result.out, '_astro', name), 'utf8'))
    .join('');
  for (const [property, role] of [
    ['insBg', 'success-subtle'],
    ['insBrdCol', 'success-mark'],
    ['delBg', 'danger-subtle'],
    ['delBrdCol', 'danger-mark'],
  ])
    assert.match(css, new RegExp(`--ec-tm-${property}:var\\(--nc-color-${role}\\)`));
});
