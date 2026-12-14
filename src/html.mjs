// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The one HTML escape of text the toolchain writes as HTML itself: `inline` (src/components/text.ts) escapes a
// component's text with it, and src/links/decision-titles.mjs a decision record's title, so a link's words and the
// title it shows are escaped alike (ADR-1036).

/**
 * Text as HTML: `&`, `<`, `>` and `"` as entities, so the result is safe as an element's text and inside an attribute
 * value in double quotes, the only quotes the toolchain writes; `'` is left as it is.
 * @param {string} text
 * @returns {string}
 */
export function escapeHtml(text) {
  // `&` first, so the `&` of an entity written here is not escaped again.
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
