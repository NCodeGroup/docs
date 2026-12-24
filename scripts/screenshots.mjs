#!/usr/bin/env node
// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Takes the screenshots a theme change is judged by: the fixture's landing page, one documentation page and three pages
// of its API reference, and the states of the reference's rail: the filter holding a match and a filter that matches
// nothing, the phone's menu open on a page of the reference, and a guide page whose navigation ends with the API
// reference. Each is shot in the light and the dark theme, at 1440 by 900 and at 390 by 844, but the open menu, which
// only a phone's window has, at 390 by 844 alone.
//
//   pnpm run build && node scripts/screenshots.mjs [output folder]     (default .shots/)
//
// It serves dist/ under the fixture's base path on a free port and uses the browser the browser test
// uses: "pnpm run browser" installs it. Like the tests, it draws an image from another origin, such as a badge, as a
// blank 80 by 20 px image. The rail's shots are compared with NCodeGroup/brand's specimens/reference-navigation.html
// at the release vendor/brand/brand.lock.json names: vendor/brand/ doesn't hold the specimen, so open it from a clone
// of NCodeGroup/brand at that release's tag.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { root, serve, visit } from '../test/helpers.mjs';

const BASE = '/Fixture/';
const VAULT = 'reference/api/ncode-fixture/vault/';
// Starlight's menu button has the text "Menu" and no aria-label or aria-expanded, so it is found by its text. It shows
// only in a phone's window: in a wider one the rail is always there, and the button is hidden.
const openMenu = async (page) => {
  const button = page.locator('button', { hasText: 'Menu' });
  if (await button.isVisible()) await button.click();
};
const filter = async (page, text) => {
  await openMenu(page);
  await page.locator('.reffilter__field').fill(text);
  await page.waitForFunction(() => document.querySelector('.reffilter__note').textContent !== '');
};
const PAGES = [
  { name: 'landing', path: '' },
  { name: 'docs', path: 'start/quick-start/' },
  { name: 'namespace', path: 'reference/api/ncode-fixture/' },
  { name: 'type', path: VAULT },
  { name: 'extensions', path: 'reference/api/ncode-fixture/vaultmembers/' },
  { name: 'filter-match', path: VAULT, act: (page) => filter(page, 'maxlength') },
  { name: 'filter-none', path: VAULT, act: (page) => filter(page, 'zeroize') },
  { name: 'menu', path: VAULT, sizes: ['390'], act: openMenu },
  {
    name: 'guide',
    path: 'start/quick-start/',
    act: async (page) => {
      await openMenu(page);
      await page.locator('#starlight__sidebar a', { hasText: 'API reference' }).scrollIntoViewIfNeeded();
    },
  },
];
const SIZES = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
];

const output = resolve(process.argv[2] ?? join(root, '.shots'));
mkdirSync(output, { recursive: true });
const site = await serve(join(root, 'dist'), BASE);
const browser = await chromium.launch();
try {
  for (const theme of ['light', 'dark']) {
    for (const size of SIZES) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        colorScheme: theme,
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      for (const { name, path, sizes, act } of PAGES) {
        if (sizes && !sizes.includes(size.name)) continue;
        await visit(page, `${site.origin}${BASE}${path}`);
        await page.evaluate(() => document.fonts.ready);
        if (act) await act(page);
        const file = join(output, `${name}-${theme}-${size.name}`);
        await page.screenshot({ path: `${file}.png` });
        await page.screenshot({ path: `${file}-full.png`, fullPage: true });
        console.log(`${file}.png`);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  await site.close();
}
