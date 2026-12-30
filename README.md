# alanxiong.dev

Personal site structure for Alan Xiong. Clean layout, an interactive dot field that spells out each page title, and pages ready for content.

## Commands

```sh
npm install
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Pages

- `/` Home
- `/work` Work
- `/notes` Notes
- `/about` About

Edit site labels in `src/consts.ts`. Visual system lives in `src/styles/global.css`.

- `src/scripts/field.ts`: background dots and dot titles. Add `data-dots` to an `<h1>` to have it drawn, and `data-quiet` to anything the background should clear.
- `src/scripts/panels.ts`: programs for the `DotPanel` placeholders (`life`, `waves`, `torus`, `rule`, `planet`).
