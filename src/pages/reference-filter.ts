// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The index the API reference's filter searches (ADR-1056): each type and each of its members, with its anchor, from
// the reference model. src/integration.mjs puts it beside the reference's pages, at FILTER_PATH, for a site with one.
import { model } from 'virtual:ncode-docs/reference';
import { referencePages } from '../reference/pages.mjs';
import { filterIndex } from '../reference/tree.mjs';

export const GET = () =>
  new Response(JSON.stringify(filterIndex(referencePages(model).pages)), {
    headers: { 'Content-Type': 'application/json' },
  });
