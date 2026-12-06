# The calm style and the two master pages: design

This is the design behind the sketch on this branch. The sketch is for review and never merges: its
`src/styles/theme.css` is the old theme edited in place, and section 0 of that file states values that belong to the
brand. Build the real thing from this document, in the order of section 9, and read the sketch only to see a rule
working.

- Pictures: [images/](images/). Worked landing pages: [examples/](examples/).
- Reference the maintainer chose: <https://spectreconsole.net/console/>. The patterns are taken from it; nothing of
  its code, text or artwork is.

## 1. What stays and what goes

**Stays:** the `{N}` mark and every file of its kit, the brace and its rule (a brace marks a scope, and is never
decoration), NCode Blue and the colour ramps, Instrument Sans and Martian Mono, the token pipeline (one source, one
generator, `--nc-` names, the contrast gate), and the toolchain's build rules (samples are tests, links are checked,
a failure never warns).

**Goes, on every page a person reads:** plates around the navigation, raised keys with a lip and travel, the well's
shade, lamps beside entries, engraved capitals as a general label voice, narrow headings, the deep blue field under
every listing, a hero drawn by each library, and badges in the first screen.

## 2. Principles

1. **One framed part.** The sheet (the page and its index) has a hairline edge. The site bar and the navigation are
   words on the page's background.
2. **One accent.** NCode Blue says state: a link, the current page, the current section, a keyword, the primary
   action. Everything else is a neutral. Amber appears for a literal in code and for a warning.
3. **Sentence case.** One label is in capitals: "On this page". Nothing else is engraved.
4. **Normal width.** Instrument Sans at 100% for everything. Size and weight make the hierarchy.
5. **Flat.** Hairlines, no lip, glint, shade or travel. The one soft shadow is under an overlay (search, a menu).
6. **Quiet code.** A listing stands on a neutral surface with two accents: blue keywords, amber literals.
7. **Space before lines.** A section starts after 64 pixels of space, never after a rule. The one rule on a page is
   under its head.

## 3. Foundations

### Type

Instrument Sans, width 100%. Martian Mono, width 75% (one character is 0.6 em).

| Role | Size / line (px) | Weight | Tracking | Use |
|---|---|---|---|---|
| `headline` | 52 / 56; fluid from 36 on a narrow window | 700 | -0.03em | The landing page's one headline |
| `title-long` | 36 / 43 | 700 | -0.02em | A page's title |
| `heading-long` | 28 / 35 | 700 | -0.02em | A section (h2) |
| `subheading-long` (new) | 22 / 30 | 700 | -0.02em | A group in a section (h3) |
| `minor` | 18 / 26 in long-form text | 600 | 0 | h4; a card's title at 16 |
| `lead` | 18 / 29 | 400 | 0 | The line under a title, secondary colour |
| `reading` | 17 / 30 | 400 | 0 | Running text. 16 / 28 on a phone |
| `nav` (new) | 15 / 20 | 400; 500 when current | 0 | An entry of the navigation |
| `nav-group` (new) | 16 / 22 | 600 | 0 | A group's name in the navigation |
| `index` (new) | 14 / 20 | 400 | 0 | An entry of "On this page" |
| `code` | 14 / 24; 13 on a phone | 400 | 0 | A listing |
| `label` | 11 / 13, capitals, 0.08em | 600 | | "On this page" only |

Phone (640 px and below): title 32, section 24.

### Colour

Existing roles, unchanged: `page`, `border`, `border-strong`, `text`, `text-secondary`, `text-muted`, `primary`,
`on-primary`, `primary-hover`, `primary-pressed`, `primary-text`, `primary-subtle`, `primary-subtle-border`,
`code-tint`, `ghost-hover`, `ghost-pressed`, `focus`, and the status roles.

New semantic roles (light / dark):

| Role | Value | Use |
|---|---|---|
| `sheet` | stone-0 / stone-925 | The sheet. In the dark theme the brightest surface is a grey that text and code lose contrast on, so the sheet is the plate's colour there |
| `code-surface` | stone-100 / stone-975 | Under a listing: lighter than nothing in light, darker than the sheet in dark |
| `code-border` | as `border` | A listing's edge and the rule under its head |
| `code-text` | as `text-secondary` | Punctuation and plain code |
| `code-name` | as `text` | Types, members, identifiers a reader looks for |
| `code-keyword` | as `primary-text` | Keywords, operators, the `$` of a command |
| `code-literal` | as `warning-text` | Strings and numbers |
| `code-comment` | as `text-muted` | Comments |
| `code-mark` | as `primary-subtle` | A marked line's wash; its edge is `code-keyword` |

