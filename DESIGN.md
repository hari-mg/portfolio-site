---
version: alpha
name: The viewer (hariharanmohan.com)
description: Direction V from round 6 (reference, apple.com's product gallery). A builder whose record and work you can open and look into, like a well-made app. Sky and harbour navy on white, Onest, square corners, no motion. Picked by Hari on 2026-12-15 ("I prefer V / You can check for the content and make necessary updates as we go").
colors:
  light:
    ground: "#FFFFFF"
    panel: "#EEF4F9"
    paper: "#FFFFFF"
    ink: "#0C1B2A"
    soft: "#3F5163"
    line: "#5F7286"
    rule: "#D3DDE6"
    sky: "#BBD5E9"
    on-sky: "#0C1B2A"
    band: "#0C1B2A"
    on-band: "#FFFFFF"
    rule-sky: "rgba(12, 27, 42, 0.22)"
    accent: "#0C1B2A"
    on-accent: "#FFFFFF"
    focus: "#0C1B2A"
    tick: "#0C1B2A"
  dark:
    ground: "#0F1922"
    panel: "#16232F"
    paper: "#0F1922"
    ink: "#E8EEF3"
    soft: "#A7B6C4"
    line: "#7F91A2"
    rule: "#2A3947"
    sky: "#1F3B54"
    on-sky: "#E8EEF3"
    band: "#1F3B54"
    on-band: "#E8EEF3"
    rule-sky: "rgba(232, 238, 243, 0.22)"
    accent: "#BBD5E9"
    on-accent: "#0C1B2A"
    focus: "#BBD5E9"
    tick: "#BBD5E9"
typography:
  family:
    fontFamily: '"Onest", "Onest fallback", system-ui, sans-serif'
    # Shown for the moment before Onest arrives: Arial resized to Onest's measurements, so text does not move when
    # Onest replaces it (measured in Chromium 2026-12-16 over a paragraph at each weight: regular Onest is 4.99% wider
    # than Arial, bold Onest 1.24% wider than Arial Bold). Weights up to 549 use the first face, 550 and up the second.
    fallback:
      - { local: "Arial", weight: "100 549", sizeAdjust: "104.99%", ascentOverride: "92.39%", descentOverride: "28.57%", lineGapOverride: "0%" }
      - { local: "Arial Bold", weight: "550 900", sizeAdjust: "101.24%", ascentOverride: "95.81%", descentOverride: "29.63%", lineGapOverride: "0%" }
    weights: "400 to 800 (one variable file, self-hosted woff2, latin subset)"
    licence: "SIL Open Font License (github.com/google/fonts, ofl/onest, read 2026-12-16)"
  roles:
    name-home: { size: "clamp(2.5rem, 3.75vw, 3.375rem)", laptop: "3.375rem at 1440", phone: "2.5rem", weight: 700, lineHeight: 1, letterSpacing: "-0.035em", note: "was clamp(3.5rem, 6.6vw, 6.25rem) until step 2 (2026-12-18): the work leads the first screen, not the name" }
    title-sample: { size: "clamp(2.75rem, 4.8vw, 4.25rem)", weight: 700, lineHeight: 1.02, letterSpacing: "-0.02em" }
    section: { size: "clamp(2.5rem, 4.2vw, 3.375rem)", phone: "2.5rem", weight: 700, lineHeight: 1, letterSpacing: "-0.035em" }
    panel-title: { size: "2.125rem", phone: "1.5rem", weight: 700, lineHeight: 1.1, letterSpacing: "-0.025em" }
    section-sample: { size: "2.125rem", phone: "1.75rem", weight: 700, lineHeight: 1, letterSpacing: "-0.025em", note: "section headings on a sample page, so the sample title stays the one big line (step 2)" }
    tiles-heading: { size: "1.375rem", weight: 700, lineHeight: 1.25, note: "the samples heading above the home tiles (step 2)" }
    tile-title: { size: "1.375rem", weight: 650, lineHeight: 1.25 }
    role-line: { size: "1.375rem", phone: "1.1875rem", weight: 500, lineHeight: 1.35 }
    lead: { size: "1.25rem", phone: "1.0625rem", weight: 400, lineHeight: 1.55 }
    sub: { size: "1.3125rem", phone: "1.1875rem", weight: 400 }
    body: { size: "1.125rem", phone: "1.0625rem", weight: 400, lineHeight: 1.6 }
    h3: { size: "1.3125rem", weight: 700, lineHeight: 1.3 }
    guarantee: { size: "1.03125rem", big: "1.375rem", weight: 600, lineHeight: 1.35 }
    fact: { size: "1.0625rem", phone: "0.96875rem", lineHeight: 1.4 }
    box: { size: "0.96875rem", weight: 500, lineHeight: 1.2 }
    small: { size: "0.9375rem" }
    detail: { size: "1rem", note: "fact proofs, byline, report table" }
    item-title: { size: "1.1875rem", weight: 650, note: "header name (700), feature titles in lists" }
    number: { size: "1.625rem", weight: 700, lineHeight: 1 }
    smallest: { size: "0.875rem", note: "nothing on the site is smaller (the mockup's 13 px labels move up to 14 px)" }
rounded:
  all: 0
  note: "No circles either: the mockup's shared stylesheet carries round dots (.okmark, .steps) from other directions, unused on V's pages; the build drops unused rules"
spacing:
  unit: 4px
  steps: [4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64, 72, 96, 120]
  container: 1224px
  gutter: { laptop: 24px, phone: 20px }
  section-gap: { laptop: 120px, phone: 64px, sample-laptop: 96px, sample-phone: 56px, note: "120 between the big parts of the home page; 96 between sections of a sample page (step 2)" }
breakpoints:
  phone: "up to 560px"
  report-cards: "up to 760px"
  viewer-stacks: "up to 900px"
  hero-stacks: "up to 1100px"
motion:
  stance: none
  note: "No animation anywhere; prefers-reduced-motion is honoured anyway. State changes (a fact opening, a sample chosen) are instant."
components:
  button-primary: { backgroundColor: "{colors.accent}", textColor: "{colors.on-accent}", rounded: 0, minHeight: 48px, small: 44px, padding: "0 24px", weight: 600, pressed: "background {colors.soft}" }
  text-link: { weight: 600, underlineOffset: 5px, underlineThickness: 1.5px, minHeight: 44px }
  focus-ring: { outline: "3px solid {colors.focus}", offset: 3px }
  fact-list: { topRule: "2px {colors.ink}", rowRule: "1px {colors.rule}", openBackground: "{colors.sky}", openText: "{colors.on-sky}", indicator: "chevron, 2px stroke, turns when open" }
  tile: { frame: "{colors.sky}, square, 16px padding, picture whole; 4:3 frame with the picture's own height on a phone", columns: "side by side, one row per part (subgrid) so titles, lines and links align", picture: "links to the case study, out of the Tab order (the title is the link)" }
  viewer-tab: { thumbnail: "160px wide, 4:3, {colors.sky} frame", selectedBackground: "{colors.sky}", selectedBar: "4px {colors.ink} on the left edge (new, see Changes from the mockup)" }
  frame: { background: "{colors.sky}", padding: "12px; 20px in the viewer on a laptop; 8px around the small pictures in feature lists", ratio: "16:10 in the viewer, 4:3 elsewhere" }
  flow-boxes: { box: "1.5px {colors.line} border on {colors.ground}", build: "filled {colors.ink}, text {colors.ground}", connector: "1.5px {colors.line} with a drawn arrow head" }
  guarantee: { tick: "drawn L-shaped tick in {colors.tick}, before the line" }
  sample-label: { background: "{colors.ink}", textColor: "{colors.ground}", size: "{typography.roles.small}" }
  report-table: { background: "{colors.panel}", workingColumn: "{colors.paper}", improvementLine: "under the working-model column, 2px {colors.ink} rule above" }
---

# DESIGN.md: hariharanmohan.com, direction V "The viewer"

## Overview

**Who judges it by eye, and in how long.** A client arriving from a freelance platform, comparing several freelancers in a minute or two; their engineer, reading only the proof; later a hiring manager reading for product judgment (site brief section 1). All three skim.

**What the first seconds must make them feel.** A builder whose record and work you can open and look into, like a well-made app: each fact opens to its proof, and the samples sit in a viewer with every live sample always in view (DIRECTIONS.md R6.8 drew six; the build handles one to eight).

**The idea in one line.** Calm, precise, app-like: sky and harbour navy on white, one typeface, square corners, nothing moves. The interface itself (the open fact, the viewer) is the proof of the UI and UX skill the brief makes a headline.

Source of truth for the look: the direction V mockup (home and sample page, both themes), kept with the working notes outside this repo (`site/design/v-viewer/`). This file records its tokens so the build and the token test read from one place. Code takes colours, fonts and radii only from this file (token test, SPEC section 8).

## Colours

| Token | Light | Dark | Used for | Contrast (computed 2026-12-16) |
| --- | --- | --- | --- | --- |
| ground | #FFFFFF | #0F1922 | page | |
| ink | #0C1B2A | #E8EEF3 | text, primary button (light), Build box | 17.42 / 15.18 on ground |
| soft | #3F5163 | #A7B6C4 | second text | 8.18 / 8.57 on ground; 7.38 / 7.70 on panel; 5.38 / 5.59 on sky |
| sky | #BBD5E9 | #1F3B54 | picture frames, open fact, selected sample | ink on sky 11.45 / 9.91 |
| panel | #EEF4F9 | #16232F | report table | |
| band, on-band | #0C1B2A on #FFFFFF text | #1F3B54 with #E8EEF3 text | the sample label band | 17.42 / 9.91 (dark: the sky tone, so the band is no longer the brightest thing on a dark page; UI review 2026-12-18) |
| line | #5F7286 | #7F91A2 | box borders, connectors | 4.96 / 5.48 on ground (meets 3:1 for graphics) |
| rule | #D3DDE6 | #2A3947 | dividers only (decorative) | 1.38 / 1.50: never the only sign of a state |
| accent (button) | #0C1B2A | #BBD5E9 | primary button | text on it 17.42 / 11.45 |
| focus | #0C1B2A | #BBD5E9 | focus ring | 17.42 / 11.68 on ground |

One accent pairing only: sky with harbour navy. No gradients, no shadows, no second accent colour. Status is never colour alone: "Met" is a word, the guarantee has a drawn tick, the open fact has a turned chevron.

## Typography

One family, **Onest** (variable, 400 to 800), self-hosted as a latin-subset woff2 with `font-display: swap` and a size-adjusted system fallback so text does not jump. The mockup loaded it from Google Fonts; the site serves it itself (no third-party request, no visitor IP sent to Google; judgment, SPEC section 6).

Sizes are set in rem so a visitor's larger browser text scales the whole page (basics layer D and J). Scale and weights: front matter, `typography.roles`. Headings are tight (negative tracking on the three largest roles only); body text is 18 px at 1.6, at most 53ch a line in prose blocks (about 78 characters of running text: Onest's 1ch is its wide zero, so the earlier 62ch gave 83 to 92), lists, the misses, the text under a full-row picture and the Try it lines included; notes 52ch. A page title is larger than every section heading at every width (sample and 404 titles at least 2.75rem; section headings shrink to 2.5rem between phone and laptop).

