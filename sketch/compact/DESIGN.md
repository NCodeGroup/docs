# The compact frame: design

Status: approved as a direction on 2026-12-08, after the calm style went live (toolchain v0.25.1, NCode Brand 0.18.0).
This file never merges. It records the decisions, every measure and what was verified, so that the stories that build
it need no further design. The stories state their own scope; where a story and this file differ, the story wins.

## 1. What the calm style still got wrong

The maintainer's words, with the live site, Ghostty's documentation and Claude Code on the web side by side:

- The landing page repeats the product's name: the site bar says "NCode LiveCollections" and the head says
  `NCode.LiveCollections` again.
- Its headline, 52 px, is far too big.
- A wide window is mostly margin: the frame is capped at 90 rem and centred.
- The style still feels large, bulky and cramped at once: big parts in a tight frame.
- The favourite interface is Claude Code on the web: small type, light weights, panes at the window's edges.

A first sketch centred the text and its index together in the room after the navigation, as Ghostty does. The
maintainer saw the right side grow: at 1878 px the index and the empty band after it read as one column about 520 px
wide. The second sketch made the index a rail at the window's end, and that was approved.

## 2. Decisions

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | The frame is the window: the site bar spans it, the navigation is a rail at its start, the index a rail at its end. Nothing caps it. | A wide window is used, and each rail has one fixed place. | A cap of 90 rem (the margin the maintainer saw). A cap at some wider width (the rails would leave the edges again in a wider window). |
| 2 | The two rails are equally wide, `--sl-sidebar-width`, 16 rem, and the text column stands midway between them. | One measure, and the text is in the middle of the room at every width. | Text and index centred together (the right side reads as one wide column). The index beside the text (the same). The text beside the navigation (all the leftover room ends up between text and index). |
| 3 | The rail's column stays on a page with no index. | The text column stands in one place on every page of a site. | A grid only where there is an index (the text jumps by half a rail between pages). |
| 4 | One surface: the site bar, the navigation, the text and the index stand on the brand's `sheet` colour, apart by hairlines and space. No part is framed. | The framed sheet was the second surface and the reason for its margins. In the light theme the surface is white, not the grey of `page`. | The `page` colour for everything (grey in the light theme). |
| 5 | The text is not widened to the window: running text keeps the 42 rem measure, about 91 characters at 16 px. | A longer line is harder to read; Ghostty caps its own text column at 752 px. | A fluid column. |
| 6 | The content column is 50 rem. | It holds a listing line of 96 characters at 13 px, one more than the 53 rem column held at 14 px. At 48 rem, six listings of the live sites that fit today would scroll sideways (counted on the six sites, section 6). | 48 rem, the first sketch's width. |
| 7 | The long-form scale: text 16 on 26, title 30, section 22, group 18, lead 16, navigation 14, index and group names 13, listing 13 on 21. Headings are weight 600 with tracking -0.012 em. | Each part is a step smaller and a weight lighter, which is what "bulky" asked for; the spaces between parts stay. | Keeping 17 px text with smaller headings (the page stays tall and the frame cramped). |
| 8 | One scale at every width: a phone takes the same steps. | The desk's steps are now at or under the phone's old ones (16, 32, 24), so a second set would make a phone's headings larger than a desk's. | Phone steps of their own. |
| 9 | The steps that now equal a step of the plain scale leave the scale: `nav` (now `md`), `reading` (now `base`) and `subheading-long` (now `lg`). `heading-long`, 22 px, and `title-long`, 30 px, stay, off the plain scale. | No two steps hold one value. The roles keep their names, so nothing outside the brand changes its reading. | Keeping five named steps with duplicate values. |
| 10 | The landing page's head is a page's head: the headline is the page's title, in the title's role; the line under it is a lead. No package name stands above it. | The site bar names the product. A 52 px headline is the loudest part of a calm page. | A smaller headline role of its own. |
| 11 | No page of a documentation site takes the `headline` role: the page-not-found page's headline is a title too. | One title size on every page. The role stays in the brand for a product page. | |
| 12 | A link button is `--nc-control-md`, 36 px, high, and `--nc-control-lg`, 44 px, on a phone. | 44 px keys were the bulkiest controls on the page; the brand's rule for a phone stays. | |
| 13 | The site bar is 3.5 rem high; the mark is 1.5 rem high; the product's name takes the `minor` role, 16 px at weight 600. | In proportion with the smaller type. | |
| 14 | A group's name sits 8 px above its list and groups stand 24 px apart. An entry keeps its 6 px of padding, so a row is 32 px. | The live theme pads the summary and both parts inside it, 24 px in all, which reads as a gap. | 28 px rows (cramped). |
| 15 | A group inside a group is an entry that opens: the `nav` role, as high as an entry, with its caret. | Starlight sets it large and bold, larger than the group that holds it. | |
| 16 | The hairline under a page's head is as wide as the text column. | The panel is now as wide as the room; a line from rail to rail would frame the head. | |
| 17 | The brand's width stays and the search field gives way first in a narrow window. | At 820 px the live grid clips the product's name. | |

