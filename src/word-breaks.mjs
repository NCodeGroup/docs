// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Where a long identifier may break, for the two places that put a <wbr> between its words: code in a Markdown table's
// cell (src/tables/stacked-tables.mjs, ADR-1021) and a name of the API reference (src/reference/markup.mjs, ADR-1052).
// Each says where its words start; both cut a run of characters with no break in it at the same length.

/**
 * A run with no break longer than this, such as a hash, is cut every LONGEST characters, so it can't hold its column
 * wider than that.
 */
export const LONGEST = 20;

/**
 * The words of a text, between which a line may break; joined, they are the text.
 * @param {string} text
 * @param {RegExp} wordStart Matches, with no characters of its own, each place where a word starts.
 * @returns {string[]}
 */
export function breakWords(text, wordStart) {
  const words = [];
  for (const part of text.split(wordStart)) {
    let start = 0;
    let run = 0;
    for (let index = 0; index < part.length; index++) {
      if (/\s/.test(part[index])) {
        run = 0;
        continue;
      }
      run++;
      if (run > LONGEST) {
        words.push(part.slice(start, index));
        start = index;
        run = 1;
      }
    }
    words.push(part.slice(start));
  }
  return words.filter(Boolean);
}
