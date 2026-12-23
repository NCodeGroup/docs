# 1052. Long reference names break between words, and a namespace's label may wrap

- **Status:** Accepted (amended by 1055, 1056)
- **Date:** 2026-12-22
- **Deciders:** NCode Group
- **Amends:** 1034, 1042, 1049

## Context

The toolchain draws a library's API reference from the library's code, so its names are the library's namespaces,
types and members, of any length, and no author shortens one for a page. To a browser a name such as
`AddKeyProviderIfConfigured(IConfiguration)` is one word: it breaks nowhere, or, under `overflow-wrap`, at any letter.
[#186](https://github.com/NCodeGroup/docs/issues/186) is a library whose reference fails the layout check on parts the
toolchain draws itself: a namespace's label on two lines of the navigation, a member's heading and a link of an
extension list past a phone's column, and tables of parameters and of exceptions wider than their frame.

The layout check fails a navigation label on two lines and says to give its entry a shorter `label`
([ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md)), and a namespace's entry
is labelled with its name
([ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md)).
The toolchain writes that entry, so `site.config.json` has no `label` for it, and a library's one way out is to rename
a namespace, which is its public API. The names of a library's namespaces mostly start alike, so the rail shows that
start on every entry.

A Markdown table's code breaks between its words, at a `<wbr>` the build writes
([ADR-1021](1021-code-in-a-markdown-table-cell-breaks-only-between-its-words.md)), and automatic table layout then
keeps a column no narrower than its longest word.

## Decision

**The reference writes a name longer than a narrow column with a break between its words, and a namespace's entry in
the navigation leaves out the start it shares with the namespace above it and may wrap.**

1. Each name, type and word of documentation that the reference writes in a heading, a table, a list, a fact or a
   sentence gets a `<wbr>` between its words when it holds a run of more than 20 characters with no space. A word
   starts after a `.`, `_`, `:`, `-` or `/`, after an opening bracket, at a capital after a lowercase letter or a digit,
   and at the last capital of an acronym. One capital alone is no acronym, so `IConfiguration` keeps its `I`. A run
   with no such place is cut every 20 characters, as ADR-1021 cuts one.
2. A run of 20 characters or fewer stays whole, so a table never squeezes `plaintextLength` onto two lines. The name of
   an exception stays whole up to 28 characters, which `ArgumentOutOfRangeException` needs and a table of two columns
   has room for.
3. A namespace whose name starts with that of another namespace of the reference is labelled in the navigation with the
   rest of its name, after the outermost such namespace, whose entry stands above it. Its whole name is the entry's
   `title`, and the words of a link to the previous or the next page. This amends ADR-1042.
4. A namespace's label may take more than one line. It breaks after a dot, and its further lines stand in from the
   first, so it reads as one entry. The entry carries `data-wraps`, which the layout check leaves out of the labels it
   measures when the entry leads to a page of the reference. A page's frontmatter can set that attribute too, but no
   page of a library has an address in the reference's folder, so ADR-1034 holds for each label a site writes. This
   amends ADR-1034, and the consequence of
   [ADR-1049](1049-the-toolchain-gives-the-brands-reference-parts-their-place-and-the-layout-check-gives-them-one-bleed-before-the-text.md)
   that a namespace's name on two lines fails.

## Options considered

- **A key of `site.config.json` that labels a namespace.** Rejected: each library would write what its code already
  says, and a new namespace would fail its site until someone added a label.
- **Whole names in the navigation, wrapped.** Rejected: where a library's namespaces share a start, most entries would
  take two lines, and their first lines would read alike.
- **`overflow-wrap: anywhere` on each part.** Rejected: a name breaks at any letter, and a column of a table becomes as
  narrow as one character, so a column of prose squeezes the names beside it, as ADR-1021 measured.
- **A table laid out as a grid, its columns bounded by a share of the width.** Rejected: a table whose `display`
  changes depends on each browser to keep its rows and heads for a screen reader, and the breaks make the grid
  unnecessary.
- **A break between words, and a shorter label that may wrap** (chosen).

## Consequences

- A library's namespaces, types and members need no change for its reference to pass the layout check.
- A name longer than its line breaks where one of its words ends, also in a sentence, where a browser would otherwise
  move the whole name to the next line.
- The characters of a name in a page's content are those of the code: a `<wbr>` is no character, so copying a name, the
  search index and a screen reader read it as written. A label in the navigation holds a zero-width space after each
  dot, because Starlight writes a label as text.
- Three columns whose names each hold a word of 20 wide capitals can still leave a table's frame, and the layout check
  then fails it.

## References

- `src/word-breaks.mjs`, `src/reference/markup.mjs`, `src/reference/pages.mjs`, `src/layout/check.mjs`,
  `src/styles/reference.css`, `src/route-data.ts`, `test/reference-pages.test.mjs`
- `CONTRACT.md` sections 5, 7 and 8
- [ADR-1021](1021-code-in-a-markdown-table-cell-breaks-only-between-its-words.md): Code in a Markdown table cell breaks
  only between its words
- [ADR-1034](1034-the-layout-check-fails-a-navigation-label-that-takes-more-than-one-line.md): The layout check fails a
  navigation label that takes more than one line
- [ADR-1042](1042-a-site-turns-its-api-reference-on-in-its-configuration-and-the-references-pages-stand-under-reference-api.md):
  A site turns its API reference on in its configuration, and the reference's pages stand under /reference/api/
- [ADR-1049](1049-the-toolchain-gives-the-brands-reference-parts-their-place-and-the-layout-check-gives-them-one-bleed-before-the-text.md):
  The toolchain gives the brand's reference parts their place, and the layout check gives them one bleed before the text
- [#186](https://github.com/NCodeGroup/docs/issues/186)
