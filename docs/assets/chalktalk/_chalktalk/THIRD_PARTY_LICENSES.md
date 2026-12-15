# Third-party code in this deck's `_chalktalk/`

*Written by chalktalk when this folder was installed (`chalktalk new` / `chalktalk upgrade`). The engine files `chalktalk.js` and `chalktalk.css` are chalktalk's own code; `vendor.js`, `vendor.css` and `fonts/` hold the third-party code below, unmodified except for recorded one-line license banners. License texts: `licenses/`.*

| package | version | license | source | role | npm tarball |
|---|---|---|---|---|---|
| d3-array | 3.2.4 | ISC | https://github.com/d3/d3-array | ticks, extents, bisection (scales) | https://registry.npmjs.org/d3-array/-/d3-array-3.2.4.tgz |
| d3-color | 3.1.0 | ISC | https://github.com/d3/d3-color | colour parsing (interpolation) | https://registry.npmjs.org/d3-color/-/d3-color-3.1.0.tgz |
| d3-format | 3.1.2 | ISC | https://github.com/d3/d3-format | number formats (scales' tick formats) | https://registry.npmjs.org/d3-format/-/d3-format-3.1.2.tgz |
| d3-interpolate | 3.0.1 | ISC | https://github.com/d3/d3-interpolate | interpolation of numbers, colours and strings | https://registry.npmjs.org/d3-interpolate/-/d3-interpolate-3.0.1.tgz |
| d3-time | 3.1.0 | ISC | https://github.com/d3/d3-time | time intervals (time scales) | https://registry.npmjs.org/d3-time/-/d3-time-3.1.0.tgz |
| d3-time-format | 4.1.0 | ISC | https://github.com/d3/d3-time-format | time formats (time scales) | https://registry.npmjs.org/d3-time-format/-/d3-time-format-4.1.0.tgz |
| d3-scale | 4.0.2 | ISC | https://github.com/d3/d3-scale | scales and ticks (CT.scale, CT.ticks, S.axis) | https://registry.npmjs.org/d3-scale/-/d3-scale-4.0.2.tgz |
| d3-path | 3.1.0 | ISC | https://github.com/d3/d3-path | path serialisation (d3-shape) | https://registry.npmjs.org/d3-path/-/d3-path-3.1.0.tgz |
| d3-shape | 3.2.0 | ISC | https://github.com/d3/d3-shape | line and area paths (CT.line, CT.area) | https://registry.npmjs.org/d3-shape/-/d3-shape-3.2.0.tgz |
| d3-ease | 3.0.1 | BSD-3-Clause | https://github.com/d3/d3-ease | easing curves (CT.ease, CT.seg) | https://registry.npmjs.org/d3-ease/-/d3-ease-3.0.1.tgz |
| katex | 0.19.0 | MIT | https://github.com/KaTeX/KaTeX | typesets the `_tex` content slots (CT.tex); fonts only in `math: katex` decks | https://registry.npmjs.org/katex/-/katex-0.19.0.tgz |
| internmap | 2.0.3 | ISC | https://github.com/mbostock/internmap | inlined inside d3-array.min.js (InternMap, InternSet) | https://registry.npmjs.org/internmap/-/internmap-2.0.3.tgz |

### Files

