// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The landing page's rules (CONTRACT.md section 3, "The landing page"; ADR-1025): the toolchain draws its hero from the
// page's words, and the page keeps its index and the landing page's sections in their order. src/route-data.ts checks
// the landing page as it renders. Hero.astro, src/route-data.ts and astro.config.mjs find the landing page through
// isLandingEntry and LANDING_SLUG.

/** The landing page's sections in their order, as CONTRACT.md section 3's table lists them. */
export const SECTIONS = Object.freeze([
  'Start here',
  'At a glance',
  'What it does, and what it does not',
  'Find your situation',
  'In the package',
]);

/**
 * The landing page, the content folder's root index.mdx or index.md, as the toolchain's listPages names it before
 * Starlight runs: pageSlug in src/library.mjs keeps a folder's index as guides/index, so only the root index has this
 * slug. It is the same page isLandingEntry recognises as it renders.
 */
export const LANDING_SLUG = 'index';

/**
 * Whether a route entry is the landing page. It is the same page as LANDING_SLUG at render time: Starlight 0.43.2's
 * normalizeIndexSlug in node_modules/@astrojs/starlight/dist/utils/routing/index.js maps the root index's id `index`
 * to '', a folder's index keeps its folder's id, such as guides, and the 404 page's id is 404; the site is not
 * multilingual, so no locale's root index has another id.
 * @param {{ id: string }} entry Starlight's route entry.
 * @returns {boolean}
 */
export function isLandingEntry(entry) {
  return entry.id === '';
}

/**
 * Checks a landing page against the rules of its frontmatter and its sections.
 * @param {{ data: object, headings: { depth: number, text: string }[], page: string }} landing `data` is the
 *   frontmatter Starlight parsed, `headings` the page's headings and `page` the file as its author knows it.
 * @returns {void}
 * @throws {Error} One message that lists every rule the page breaks.
 */
export function checkLanding({ data, headings, page }) {
  const hero = data.hero ?? {};
  const problems = [];
  if (hero.image !== undefined)
    problems.push('it has a hero.image: the landing page draws no picture, so remove hero.image');
  if (data.tableOfContents === false)
    problems.push('it sets tableOfContents: false: the landing page keeps its index, so remove tableOfContents');
  if (data.template === 'splash')
    problems.push('it sets template: splash: the landing page keeps its navigation and its index, so remove template');
  if (!hero.title) problems.push('it has no hero.title: write the headline there');
  // A folded >- value holds a line break only where a blank line separates two paragraphs.
  if (typeof hero.tagline === 'string' && hero.tagline.trim().includes('\n'))
    problems.push(
      'its hero.tagline holds more than one paragraph: write one, folded from several lines with >- where it needs them',
    );
  const keys = (hero.actions ?? []).length;
  if (keys > 2)
    problems.push(
      `it has ${keys} hero.actions: give it at most two, a primary key to the quick start and a secondary one`,
    );

  const sectionProblems = [];
  let last = -1;
  let previous;
  for (const { depth, text } of headings) {
    if (depth !== 2) continue;
    const index = SECTIONS.indexOf(text);
    if (index === -1) sectionProblems.push(`its section "## ${text}" is not one of the landing page's sections`);
    else if (index === last) sectionProblems.push(`its section "## ${text}" comes twice`);
    else if (index < last) sectionProblems.push(`its section "## ${text}" comes after "## ${previous}"`);
    else {
      last = index;
      previous = text;
    }
  }
  if (!headings.some(({ depth, text }) => depth === 2 && text === 'Start here'))
    sectionProblems.push('it has no "## Start here" section');
  problems.push(...sectionProblems);

  if (problems.length === 0) return;
  const sections =
    sectionProblems.length > 0
      ? `\nIts sections are second-level headings from this list, in this order, each at most once, with "## Start here" among them: ${SECTIONS.map((s) => `"## ${s}"`).join(', ')}.`
      : '';
  throw new Error(
    `${page} is the landing page, which the toolchain draws from its words (CONTRACT.md section 3, "The landing page"):\n  ${problems.join('\n  ')}${sections}`,
  );
}