Each `code-*` text role is held at 4.5 to 1 on `code-surface` by the contrast gate, in both themes. A new syntax
theme, `syntax/instrument-code.json`, names these roles the way `syntax/instrument-screen.json` names the screen's.
The screen roles and that file stay: a drawing of memory or of a terminal is still a screen.

### Shape and space

Sheet 14 px radius (`radius-module`); a listing, a card, a previous or next link 10 px (`radius-panel`); a key and
the search field 6 px (`radius-control`). Every edge is `border-hair` in `border`. Space is the existing 4-pixel
scale.

## 4. The documentation page

Measured at a 1440-pixel window; the frame is centred in a wider one.

- **Site bar.** 64 px high, the page's colour, a hairline under it. Brand at the start (the lockup, a rule, the
  product's name at 18 px, weight 600, normal width). At the end: the search field (272 px, `well` colour, hairline
  `border`), then each link as a ghost key (15 px word and a 12 px arrow, no edge until pointed at), then the theme
  switch as a ghost key.
- **Navigation.** 272 px wide, no plate, padded 32 px from the bar and 24 px from the window. A group's name, then
  its entries on a list with a hairline at its start. An entry is padded 7 px by 16 px. The current entry is
  `primary-text` with the hairline beside it in `primary-text`, weight 500, no wash. Groups are 32 px apart. A group
  inside a group has a quieter name (`nav`, secondary) and a list of its own, 16 px in. No top-level group is
  collapsed.
- **Sheet.** Starts 24 px under the bar, 24 px from the navigation. Inside: the page, padded 40 px, with a content
  column up to 848 px (53 rem, a listing line of 95 characters at 14 px); and the index at its end, 208 px wide,
  sticky under the bar.
- **Head.** Title, then the description as the lead (measure 42 rem), then 32 px, a hairline, 32 px. No breadcrumb:
  the navigation says where the page is.
- **Text.** Measure 42 rem (`--nc-measure`); listings, tables, cards and tabs use the whole column. 24 px between
  blocks; 64 px before a section and 16 after its heading; 48 before a group (h3); 8 between list items; 24 around a
  listing, a table or a figure.
- **Index.** "On this page" as the label, then entries on a hairline. The current one is `primary-text` with the
  hairline beside it in `primary-text`. Starlight marks a section only once it reaches the top of the window, so at
  the top of a page the first entry is styled as current until another is marked.
- **Listing.** A hairline edge, `code-surface`. A head 44 px high with a hairline under it: the file's name at its
  start when it has one, else the language (12 px mono, muted: `csharp`, `shell`, `powershell`, `xml`, `json`), and
  the copy key at its end; with a file name the language stands before the copy key. Code is padded 18 px by 22 px.
  A one-line command in a terminal has no head, and a `$` in `code-keyword` that is not copied.
- **Callout.** A status wash with a 3 px bar at its start and no edge; its word in sentence case, 14 px, weight 600,
  in the status text colour. Caution keeps its hazard bar.
- **Table.** No frame. A head in sentence case, 14 px, weight 600, over a `border-strong` hairline; rows ruled with
  `border`; cells padded 12 px by 16 px, the first and last flush with the column. It still stacks on a phone.
- **Card.** A hairline edge, 24 px padding, no fill. A card that is a link takes `primary-subtle` and
  `primary-subtle-border` under the pointer.
- **Key.** 44 px high, 6 px radius, flat. Primary: `primary` under `on-primary`. Secondary: a `border-strong` edge.
- **Tabs.** Words on a hairline; the chosen one in `text`, weight 600, over a 2 px `primary-text` line.
- **Previous and next.** Two cards under a hairline, 64 px after the text.
- **Phone.** The navigation is a sheet over the page; the index is Starlight's bar under the site bar.

## 5. The landing page

The landing page is a page like any other: same bar, same navigation, same sheet, with an index. Its head is the
hero, drawn by the toolchain:

1. The package's ID, 13 px mono, `primary-text`.
2. The headline, from `hero.title`: at most two lines.
3. The line under it, from `hero.tagline`: one paragraph, 20 px, secondary, measure 40 rem.
4. The keys, from `hero.actions`: a primary one to the quick start and at most one secondary.
5. The command that installs the package, from `package.id`, at most 512 px wide.

