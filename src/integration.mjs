// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The Astro integration that hands the library's settings to the site's own code, and gives pages
// their import aliases:
//
//   virtual:ncode-docs/site          the settings components and the route middleware read
//   virtual:ncode-docs/reference     the API reference's model, which its pages and its filter's index alone read
//                                    (src/pages/reference.astro, src/pages/reference-filter.ts)
//   @ncodegroup/docs/components      the components every NCode site shares (src/components/index.ts)
//   @site/components/<file>     the library's own components, <content folder>/_components/
//   @site/assets/<file>         the library's own images, <content folder>/_assets/
import { join } from 'node:path';
import { mountPath, toolchainRoot } from './library.mjs';
import { FILTER_PATH, REFERENCE_PATH } from './reference/pages.mjs';

const VIRTUAL = 'virtual:ncode-docs/site';
const VIRTUAL_REFERENCE = 'virtual:ncode-docs/reference';

/**
 * The site's code reads the mount through the virtual module, not by importing library.mjs: the
 * middleware is bundled and runs from the build's output folder, where library.mjs would not find
 * the schema it reads when it loads. `mountFolder` is the content folder inside the run's folder.
 * `reference` is what the API reference's pages read, its model and the commit their source links name, undefined for a
 * site without one, which gets no such page.
 */
export function ncodeSite(site, { mountFolder, reference }) {
  const settings = { ...site, mount: `${mountPath}/` };
  const modules = new Map([[VIRTUAL, `export const site = ${JSON.stringify(settings)};`]]);
  if (reference) {
    const { model, commit } = reference;
    modules.set(
      VIRTUAL_REFERENCE,
      `export const model = ${JSON.stringify(model)};\nexport const commit = ${JSON.stringify(commit)};`,
    );
  }
  return {
    name: 'ncode-docs-site',
    hooks: {
      'astro:config:setup': ({ updateConfig, injectRoute }) => {
        // The run's root has no src/pages/, so the 404 page is injected from the toolchain (ADR-1006).
        injectRoute({ pattern: '/404', entrypoint: join(toolchainRoot, 'src', 'pages', '404.astro') });
        if (reference) {
          injectRoute({
            pattern: `${REFERENCE_PATH}[...page]`,
            entrypoint: join(toolchainRoot, 'src', 'pages', 'reference.astro'),
          });
          // The index the filter of the reference's rail searches, beside its pages (ADR-1056).
          injectRoute({ pattern: FILTER_PATH, entrypoint: join(toolchainRoot, 'src', 'pages', 'reference-filter.ts') });
        }
        updateConfig({
          vite: {
            resolve: {
              alias: [
                {
                  find: '@ncodegroup/docs/components',
                  replacement: join(toolchainRoot, 'src', 'components', 'index.ts'),
                },
                { find: /^@site\/components\//, replacement: `${join(mountFolder, '_components')}/` },
                { find: /^@site\/assets\//, replacement: `${join(mountFolder, '_assets')}/` },
              ],
            },
            plugins: [
              {
                name: 'ncode-docs-site',
                resolveId: (id) => (modules.has(id) ? `\0${id}` : undefined),
                load: (id) => (id.startsWith('\0') ? modules.get(id.slice(1)) : undefined),
              },
            ],
          },
        });
      },
    },
  };
}