## 3. Measures

Measured in Chromium on the reference build (section 7), NCode.LiveCollections' guide "Combine data sources".

### The frame by window width

| Window | Navigation | Room before the text | Text column | Room after the text | Index rail |
|---|---|---|---|---|---|
| 1878 px | 0 to 256 | 283 | 539 to 1339 (800) | 283 | 1622 to 1878 |
| 1440 px | 0 to 256 | 64 | 320 to 1120 (800) | 64 | 1184 to 1440 |
| 1200 px | 0 to 256 | 40 | 296 to 904 (608) | 40 | 944 to 1200 |
| 820 px | 0 to 256 | 40 | 296 to 780 (484) | 40 | none: the index is the bar above the text |
| 390 px | behind the menu | 20 | 20 to 370 (350) | 20 | none |

"Room" counts the column's own padding, 40 px from 50 rem up and 20 px below. From 72 rem (1152 px) the page is
navigation, text and index; from 50 rem (800 px) navigation and text; below that the text alone. These are Starlight's
own breakpoints. The text column is its full 800 px from 1392 px (87 rem) up.

### Type

| Part | Role | Live | Compact |
|---|---|---|---|
| Running text | `reading` | 17 / 29.75, 400 | 16 / 26, 400 |
| Lead | `lead` | 18 / 29 | 16 / 26, in `text-secondary` |
| Title | `title-long` | 36 / 43, 700, -0.02 em | 30 / 38, 600, -0.012 em |
| Section | `heading-long` | 28 / 35, 700, -0.02 em | 22 / 28, 600, -0.012 em |
| Group | `subheading-long` | 22 / 30, 700, -0.02 em | 18 / 24, 600, -0.012 em |
| Smallest heading | `minor` | 16 / 20.8, 600 | unchanged |
| Navigation entry | `nav`, `nav-current` | 15 / 20, 400 and 500 | 14 / 20, 400 and 500 |
| Navigation group | `nav-group` | 16 / 22, 600 | 13 / 18, 600 |
| Index entry | `index` | 14 / 20 | 13 / 18 |
| Index name | `label` | 11, capitals | unchanged |
| Listing | `code` | 14 / 24 | 13 / 21 |
| Landing headline | `headline` | 52 / 56, 700 | the title's role: 30 / 38, 600 |

### Parts

| Part | Live | Compact |
|---|---|---|
| Site bar | 64 px high, capped with the frame | 56 px high, from edge to edge, 24 px at its sides |
| Mark | 28 px high | 24 px high |
| Product name | 18 px, 600 | 16 px, 600 (`minor`) |
| Search field | 272 px wide | 256 px wide, narrower before the brand is clipped |
| Navigation | 272 px wide, at the frame's gutter, no edge | 256 px wide, at the window's start, a hairline at its end, padded 24 px at its sides |
| Group name to its list | 24 px | 8 px |
| Between groups | 32 px | 24 px |
| Sheet | a hairline, a 14 px radius, 24 px of margin | none |
| Content column | 53 rem (848 px) | 50 rem (800 px) |
| Head | 40 px above the title | 48 px above the title, 24 px on a narrow window |
| Space before a section, a group | 64, 48 px | 48, 32 px |
| Index | 208 px wide, inside the sheet | a rail of 256 px: 48 px above, 16 px before and 24 px after its entries |
| Link button | 44 px high, 24 px at its sides | 36 px high, 16 px at its sides; 44 px high on a phone |
| Card | 24 px of padding | 16 px |
| Link card | 16 by 24 px of padding | 12 by 16 px |
| Install command | 32 rem wide at most | 28 rem |
| Landing head | package name, headline, line, keys, command | headline as the title, line as the lead, keys, command |