| file | package | bytes | sha256 (16) | license header |
|---|---|---|---|---|
| `d3/d3-array.min.js` | d3-array 3.2.4 | 17204 | 80aa70d0cd17dabd | upstream |
| `d3/LICENSE-d3-array` | d3-array 3.2.4 | 731 | 3e6849627f74ff73 | upstream |
| `d3/d3-color.min.js` | d3-color 3.1.0 | 10577 | a12639010163230b | upstream |
| `d3/LICENSE-d3-color` | d3-color 3.1.0 | 731 | faa682e3e430941f | upstream |
| `d3/d3-format.min.js` | d3-format 3.1.2 | 5304 | 6e6ab271cc152b3c | upstream |
| `d3/LICENSE-d3-format` | d3-format 3.1.2 | 731 | 2a6d2d5f32ba0b75 | upstream |
| `d3/d3-interpolate.min.js` | d3-interpolate 3.0.1 | 7863 | bfc321e4c3f3b3aa | upstream |
| `d3/LICENSE-d3-interpolate` | d3-interpolate 3.0.1 | 731 | e008c5e25a6be382 | upstream |
| `d3/d3-time.min.js` | d3-time 3.1.0 | 5994 | 0e67c6eed5832f4a | upstream |
| `d3/LICENSE-d3-time` | d3-time 3.1.0 | 731 | faa682e3e430941f | upstream |
| `d3/d3-time-format.min.js` | d3-time-format 4.1.0 | 9912 | ce7c943affe8cbb0 | upstream |
| `d3/LICENSE-d3-time-format` | d3-time-format 4.1.0 | 731 | e008c5e25a6be382 | upstream |
| `d3/d3-scale.min.js` | d3-scale 4.0.2 | 15728 | e76a84839ffba3b9 | upstream |
| `d3/LICENSE-d3-scale` | d3-scale 4.0.2 | 731 | e008c5e25a6be382 | upstream |
| `d3/d3-path.min.js` | d3-path 3.1.0 | 2433 | 28d70841c60f313c | upstream |
| `d3/LICENSE-d3-path` | d3-path 3.1.0 | 731 | a09b0d6d76e768fc | upstream |
| `d3/d3-shape.min.js` | d3-shape 3.2.0 | 30898 | 49236896e989f251 | upstream |
| `d3/LICENSE-d3-shape` | d3-shape 3.2.0 | 731 | faa682e3e430941f | upstream |
| `d3/d3-ease.min.js` | d3-ease 3.0.1 | 3173 | e60a1ed750a1ad13 | upstream |
| `d3/LICENSE-d3-ease` | d3-ease 3.0.1 | 1504 | b989d9085148d21f | upstream |
| `katex/katex.min.js` | katex 0.19.0 | 273023 | 7d147ff48c4ff315 | banner added |
| `katex/katex.min.css` | katex 0.19.0 | 24948 | d55188540cb04d96 | banner added |
| `katex/LICENSE` | katex 0.19.0 | 1107 | 766ccc1f306c885a | upstream |
| `katex/fonts/KaTeX_AMS-Regular.woff2` | katex 0.19.0 | 28076 | 0cdd387c9590a1a9 | upstream |
| `katex/fonts/KaTeX_Caligraphic-Bold.woff2` | katex 0.19.0 | 6912 | de7701e42cf1f4cf | upstream |
| `katex/fonts/KaTeX_Caligraphic-Regular.woff2` | katex 0.19.0 | 6908 | 5d53e70ad607c235 | upstream |
| `katex/fonts/KaTeX_Fraktur-Bold.woff2` | katex 0.19.0 | 11348 | 74444efd593c005e | upstream |
| `katex/fonts/KaTeX_Fraktur-Regular.woff2` | katex 0.19.0 | 11316 | 51814d270d06ff02 | upstream |
| `katex/fonts/KaTeX_Main-Bold.woff2` | katex 0.19.0 | 25324 | 0f60d1b897938ec9 | upstream |
| `katex/fonts/KaTeX_Main-BoldItalic.woff2` | katex 0.19.0 | 16780 | 99cd42a3c072d918 | upstream |
| `katex/fonts/KaTeX_Main-Italic.woff2` | katex 0.19.0 | 16988 | 97479ca6cce906ab | upstream |
| `katex/fonts/KaTeX_Main-Regular.woff2` | katex 0.19.0 | 26272 | c2342cd8b869e017 | upstream |
| `katex/fonts/KaTeX_Math-BoldItalic.woff2` | katex 0.19.0 | 16400 | dc47344dbb6cb5b6 | upstream |
| `katex/fonts/KaTeX_Math-Italic.woff2` | katex 0.19.0 | 16440 | 7af58c5ec8f132a2 | upstream |
| `katex/fonts/KaTeX_SansSerif-Bold.woff2` | katex 0.19.0 | 12216 | e99ae51144bf1232 | upstream |
| `katex/fonts/KaTeX_SansSerif-Italic.woff2` | katex 0.19.0 | 12028 | 00b26ac825e20950 | upstream |
| `katex/fonts/KaTeX_SansSerif-Regular.woff2` | katex 0.19.0 | 10344 | 68e8c73ef42afd3c | upstream |
| `katex/fonts/KaTeX_Script-Regular.woff2` | katex 0.19.0 | 9644 | 036d4e95149b69ff | upstream |
| `katex/fonts/KaTeX_Size1-Regular.woff2` | katex 0.19.0 | 5468 | 6b47c40166b6dbe2 | upstream |
| `katex/fonts/KaTeX_Size2-Regular.woff2` | katex 0.19.0 | 5208 | d04c54219f9eaec6 | upstream |
| `katex/fonts/KaTeX_Size3-Regular.woff2` | katex 0.19.0 | 3624 | 73d591271b160496 | upstream |
| `katex/fonts/KaTeX_Size4-Regular.woff2` | katex 0.19.0 | 4928 | a4af7d414440a1c1 | upstream |
| `katex/fonts/KaTeX_Typewriter-Regular.woff2` | katex 0.19.0 | 13568 | 71d517d67827787c | upstream |
| `d3/LICENSE-internmap` | internmap 2.0.3 | 726 | 9ea8903938dab5f1 | upstream |

### Bundled-code scan

Each dist file was searched for license banners beyond its own and for the names of its package's `dependencies` and `devDependencies`. Findings:

- d3-array `dist/d3-array.min.js`: internmap (internmap 2.0.3 (ISC) is inlined; license vendored)

### npm dependencies of the vendored packages

- d3-array depends on internmap 1 - 2: vendored
- d3-interpolate depends on d3-color 1 - 3: vendored
- d3-time depends on d3-array 2 - 3: vendored
- d3-time-format depends on d3-time 1 - 3: vendored
- d3-scale depends on d3-array 2.10.0 - 3: vendored
- d3-scale depends on d3-format 1 - 3: vendored
- d3-scale depends on d3-interpolate 1.2.0 - 3: vendored
- d3-scale depends on d3-time 2.1.1 - 3: vendored
- d3-scale depends on d3-time-format 2 - 4: vendored
- d3-shape depends on d3-path ^3.1.0: vendored
- katex depends on commander ^15.0.0: not shipped (KaTeX's command-line tool only)