No picture, no badges, no second paragraph. Then a hairline, and these sections, in this order; a site leaves out
one it has nothing for and adds none:

| Heading | Holds |
|---|---|
| `## Start here` | Two to four link cards: the quick start, the page that picks a type, "Find your situation", the API map |
| `## At a glance` | One sentence and one sample |
| `## What it does, and what it does not` | Two cards of short lines |
| `## Find your situation` | `Situations`: sentence stems, each completed by guides |
| `## In the package` | `Badges`, then facts about the package |

`Badges` draws one row from `package` and `repository`, in this order: version, downloads, CI, coverage (when
`package.coverage`), target framework, OpenSSF Scorecard, OpenSSF Best Practices (when `package.bestPractices`),
license.

## 6. Master pages

`kind` in `site.config.json`: `library` (default) or `product`.

- **Library.** The navigation shows every group.
- **Product.** Each top-level group of `sidebar` is a section. The site bar names the sections after the brand, each
  linking the section's first page; the one being read is `text`, weight 600, over a 2 px `primary-text` line. The
  navigation shows that section: its name, then its entries. Below 800 px the sections are listed above the
  navigation in the menu.

## 7. Who owns what

**The toolchain owns** the site bar, the navigation, the sheet and index, the page's head, the hero, `Badges`,
`Situations`, `Pitfalls`, the API map, every colour, size and space, and the landing page's order.

**A site supplies** its pages, its samples, `site.config.json`, and drawings that only it has.

**The build fails** (it never warns) a site that:

- gives its landing page a `hero.image`, a `tableOfContents: false`, or a section heading outside section 5's list;
- shows a badge image outside `Badges` on its landing page;
- keeps a component in `_components/` under a name the toolchain ships;
- has a `sidebar` whose first group is not `Start` with the landing page as `Overview` first and `start/quick-start`
  second, that lacks a `Guides` group, whose last group is not `Reference`, that has a link outside a group, or (for
  a library) collapses a top-level group;
- reads a token the brand does not define (already so, ADR-1012).

And the toolchain's own CI builds every NCode site with a pull request's toolchain and runs the layout check on each,
so a change to a master page is seen on every site before it is released.

## 8. `site.config.json`

```json
{
  "kind": "library",
  "package": {
    "id": "NCode.Buffers",
    "project": "src/NCode.Buffers/NCode.Buffers.csproj",
    "workflow": "ci.yml",
    "coverage": true,
    "bestPractices": "16727"
  }
}
```

`package.id` is required inside `package`; `project` defaults to `src/<id>/<id>.csproj` and `workflow` to `ci.yml`.

## 9. Order of work

1. **Brand:** record the style, add the roles of section 3.
2. **Brand:** redraw the documentation and landing specimens, and Starlight's properties, from sections 4 and 5.
3. **Toolchain:** take that brand release and write the theme new.
4. **Toolchain:** master pages (section 6).
5. **Toolchain:** the landing page (section 5).
6. **Toolchain:** shared parts and the structure rules (section 7).
7. **Toolchain:** the CI that builds every site, and `site new`.
8. **Each site:** move onto the library master page.

Later, as work of their own: the product's surfaces (console, sign-in, email, slides) in the same style, and NCode
Identity's site on the product master page.

## 10. What the sketch does not settle

- Its `theme.css` is not the theme: write the theme from section 4, in one pass, against the brand's new roles.
- Its product navigation styles top-level links through `:has()` chains. Give the section's list a class in the
  override instead.
- Its index starts at the sheet's top. That is the design.
- Drawings on a screen (Buffers' memory strips) keep the screen's colours. Whether they follow the quiet listing is
  for the work on the product's surfaces.
- One toolchain test fails on the sketch: the listing's line height is tied to the brand's `code` role, which the
  sketch does not change. The two browser tests did not run where the sketch was made.

## 11. Why each site drifted

Measured on 2026-12-06, before this work:

| Part | Finding |
|---|---|
| Landing hero | Four copies in four sites, no two the same |
| API map | Four variants in six sites |
| Badges | Three different sets on four sites; PropertyBag and Registration show none on the site |
| Guides group | Collapsed in four sites, open in two |
| Launcher | `build/site.mjs` in four sites, `build/site.ps1` in Buffers and PropertyBag |
| `lib/text.ts` | The same file copied into five sites |