## 4. The brand

Two changes, in this order. The first is all the toolchain waits for.

### 4.1 The scale and Starlight's measures

`reference/brand/scale.patch` is the change to `src/tokens.source.json` and `src/css/starlight.css`, made on
NCode Brand 0.25.0 (`1524f48`). `pnpm run build` then writes 15 generated files, and the contrast gate passes.

`src/tokens.source.json`:

| Token | Was | Is |
|---|---|---|
| `base.font.size.nav` | 0.9375 rem | removed |
| `base.font.size.reading` | 1.0625 rem | removed |
| `base.font.size.subheading-long` | 1.375 rem | removed |
| `base.font.size.heading-long` | 1.75 rem | 1.375 rem, placed after `xl` |
| `base.font.size.title-long` | 2.25 rem | 1.875 rem, placed after `2xl` |
| `base.font.leading.reading` | 1.75 | 1.625 |
| `base.size.measure` | 42 rem, "about 86 characters" | 42 rem, "about 91 characters" |
| `semantic.type.title-long` | `title-long`, 1.1944, bold, -0.02 | `title-long`, 1.2667, semibold, `heading` |
| `semantic.type.heading-long` | `heading-long`, 1.25, bold, -0.02 | `heading-long`, 1.2727, semibold, `heading` |
| `semantic.type.subheading-long` | `subheading-long`, 1.3636, bold, -0.02 | `lg`, 1.3333, semibold, `heading` |
| `semantic.type.lead` | `lg`, 1.6111 | `base`, 1.625 |
| `semantic.type.reading` | `reading`, `reading` | `base`, `reading` |
| `semantic.type.nav`, `nav-current` | `nav`, 1.3333 | `md`, 1.4286 |
| `semantic.type.nav-group` | `base`, 1.375 | `sm`, 1.3846 |
| `semantic.type.index` | `md`, 1.4286 | `sm`, 1.3846 |
| `semantic.type.code` | `md`, 1.7143 | `sm`, 1.6154 |

The scale is then 11, 12, 13, 14, 16, 18, 20, 22, 24, 30, 32, 40, 48, 52 and 60 px.

`src/css/starlight.css`:

| Property | Was | Is |
|---|---|---|
| `--sl-color-bg`, `--sl-color-bg-nav`, `--sl-color-bg-sidebar` | `page` | `sheet` |
| `--sl-text-body` | `--nc-text-reading` | `--nc-text-base` |
| `--sl-text-h3` | `--nc-text-subheading-long` | `--nc-text-lg` |
| `--sl-text-h4` | `--nc-text-lg` | `--nc-text-base` |
| `--sl-text-code` | `--nc-text-md` | `--nc-text-sm` |
| `--sl-line-height-headings` | 1.25 | 1.2727 |
| `--sl-nav-height` | 4 rem | 3.5 rem |
| `--sl-sidebar-width` | 17 rem | 16 rem |
| `--sl-content-width` | 53 rem | 50 rem |
| The rule for 40 rem and below | body 16, code 13, title 32, section 24 | removed |

What follows from it in the brand's own files: five tests of `tests/stylesheets.test.mjs` hold the old values and
fail (the phone's steps, 17 px on 1.75, the order of a read page's steps now that `lead` is the text's size, the
widths `guidelines/12-applying.md` states, and the 53 rem column of `css/base.css`); `src/css/base.css` sets a read
page's sizes for a phone, 16, 32 and 24, which would now be larger than a desk's; `mui/instrument.json` changes in
its listing alone, to 13 px on 1.6154.

### 4.2 The brand's own drawing of the frame

