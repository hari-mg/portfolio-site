# hariharanmohan.com

The code of Hariharan Mohan's portfolio site: a home page and one page per sample project. The samples are mock
projects with made-up data, built to show how he works.

- Built with [Eleventy](https://www.11ty.dev/) into plain HTML, one small script (under 3 KB), no client framework.
- Each sample's page is made from its record (`content/samples/<slug>/sample.json`), checked against
  `schema/sample.schema.json`, imported from the sample's own repository by `scripts/import.ts`.
- Tests: unit tests (`node --test test/`), page checks (`scripts/check.ts`: no contact details, results shown only
  when true at 100%, every feature with a picture, links that resolve, the security headers), and browser tests with
  Playwright and axe (`e2e/`: six widths, two themes, keyboard, 200% text, print, no script, the security policy).
- Served as static files by Cloudflare, with one small script that lets a viewer skip in a film (`hosting/films.ts`).
  The look and its tokens: `DESIGN.md`.

Tested on Node 26 (it runs the TypeScript files directly, with no build step for them).

```
npm ci
PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium webkit
npm run all
```

This is a copy of the working repository without its history or working notes.

## Licence

No licence is granted. All rights reserved: Hariharan Mohan holds the copyright in the code, the words, the sample
records, the pictures and the design. You are welcome to read the code and run it on your own machine to see how the
site is built and tested; please don't reuse or republish any of it. The Onest font is not covered by this: it is
under the SIL Open Font License (`src/assets/fonts/OFL.txt`).
