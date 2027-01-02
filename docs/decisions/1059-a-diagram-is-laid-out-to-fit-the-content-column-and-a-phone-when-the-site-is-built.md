# 1059. A diagram is laid out to fit the content column and a phone when the site is built

- **Status:** Accepted
- **Date:** 2027-01-02
- **Deciders:** NCode Group
- **Amends:** 1058

## Context

[ADR-1058](1058-a-mermaid-diagram-is-drawn-when-the-site-is-built.md) draws a diagram once, in Mermaid's own layout,
and lets one wider than the content column scroll sideways inside its figure. Mermaid's layout has no width to keep
to: it sets a sequence diagram's message on one line and its actors as far apart as the longest one needs, gives a
flowchart's box a least width of 180 px with its padding, and lays a flowchart out in the one direction its author
wrote. The content column is 688 px wide at 1280 px and 800 px at its widest, and a phone's is 350 px. A diagram
wider than those scrolls in every window, however wide, and a reader never sees it whole. Nine of the eleven diagrams
of NCode Identity's site did, at 1,026 to 1,729 px wide with `mermaid` 13.0.0 (measured 2027-01-02).

The same diagrams fit when Mermaid is given other values: with messages wrapped and actors closer, a sequence diagram
of five actors was 696 px wide with its text at its full size, and 400 px with its text at 12 and 13 px, in the same
measurement. A flowchart laid out from top to bottom is as wide as its widest row, not as long as its longest path.

## Decision

The build lays each diagram out to fit, so its reader sees it whole.

1. `src/diagrams/mermaid.mjs` tries a list of layouts, from Mermaid's own to the tightest, and takes the first that is
   no wider than 800 px. Each has less room between the parts and narrower lines for labels and messages than the one
   before it.
2. It tries each layout in the direction the author wrote first, then turned: a flowchart, a timeline or a
   `direction` line that runs from side to side is laid out from top to bottom.
3. A layout that breaks a word across two lines gives way to a tighter one that fits and breaks none.
4. A diagram wider than 400 px is drawn a second time by the same rules to fit 400 px, and its figure shows the
   second drawing where it is narrower than 40rem, by a container query. Both drawings are in the page, and the one not
   shown is out of the accessibility tree and out of the site's search.
5. A drawing that fits is as wide as it was drawn or as the column, so its text is shown at four fifths of its size or
   more in every column it was laid out for. It is not marked `data-scrolls`, so the layout check fails it if it
   ever hides part of itself.
6. A diagram that no layout makes narrow enough takes its narrowest one. It shrinks to 0.55 of that width, where its
   text is about 9 px, and only below that does it scroll sideways inside its figure, marked `data-scrolls`.
7. The diagram's text, which its disclosure opens, wraps in its box and never scrolls.

This record amends [ADR-1058](1058-a-mermaid-diagram-is-drawn-when-the-site-is-built.md): items 1 to 6 take the place
of its item 4, which draws a diagram once and scrolls it below three quarters of its width.

## Options considered

- **Shrinking Mermaid's drawing to the column.** Rejected: the widest of Identity's diagrams would show 16 px text at
  6 px in a 688 px column, and at 3 px on a phone.
- **Letting a figure be wider than the text column.** Rejected: the room beside the column holds the page's index, no
  phone has any, and a 1,729 px diagram is wider than most windows.
- **A control that opens the diagram over the whole window.** Rejected: the reader still meets a diagram that can't be
  read where the text speaks of it, and needs a step for each one.
- **Leaving the width to each author**, who writes a diagram's direction, spacing and line breaks by hand. Rejected:
  every author of every library would tune each diagram by eye, for one width, and no text fits both a desktop's column
  and a phone's.
- **Laying the diagram out to fit when the site is built.** Chosen: an author writes what the diagram says, and each
  reader sees all of it.

## Consequences

- The build draws a diagram up to twenty times to choose its two drawings.
- A page holds two SVGs for most diagrams.
- An author sees the direction they wrote where it fits. A long flowchart written from left to right can be shown from
  top to bottom, so the text around a diagram names its parts, never their place, such as "on the left".
- A diagram with many parts side by side is still small on a phone: its author gives it fewer or shorter labels.
- An update of Mermaid can change how wide a layout is, and so which one is taken, which CI's build of each listed
  site shows ([ADR-1028](1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md)).

## References

- `src/diagrams/mermaid.mjs`, `src/styles/theme.css`, and `CONTRACT.md` section 6.
- [ADR-1058](1058-a-mermaid-diagram-is-drawn-when-the-site-is-built.md): A Mermaid diagram is drawn when the site is
  built, as an SVG in the page.
- [ADR-1028](1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md): CI builds every listed site with a
  pull request's toolchain.
