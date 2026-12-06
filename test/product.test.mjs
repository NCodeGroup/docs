// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The product master page: the rule that each section holds a page.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkSections } from '../src/product.mjs';

const configName = 'docs/site/site.config.json';

describe("a product's sections", () => {
  it('passes when every section holds a page, by slug, nested group or folder', () => {
    const sidebar = [
      { label: 'Start', items: ['index'] },
      { label: 'Server', items: [{ label: 'Operate', items: [{ slug: 'server/upgrade' }] }] },
      { label: 'Clients', items: [{ autogenerate: { directory: 'clients/' } }] },
    ];
    const pages = [{ slug: 'index' }, { slug: 'server/upgrade' }, { slug: 'clients/web' }];
    assert.doesNotThrow(() => checkSections({ configName, config: { sidebar } }, pages));
  });

  it('names each section that holds no page, with its place in sidebar', () => {
    const sidebar = [
      { label: 'Links', items: [{ label: 'Issues', link: 'https://example.test/' }] },
      { label: 'Start', items: ['index'] },
      { label: 'Empty', items: [{ autogenerate: { directory: 'empty' } }] },
    ];
    const pages = [{ slug: 'index' }, { slug: 'emptyish/x' }];
    assert.throws(
      () => checkSections({ configName, config: { sidebar } }, pages),
      (error) => {
        assert.match(error.message, /docs\/site\/site\.config\.json: on a product site/);
        assert.match(error.message, /the section "Links" \(sidebar\[0\]\) has none/);
        assert.match(error.message, /the section "Empty" \(sidebar\[2\]\) has none/);
        assert.doesNotMatch(error.message, /sidebar\[1\]/);
        return true;
      },
    );
  });
});
