# Sketch: compact and full width

A second sketch, made on 2026-12-08 against the released toolchain (v0.25.1, brand 0.18.0), after the calm style
was live. It never merges. `override.css` is the block appended to the released `src/styles/theme.css` to make the
pictures here; the real change sets these values in the brand's roles and writes the frame in the theme.

The maintainer's words: the landing page repeats the product's name; its headline is far too big; a wide window is
mostly margin; the style still feels large and bulky; the favourite interface is Claude Code on the web, and Ghostty's
documentation uses the window's width.

## What changes

| Part | Live (v0.25.1) | Sketch |
|---|---|---|
| Frame | Navigation and sheet centred, 90 rem at most | Site bar and navigation reach the window's edges; the text and its index stand together in the middle of the room that is left |
| Sheet | A framed card on a darker page | No frame: one surface, the `sheet` colour, with a hairline after the navigation and under the site bar |
| Site bar | 64 px | 56 px; product name 16 px, weight 600 |
| Navigation | 272 px wide; entries 15 px; group names 16 px | 256 px; entries 14 px in rows of about 30 px; group names 13 px, weight 600 |
| Content column | 848 px | 768 px (48 rem): a listing line of 93 characters at 13 px |
| Running text | 17 / 30 | 16 / 26; the 42 rem measure stays, so a line is still about 90 characters |
| Title | 36, weight 700 | 30, weight 600, tracking -0.012em |
| Section, group | 28 and 22, weight 700 | 22 and 18, weight 600 |
| Lead | 18 | 16, secondary colour |
| Index | 14 px | 13 px |
| Listing | 14 / 24 | 13 / 21 |
| Key | 44 px high | 36 px high, 14 px, weight 500 |
| Link card | 24 px padding, 16 px title | 12 by 16 px padding, 14 px title, 13 px description |
| Landing head | Package name, a 52 px headline, a 20 px line | No package name (the site bar says it); the headline at the size of any title; the line at the lead's size |
| Install command | 512 px wide | 448 px wide |

The text is not widened to the window: a line much past 90 characters is harder to read, and Ghostty's own text
column is capped the same way. The window's width goes to the frame, not to the line.

## The index is a rail

The first pictures centred the text and its index together in the room after the navigation, as Ghostty does. At
1878 px that left 255 px empty after the index, and with no frame around the sheet the index and that band read as one
column about 520 px wide, wider than the live site's. `rail.css`, appended after `override.css`, puts the index in a
rail at the window's right edge, as wide as the navigation (16 rem), and stands the text midway between the two rails:

| Window | Navigation | Gap | Text column | Gap | Index rail |
|---|---|---|---|---|---|
| 1878 px | 256 | 259 | 848 (768 and its padding) | 259 | 256 |
| 1440 px | 256 | 40 | 848 | 40 | 256 |
| 1200 px | 256 | 0 | 688 | 0 | 256 |

Below 72 rem the index is the bar above the text, as it is today. The hairline under a page's head is as wide as the
text column. A group's name in the navigation sits 8 px above its list.

## Pictures

- `1-landing-dark.png`, `2-guide-dark.png`, `3-guide-light.png`: the live site beside the sketch at 1878 px.
- `4-guide-rail-dark.png`, `5-landing-rail-dark.png`: the live site, the first sketch and the rail, at 1878 px.