`src/css/base.css` draws the documentation scene on the brand's own classes, for `specimens/docs.html`,
`specimens/hero.html` and the guide's pages (`src/guide/page.html`). It takes the frame of section 3: the site bar
from edge to edge, 3.5 rem high; the navigation a rail of 16 rem with a hairline at its end; no sheet; a text column
of 50 rem midway between the rails; the index a rail of 16 rem. The landing specimen stands in that frame, with the
navigation and the index, and its head is a page's head with the keys and the install command. The product page,
`specimens/product.html`, keeps its own frame: one sheet in the middle of the window, and the `headline` role.

No reference was built for this part: the measures are section 3's, and `reference/toolchain/theme.css` is the same
frame on Starlight's markup.

## 5. The toolchain

`reference/toolchain/toolchain.patch` is the change to `src/styles/theme.css`, `ec.config.mjs`,
`src/components/overrides/Hero.astro` and `src/components/overrides/TwoColumnContent.astro`, made on toolchain v0.25.1
(`a7e6b5b`) with the brand of section 4.1 vendored. `reference/toolchain/theme.css` is the whole stylesheet after it.
The theme still states no colour, font or size of its own: every size above comes from a role or from a property
`css/starlight.css` sets.

By section of `theme.css`:

1. Type: a comment only. The roles and Starlight's properties carry the sizes.
2. Shared parts: `--ncode-frame`, `--ncode-gutter` and `--ncode-index-width` are gone.
3. The site bar: no gutter and no colour of its own; the grid is `auto minmax(0, 1fr) auto`, so the brand keeps its
   width; the mark is 1.5 rem; the product's name takes `minor`; the search field is `min(--sl-sidebar-width, 100%)`.
4. The navigation: a rail with a hairline at its end, padded `--nc-space-6`, `--sl-nav-pad-x`, `--nc-space-8`; the
   room under a group's name is the summary's alone, `--nc-space-3`; groups stand `--nc-space-6` apart; a group
   inside a group takes the `nav` role.
5. The columns: `div.ncode-columns` (it was `div.ncode-sheet`) is a grid of `minmax(0, 1fr)` and
   `--sl-sidebar-width` from 72 rem on a page with the navigation; the text is centred in its column by Starlight's
   own margin; the first panel is padded `--nc-space-8` above (`--nc-space-6` below 50 rem); the hairline under the
   head is the column's; a section starts `--nc-space-8` after the text before it and a group `--nc-space-7`.
6. Content parts: a card is padded `--nc-space-5`; a link card `--nc-space-4` and `--nc-space-5`; a link button is
   `--nc-control-md` high and `--nc-control-lg` on a phone; the landing head has no package line, its headline and
   line take the title's and the lead's roles, and its install command is 28 rem wide at most; Starlight's own hero
   sets no headline role.
7. The index: sticky under the site bar in its rail, padded `--nc-space-8`, `--sl-nav-pad-x`, `--nc-space-8`,
   `--nc-space-5`; the bar on a narrow window has no colour of its own.
8. Listings: unchanged. `ec.config.mjs` writes the code role's line height out, 1.6154.
9. Print: the rail gives its room to the text.

Tests that hold the live frame and must hold this one: `test/browser.test.mjs` ("draws a documentation page at 1440 px
as the design measures it", which also measures a 2400 px window), `test/landing.test.mjs` (the hero's parts, the
package line's colour, the headline's size at 1440 px and on a phone) and `test/product.test.mjs` (the hero of a site
without a package). `test/vendor.test.mjs` passes once the brand is vendored and `codeLineHeight` is the role's.

## 6. The sites

Each of the six sites was built with the reference toolchain and passed its layout check at 1440, 1280, 1024 and
390 px: no page needs a change for the narrower column. Counting the longest line of each listing: at 50 rem the
same listings scroll sideways as today (Buffers 9 of 138, LiveCollections 10 of 38, Disposables 7 of 88, Randomness 1
of 46, Registration 1 of 22, PropertyBag none of 51); at 48 rem six more would.

