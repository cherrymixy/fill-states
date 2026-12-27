# fill-states

[한국어](README.ko.md)

**A Claude Code skill that finds the states missing from your Figma screens, draws them in the same style, and turns the result into a prototype you can click through.**

![Demo: give it a link, see the missing states drawn, then click through the prototype](docs/images/demo.gif)

*The prototype is a real recording. The command and Figma scenes are a shortened re-creation using the screens the skill actually drew.*

![One existing screen, and the empty, loading, error and no-results states made from it](docs/images/before-after-en.png)

- Your original screens are never edited. Only clones are changed.
- It only uses colors and text styles already in your file.
- Nothing is drawn in Figma until you choose what to make. The one exception is when you name the states up front.

## Token comparison

The task: draw the empty, loading and error states for one list screen.

| Method | Total tokens | Time | Cost |
| --- | --- | --- | --- |
| Just asking, no skill (median of 3 runs) | 1,181,166 | 126 s | $1.90 |
| balise-ui-states (1 run) | 1,179,556 | 145 s | $1.98 |
| **fill-states** (median of 3 runs) | **436,262** | **106 s** | **$1.18** |

Compared with no skill, it used 63% fewer total tokens and cost 38% less. Output tokens were 19% higher. These numbers come from one screen in one file, so yours may differ. Conditions and raw numbers are in [benchmark/results.md](benchmark/results.md) (in Korean).

## Install

You need [Claude Code](https://claude.com/claude-code), a connected Figma MCP server, and [Node.js](https://nodejs.org) for building the prototype.

Paste this into your terminal:

```bash
git clone https://github.com/cherrymixy/fill-states.git
mkdir -p ~/.claude/skills
cp -R fill-states/skills/fill-states ~/.claude/skills/
```

Open a new Claude Code session and type `/fill-states`. If you see a one-line usage example, it works.

## Usage

You need edit access to the Figma file. Try it on a duplicate first.

**Find every missing state**

```
/fill-states [Figma link]
```

A link to one screen covers that screen and the ones that belong to it. Any other link covers the whole page. You get a list of missing states with suggested copy. Say which ones to drop or reword, then "make them all".

**When you already know which states you want** (uses the fewest tokens)

```
/fill-states [screen link] empty, loading, error
```

Then just keep talking to it:

1. Check the new screens in the yellow section in Figma. Edit them yourself or ask for changes.
2. Say "looks good, build it". You get a table of which button goes where. Confirm it.
3. Open `index.html` in the `prototype/` folder and click through it using the buttons in your own design. Errors you can't reach in normal use open from a small button in the corner.

If you changed the Figma file, add `--refresh` after the link so it reads the file again.

## What it covers

| Element | States |
| --- | --- |
| Lists | Empty, loading, error |
| Forms | Invalid input, save failed, discard confirmation |
| Search and filters | Results, no results |
| Destructive actions | Confirmation, failure |
| Slow actions | In progress, failed, done |

## Limits

- It has only been tested on one web design file, in Korean. Other files and mobile screens are untested.
- The skill's own instructions are written in Korean. It replies in the language you use, and names the Figma section and the prototype's "Show errors" button in English when the design has no Korean text. The notes it saves in `.fill-states/` and some layer names stay Korean.
- It can't draw in view-only files. Duplicate the file to your drafts first.
- If your file has nothing to model a state on, such as a dialog or an error message, it skips that state and tells you.
- Dark mode screens are only made when you ask.
- The prototype is for checking a design before development. It has no real data and is not responsive.
- Photos may appear blank in the prototype.

## Adding an element

The states and copy for each element are plain-language files in [`skills/fill-states/parts/`](skills/fill-states/parts), currently in Korean. You don't need to code: open an issue, choose "New element", and describe what the element looks like and which states it needs. English and Korean are both fine.

To edit it yourself, copy `parts/list.md`, fill it in the same order, and add the file name to the element list in `SKILL.md`.

## License

[MIT](LICENSE)

The Keepit screen designs shown in the images (`docs/images/`, `benchmark/`) are not covered by the MIT license. Copyright belongs to cherrymixy, and they may not be used without permission.
