// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The HTML escape that a component's text and a decision record's title share.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { escapeHtml } from '../src/html.mjs';

describe('escapeHtml', () => {
  it('writes &, <, > and " as entities, and an entity in the text as text', () => {
    assert.equal(escapeHtml('<a href="x">Tom & Jerry</a>'), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&lt;/a&gt;');
    assert.equal(escapeHtml('&lt;'), '&amp;lt;');
  });

  it("leaves ' and the rest of the text as it is", () => {
    assert.equal(escapeHtml("It's `code`, [a](/b/)"), "It's `code`, [a](/b/)");
  });
});
