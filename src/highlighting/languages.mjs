// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The languages a code block can name: every one Shiki highlights, by id or alias, and plain text.
import { bundledLanguagesInfo } from 'shiki';

export const KNOWN_LANGUAGES = new Set([
  ...bundledLanguagesInfo.flatMap((language) => [language.id, ...(language.aliases ?? [])]),
  'txt',
  'text',
  'plaintext',
  'plain',
]);