## Layout

- Container 1224 px, gutters 24 px (20 px on a phone), home sections 120 px apart on a laptop and 64 px on a phone (sample-page sections 96 and 56, step 2), measured from a section's last line to the next heading (no trailing margin adds to it).
- **Home first screen, one to three samples (step 2, 2026-12-18):** two columns (5 to 7): name, role line, one line, the one filled button and three closed facts on the left; on the right the samples heading, one tile per sample side by side (two or three across; a single sample's tile puts its words beside its picture), and the note. The intro line is 18 px here. Stacks below 1100 px in reading order: intro, tiles, facts, with 4:3 tile frames on a tablet. The hero no longer fills the screen. The misses fold on screen and print in full.
- **Home first screen, four samples or more:** two columns (5 to 6): name, role line, one line and the two actions on the left; the four facts as an opening list on the right; the viewer section below. Stacks below 1100 px. On a phone (560 px and below; the mockup's script used 600 px, aligned here) the facts start closed.
- **The viewer (four samples or more):** a list of every live sample (thumbnail, number, title, guarantee) beside the chosen sample at large size (5 to 7). Below 900 px, and without script, every sample shows one under another with its own picture. Below four samples the home shows tiles instead (change 14).
- **Sample page:** title, lede, actions and guarantee on the left, the picture with its In, Build, Out boxes on the right; then the problem, what it does, the report with the misses folded into one closed row, what the demo leaves out, how it was tested, try it (order changed in step 2, 2026-12-18).
- Square corners everywhere (radius 0). The only frames are the sky picture frames.

## Components

Front matter `components` holds the values. In words:

- **Fact list:** the browser's own `details` and `summary`, one open at a time (`name="facts"`), works with no script. Open row turns sky.
- **Viewer:** WAI-ARIA tabs, vertical (arrow keys, Home, End, wrap). Thumbnails are pictures, so their tiny text is not page text.
- **In, Build, Out boxes:** three boxes joined by drawn arrows; Build is filled ink. Stacks vertically on a phone.
- **Guarantee line:** one short line after a drawn tick. On the home page this is the only result shown (D-63).
- **Report table:** pass mark, target, demo model, working model; one card per mark below 760 px; the improvement line sits under the working-model column.
- **Sample label:** an ink band at the top of every sample page: "Sample project with made-up data. <Company> is not a real company."

## Changes from the mockup (build, judgment; listed for Hari in each report)

| # | Change | Why |
| --- | --- | --- |
| 1 | Selected sample in the viewer gets a 4 px ink bar on its left edge as well as the sky fill | Sky on white is 1.5:1; a selected state needs a 3:1 sign that is not colour alone (WCAG 2.2, 1.4.1 and 1.4.11) |
| 2 | Onest self-hosted; sizes in rem | Speed and privacy; text scales with the visitor's setting |
| 3 | Smallest text 14 px (mockup had 13 px list labels) | Readability on a phone |
| 4 | The `?theme=` switch of the mockup is replaced by the agreed theme behaviour: follow the device, with a header switch (Auto, Light, Dark; "Auto" was "System" until 2026-12-18) remembered on the device (Hari, 2026-12-16, INTERVIEW batch 3) | The mockup's switch was a review tool |
| 5 | On a sample page the header's "Try the demo" is a text link, not a second filled button | One filled button per screen (the hero's) |
| 6 | The phone breakpoint for closing the facts is 560 px, as in the CSS (the mockup's script used 600 px) | One breakpoint set |
| 7 | Every feature on a sample page shows its picture: the large rows as in the mockup, and the shorter list items with a small sky-framed picture above the title (the mockup's list had none) | D-59: each built and tested feature has a screenshot or a moment in the video |
| 8 | The theme switch is three words, "Auto Light Dark", at the right of the header in the menu's size, with no box: the current word in ink, weight 600, underlined 2 px; the others in soft, underlined on hover. Each word is a button (44 px tall and wide) in a group named "Theme", the current one pressed. On a phone it sits beside the name, with the menu on the line below; hidden without script, when the page simply follows the device. Changed 2026-12-18 (Hari: "Yes, option B"; pictures in `review-shots/theme-options/`) from a boxed select, which the UI review found looked like a form field and outweighed the menu | Words only (batch 3); the state shows without opening anything; one tap changes it |
| 9 | The home viewer shows each sample's real screenshot whole, centred on the sky frame (the frame keeps its 16:10 shape on a laptop, 4:3 on a phone, so panels do not jump); the mockup's drawn pictures were cropped to fill it. The small list thumbnails still crop | Batch 2: a real screenshot cropped to 4:3 cut off a source card in sample 1's picture; a client should see the whole screen |
| 10 | In a sample page's feature lists, a screenshot at least four times as wide as tall (a sheet row, an alert strip) takes a full row instead of a third (narrow ones pack together around it, so no row is left with gaps), so its text stays at half size or more at 1440; on a phone it still fits the screen width | Batch 2: sample 2's sheet, spam, Slack and nudge strips showed at under a quarter of their size and could not be read |
| 11 | Before Onest arrives, text shows in Arial resized to Onest's measurements ("Onest fallback"), so nothing moves when Onest replaces it; pictures keep the space of their own shape before they load, so nothing below them moves either (a near-square picture capped by its frame's height sits centred in the frame) | Batch 3: on a slow network sample 1's page jumped as its first picture and the font arrived (layout shift 0.082 at 1440) |
| 12 | In the shorter feature lists, the pictures, titles and texts of one row share row lines, so titles line up (pictures sit on the title line); a full-row picture spans the whole row. In the home viewer the panels share one cell, so choosing another sample does not move the page below. Hyphenated words in headings stay whole when they fit ("Lead-to-CRM"). Print uses the light colours, drops the header and footer, and prints the sample label as ink text under an ink rule | Batch 3 fresh design review: titles in one row started up to 106 px apart, the page below the viewer moved 12 px, "Lead-to- / CRM" broke on a phone, the label printed grey at about 2.2:1 and the dark theme printed pale text |
| 13 | UI review, step 1 (2026-12-18; `research/2026-12-18-design-critique.md` F6, F7, F10, F11, F13): "Not met" in ink, weight 650 (Met stays soft, 500); in "Not in this demo" items the benefit line is ink and the limit line soft, led by a bold ink "Not in this demo:"; the sample label band uses `band` (navy in light, the sky tone in dark); the In, Build, Out boxes share one height with their text centred; the misses list is indented 2.25em so two-digit numbers stay inside the section edge | The eye reads the result and the benefit first; the label band no longer outshines a dark page |
| 14 | UI review, step 2 (2026-12-18; Hari: "Yes, build step 2"; mockups `review-shots/step2-mock/`; critique F1 to F4, F8, F9): with one to three samples the home first screen shows the samples as tiles beside the intro (the viewer stays for four and up); name 54 px; "How I work" the one filled button; menu "Samples"; the facts lose "Builds"; sample pages put what it does before the results, fold the misses into one row with their count, section headings 34 px, sections 96 px apart | The first screen showed no work, and a sample page showed five screens of results before saying what the sample does; a two-tab viewer left a portrait picture half empty |

## Do's and Don'ts

| Do | Don't |
| --- | --- |
| Keep sky and navy as the only colour pair | Add a second accent, a gradient, a glow or a shadow |
| Keep corners square | Round cards or buttons |
| Let the interface prove the skill: facts that open, a viewer that works by keyboard | Add motion, parallax, counters that animate, scroll effects |
| Show each sample's own screens in the sky frame | Restyle a sample's screenshots in the site's colours |
| Use words for every state ("Met", "Not in this demo") | Use colour alone, icons alone, or score fractions on the home page |
| One filled button in view at a time | Two filled buttons on one screen |

## Taken by this site (no sample or later project may reuse)

The pairing of sky #BBD5E9 with harbour navy #0C1B2A (with the #0F1922 / #1F3B54 dark theme); Onest as the main face; the opening fact list; the thumbnail viewer of samples.

Already taken by others (do not borrow here): sample 1's lamp yellow #FFD43B, soot #1F1B16, Zilla Slab and Libre Franklin (The Counter); Agam's style D.