Four sites must change before the toolchain can vendor any brand release after 0.18.0. NCode Brand's ADR-1027 retired
the tokens that drew a key's lip, glint, shade and travel and the raised shadows, and 0.25.0 no longer defines them.
The toolchain fails a site whose component reads a `--nc-` token the brand does not define, and these components do:

| Site | Components | Reads |
|---|---|---|
| NCode.Buffers | 13 | `--nc-elevation-flush`, `--nc-elevation-recessed`, `--nc-color-lip`, `--nc-color-glint`, `--nc-color-shade`, `--nc-travel`, `--nc-dur-press` |
| NCode.LiveCollections | 2 | `--nc-elevation-flush`, `--nc-color-lip`, `--nc-color-glint`, `--nc-color-shade`, `--nc-travel`, `--nc-dur-press` |
| NCode.Disposables | 3 | the same six |
| NCode.Randomness | 2 | `--nc-elevation-flush` |

`reference/sites/<site>.patch` is each site's change, made on its default branch of 2026-12-08. The rules, which draw
each part flat as the brand's calm style does (NCode Brand ADR-1022):

1. A part's shadow goes: delete `box-shadow: var(--nc-elevation-flush);` and `box-shadow: var(--nc-elevation-recessed);`.
2. A key's lip and glint go: delete `box-shadow: inset 0 1px 0 var(--nc-color-glint), 0 var(--nc-travel) 0 var(--nc-color-lip);`
   and `box-shadow: 0 1px 0 var(--nc-color-lip);`.
3. A key does not travel: delete `transform: translateY(var(--nc-travel));` and
   `box-shadow: inset 0 var(--nc-travel) 0 var(--nc-color-shade);`; a pressed key,
   `{ transform: translateY(var(--nc-travel)); box-shadow: none; }`, becomes `{ background: var(--nc-color-control-pressed); }`.
4. A key answers in its colours: `transition: transform var(--nc-dur-press) var(--nc-ease-out), box-shadow var(--nc-dur-press) var(--nc-ease-out);`
   becomes `transition: background-color var(--nc-dur-quick) var(--nc-ease-out), border-color var(--nc-dur-quick) var(--nc-ease-out);`.
5. The chosen answer of a picker takes the brand's wash and its edge: in the rule for `:has(input:checked)`,
   `background: var(--nc-color-control-pressed);` becomes `border-color: var(--nc-color-primary-subtle-border);` and
   `background: var(--nc-color-primary-subtle);`.
6. A marked row keeps its ring: `box-shadow: 0 0 0 1px var(--nc-color-primary-text), var(--nc-elevation-flush);`
   becomes `box-shadow: 0 0 0 1px var(--nc-color-primary-text);`.

Every token the rules write is defined by 0.18.0 and by 0.25.0, so a site builds with them before and after the
toolchain takes the newer brand.

## 7. What was verified

- The brand of section 4.1 builds, and its contrast gate passes.
- With that build vendored, the reference toolchain and the four sites' patches: all six sites build and pass the
  layout check. The toolchain's own tests pass but the three named in section 5 and the lock check, which a real
  vendoring settles. Its browser tests did not run here, for want of the browser they pin.
- The measures of section 3, read from the built pages.
- Pictures: [the landing page](images/1-landing.png), [a guide](images/2-guide.png),
  [the guide in the light theme](images/3-guide-light.png), [four widths](images/4-widths.png) and
  [NCode.Buffers](images/5-buffers.png).

Not verified: the brand's own drawing of the frame (section 4.2), the product master page of the toolchain beyond its
tests, and print.

## 8. Order

1. The four sites drop the retired tokens. Nothing blocks them.
2. The brand releases the scale and Starlight's measures. Nothing blocks it.
3. The toolchain vendors that release and takes the frame. It waits for 1 and 2: its CI builds every listed site.
4. The brand draws the frame in its own scenes. It waits for 2, since both change `src/css/base.css` and the tests.
5. Each site takes the toolchain's release through its pin. No site changes a page.

## 9. Not in this design

- A product page and the applications: they keep their frames and the `headline` role.
- The sites' own components beyond the retired tokens: their column names in capitals and their sizes stay.
- The words of any page.
