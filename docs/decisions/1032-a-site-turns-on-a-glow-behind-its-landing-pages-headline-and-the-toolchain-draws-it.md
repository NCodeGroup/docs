# 1032. A site turns on a glow behind its landing page's headline, and the toolchain draws it

- **Status:** Accepted
- **Date:** 2026-12-12
- **Deciders:** NCode Group
- **Amends:** 1025

## Context

[ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md) has the toolchain draw the landing
page's hero, the same on every NCode site, and a site write only its words: the hero has no picture, and the build
stops on a `hero.image`. A site that wants its first screen to carry the brand has nothing to turn on, and nothing it
puts in the page can stand behind the headline, since a page's own components start under the hero's hairline
([#144](https://github.com/NCodeGroup/docs/issues/144)).

The glow asked for is the one behind the headline of spectreconsole.net. Read in a browser on 2026-12-12, that one is
a single element 768 by 480 px, centred on a headline 566 px wide: a radial gradient from 18% of the site's accent at
its centre to nothing at 62% of the way to the box's corner, under a 30 px blur. It is large and dim: about a fifth
wider than the headline, three fifths as deep as it is wide, deep enough to take in the tagline and the keys under the
headline, and it ends on open sheet on every side.

Two drafts showed what a smaller reading of it does. A gradient across the hero's box showed the box: it was cut in a
line at the column's start and above the headline, where it had not reached nothing. A small, strong ellipse between
the headline and the tagline lit the middle of the headline and left its first and last words on the plain sheet, a
spot where a glow was meant.

Here the head is not centred on open sheet. The headline starts at the column's start and fills the column as the
head's first grid item, whatever its words' width. The room around the head is the content panel's padding. Measured
in the fixture at 1440, 1280, 1024, 800, 768 and 390 px: above the head it is 48 px from 50rem and 24 px below that,
the panel's `padding-top` of `--nc-space-8` and `--nc-space-6`, under the site bar and, below 72rem, the bar of the
page's index; beside the column it is `--sl-content-pad-x`, which the brand sets to 2.5rem from 50rem, where the
navigation stands at least that far from the column's start, and to `--nc-bleed`, 1.25rem, below that, where it is the
window's edge on both sides. The site bar and the navigation are opaque, so a glow that reaches under one is cut there,
and one that reaches past the window's end is scrolled to.

The head's words are the headline, in `--nc-color-text`, and the tagline, in `--nc-color-text-secondary`, which is
8.78 to 1 on the light sheet and 9.62 to 1 on the dark one.

## Decision

**A site turns the glow on with `heroGlow` in `site.config.json`; the toolchain draws it as one large, dim disc of the
brand's blue centred on the headline, inside the room around the head, and a site that sets nothing has the plain
hero.**

1. `heroGlow` is a boolean in `schema/site.config.schema.json`, `false` when the key is missing: `resolveLibrary` fills
   the default in, and `CONTRACT.md` sections 2 and 3 describe the key.
2. The `Hero` override marks the landing page's head with a `data-glow` attribute when the site sets the key. It adds
   no element, and any other page with a hero, such as the 404 page, keeps Starlight's own.
3. Section 6 of `src/styles/theme.css` draws the disc as the headline's `::before`, behind the head's content: a flat
   tint of `--nc-color-primary` under a radial mask. With the attribute, the headline is as wide as its words, where it
   otherwise fills the column, so the disc's centre is the headline's: an ellipse centred on the headline's foot, as
   wide as the headline and `--sl-content-pad-x` on each side of it, and 14rem deep, which is past the tagline, the
   keys and the install command of a head of a few lines.
4. A headline whose disc would be under 28rem wide gets one 14rem each way from its centre, or half the window where
   that is less: it keeps the start a long headline's disc has and reaches further at its end, so it is round and
   never tall, and on a phone it ends at the window's edge.
5. The disc shows no edge. Its box starts the panel's padding above the head, and a second mask brings it in from
   nothing there, over that padding and `--nc-space-6`. The ellipse ends at the box's sides and its foot, and the mask
   follows (1 − t³)² from the centre out: three quarters of its strength halfway out, and no slope left at the end. So
   it is nothing at the bar above the head and at the navigation, it ends at the window's edges on a phone, and the
   page scrolls no further sideways. It moves no part of the head: the headline's words, the tagline, the keys and the
   install command stand where they stand without it.
6. The tint is 16% of `--nc-color-primary` in the light theme and 20% in the dark one. Over the disc's centre the
   headline is 13.39 to 1 and the tagline 6.54 to 1 in the light theme, and 11.18 to 1 and 6.84 to 1 in the dark one.
7. The glow is left out on paper, in forced colours and for a reader who asks for more contrast.
8. The amendment: the hero of ADR-1025's decision 2 keeps its parts, and gains this one decoration, which the toolchain
   draws and a site only turns on.
9. `test/config.test.mjs` tests the key and its default. `test/landing.test.mjs` builds a copy of the fixture with the
   key set and, in a browser, checks in both themes at 1440, 1024 and 390 px that the disc's box is centred on the
   headline, reaches past its words on every side and past the tagline's foot, and stays under the panel's top, beside
   the navigation and inside the window; that every part of the head stands where it stands without the glow; a short
   headline's disc; the contrast of the headline and the tagline over the tint at full strength; the three cases of
   item 7; and the layout check. The fixture sets no `heroGlow`, so every other test reads the plain hero.

## Options considered

- **A glow on every site.** Rejected: every site's first screen would change with a toolchain release it took for
  another reason, and a site may want the plain sheet.
- **A key in the landing page's frontmatter.** Rejected: a site has one landing page, so the key would say what a key of
  the site says, on every page's schema, and `site.config.json` is checked by key before anything is built.
- **A two-stop radial gradient across the hero's box.** Rejected: it is the first draft, which showed the box's edges.
- **A small ellipse between the headline and the tagline, at 24% and 34% of the colour.** Rejected: it is the second
  draft, a spot behind the middle of the headline.
- **A disc centred on the column.** Rejected: the headline starts at the column's start, so a headline shorter than the
  column stands off the disc's centre, with its first word at the disc's edge.
- **A band of light across the head, eased out at its sides.** Rejected: with 2.5rem to ease out in at the column's
  start, it reads as a blurred box.
- **A glow the letters cast, as a text shadow.** Rejected: a halo around each letter is a lit sign, not a lit sheet.
- **A blurred element, as the model draws it.** Rejected: a blur has no exact end, so keeping it clear of the site bar
  and the navigation means guessing its reach, and it costs a filter; the mask ends at the box.
- **A straight ramp from the centre to nothing, as the model draws it.** Rejected: it is at half strength halfway out,
  and the model has open sheet to spend on it. With only the room beside the column to end in, the disc holds its
  strength across the headline instead.
- **One disc on the headline, under the two masks, turned on by a key of the site** (chosen).

## Consequences

- A site that sets nothing has the plain hero. A site turns the glow on in a change of its own, once its pin is at the
  release that ships the key.
- With the key, the headline's box is as wide as its words. Its words wrap as they do in the full column, since a
  headline that does not fit one line still takes the whole column.
- A headline of two lines is centred in the column for the disc, whatever the width of its lines.
- The glow's room follows the panel's padding in section 5 of `src/styles/theme.css` and the brand's
  `--sl-content-pad-x`: a change to either moves the room, and the browser test fails when the disc reaches over the
  panel's top, under the navigation or past the window's edge.
- A brand release that moves `--nc-color-primary`, `--nc-color-text-secondary` or the sheet moves the contrast, and the
  browser test fails under 4.5 to 1.
- The tint needs `light-dark()` and `color-mix()`, as the brand's tokens do. A browser without them drops the tint's
  declaration and draws the plain hero; the browsers that have them have `mask-image` and `mask-composite` without a
  prefix.

## References

- `src/components/overrides/Hero.astro`; `src/styles/theme.css`, sections 6 and 9; `schema/site.config.schema.json`;
  `src/library.mjs`; `CONTRACT.md` sections 2 and 3; `test/config.test.mjs`; `test/landing.test.mjs`
- `vendor/brand/css/starlight.css`: `--sl-content-pad-x`.
- [ADR-1025](1025-the-landing-page-is-the-toolchains-and-a-site-supplies-its-words.md): the hero this record amends.
- [#144](https://github.com/NCodeGroup/docs/issues/144)
