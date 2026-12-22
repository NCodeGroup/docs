#!/usr/bin/env node
// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Prints the global.json files that name the .NET SDKs a site's API reference needs, as step outputs of the workflows
// that build a site: .github/workflows/site.yml and the site job of .github/workflows/ci.yml (ADR-1051).
//
//   node scripts/reference-sdks.mjs >> "$GITHUB_OUTPUT"
//
// DOCS_LIBRARY and DOCS_CONTENT name the site, as for scripts/site.mjs. It prints library=<file>, whose SDK loads the
// library's projects, and extractor=<file>, whose SDK builds the extractor, when that is another one. For a site that
// turns no reference on it prints nothing, so its build installs no SDK. A configuration the build would refuse stops
// it with the build's own message.
import { resolveLibrary } from '../src/library.mjs';
import { referenceSdks } from '../src/reference/extract.mjs';

try {
  for (const [name, sdk] of Object.entries(referenceSdks(resolveLibrary())))
    if (sdk) console.log(`${name}=${sdk.file}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
