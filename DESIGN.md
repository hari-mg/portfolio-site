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
  # Dark: option A "graphite and sky" (round 3, Hari, 2026-12-19: "All as recommended"): a neutral graphite page and
  # paper-white text, like the light theme's white paper; sky stays the one colour (button, focus, ticks), and frames
  # are a quiet blue-grey mat. Was harbour navy (#0F1922 page, #1F3B54 sky) until round 3.
  dark:
    ground: "#121519"
    panel: "#191D22"
    paper: "#121519"
    ink: "#E5E8EB"
    soft: "#A8AFB5"
    line: "#80878E"
    rule: "#2C3136"
    sky: "#21303C"
    on-sky: "#E5E8EB"
    band: "#21303C"
    on-band: "#E5E8EB"
    rule-sky: "rgba(229, 232, 235, 0.22)"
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
  # Round 3 (Hari, 2026-12-19: "All as recommended"): one scale of six sizes, laptop 48 / 32 / 24 / 18 / 16 / 14 px,
  # phone 36 / 28 / 22 / 18 / 16 / 14; weights 650 titles, 600 labels, 500 small UI, 400 text; nothing heavier than
  # 650. Was 14 sizes from 14 to 68 px and weights to 700 (UI review, 2026-12-18).
  scale: { laptop: [48, 32, 24, 18, 16, 14], phone: [36, 28, 22, 18, 16, 14] }
  roles:
    title: { size: "3rem", phone: "2.25rem", weight: 650, lineHeight: 1.05, letterSpacing: "-0.025em", note: "the name on home, a sample's title, the 404 title" }
    section: { size: "2rem", phone: "1.75rem", weight: 650, lineHeight: 1.1, letterSpacing: "-0.02em", note: "home section headings" }
    heading: { size: "1.5rem", phone: "1.375rem", weight: 650, lineHeight: 1.2, note: "a sample page's section headings (under a 2 px ink rule), the chosen sample's title in the viewer, Next sample, the hire line" }
    lead: { size: "1.125rem", weight: 500, lineHeight: 1.45, note: "the role line (500), a sample's lede (400), the big ticked line (600), feature and list titles, How I work titles (600)" }
    body: { size: "1rem", weight: 400, lineHeight: 1.6, note: "text, links (500), the menu, the facts, the results table, the ticked line (500)" }
    small: { size: "0.875rem", note: "labels: Sample N, the In, Build, Out boxes, fact proofs, byline, table heads and Met, notes, the footer lines, On this page, the sample label band; the facts' lines on a phone (so each stays on one line)" }
rounded:
  all: 0
  note: "No circles either: the mockup's shared stylesheet carries round dots (.okmark, .steps) from other directions, unused on V's pages; the build drops unused rules"
spacing:
  unit: 4px
  steps: [4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64, 72, 96, 120]
  container: 1224px
  gutter: { laptop: 24px, phone: 20px }
  section-gap: { laptop: 96px, phone: 64px, note: "96 between sections on every page, 64 on a phone (round 3; was 120 on home and 56 on a sample page's phone view)" }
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
  samples-band: { background: "{colors.panel}", rules: "1px {colors.rule} above and below", width: "the full window", note: "round 3: the break between the intro screen and the samples screen" }
  viewer-tab: { thumbnail: "160px wide, 4:3, {colors.sky} frame", background: "{colors.ground} on the band", selectedBackground: "{colors.sky}", selectedBar: "4px {colors.ink} on the left edge (new, see Changes from the mockup)" }
  frame: { background: "{colors.sky}", padding: "10px; 8px in lists on a phone", ratio: "the frame always hugs its picture, with no sky beside or below it (build review, 2026-12-19). The viewer: height set by the screen (14 to 26 rem), width from it, the picture a 16:10 crop; the sample hero: width from the height the screen leaves (at most 544 px) times the picture's shape, written by the build into tokens.css, so it keeps its size before the picture arrives; lists: 16:10 with the picture centred where two columns line up, the picture's own shape on one column; elsewhere the picture's own shape", screenshot-margin: "each screenshot carries its own margin, made at import: trimmed to its content, then 3.5% of its longer side (at least 24 px) in its own edge colour, 2.75% (at least 20 px) on dark screens" }
  flow-boxes: { box: "1.5px {colors.line} border on {colors.ground}", build: "filled {colors.ink}, text {colors.ground}; in dark, {colors.sky} with an {colors.ink} outline and text, so the filled button stays the brightest thing", connector: "1.5px {colors.line} with a drawn arrow head" }
  section-rule: { rule: "2px {colors.ink} over each section heading of a sample page, the full width" }
  on-this-page: { place: "under a sample page's hero, between 1px {colors.rule} lines", links: "{typography.roles.small}, {colors.soft}, 500; hidden on a phone" }
  next-sample: { place: "the end of a sample page, under a 2px {colors.ink} rule", content: "Sample label, the next sample's title (wrapping round), All samples" }
  guarantee: { tick: "drawn L-shaped tick in {colors.tick}, before the line" }
  sample-label: { background: "{colors.ink}", textColor: "{colors.ground}", size: "{typography.roles.small}" }
  report-table: { background: "none (round 3; was {colors.panel} with the working column in {colors.paper})", head: "2px {colors.ink} rule under", figures: "tabular", note: "the table's note runs under the whole table, {typography.roles.small}, {colors.soft}" }
---

# DESIGN.md: hariharanmohan.com, direction V "The viewer"

## Overview

**Who judges it by eye, and in how long.** A client arriving from a freelance platform, comparing several freelancers in a minute or two; their engineer, reading only the proof; later a hiring manager reading for product judgment (site brief section 1). All three skim.

**What the first seconds must make them feel.** A builder whose record and work you can open and look into, like a well-made app: each fact opens to its proof, and the samples sit in a viewer with every live sample always in view (DIRECTIONS.md R6.8 drew six; the build handles one to eight).

**The idea in one line.** Calm, precise, app-like: sky and harbour navy on white, one typeface, square corners, nothing moves. The interface itself (the open fact, the viewer) is the proof of the UI and UX skill the brief makes a headline.

Source of truth for the look: the direction V mockup (home and sample page, both themes), kept with the working notes outside this repo (`site/design/v-viewer/`). This file records its tokens so the build and the token test read from one place. Code takes colours, fonts and radii only from this file (token test, SPEC section 8).

## Colours

| Token | Light | Dark | Used for | Contrast (light computed 2026-12-16, dark 2026-12-19) |
| --- | --- | --- | --- | --- |
| ground | #FFFFFF | #121519 | page | |
| ink | #0C1B2A | #E5E8EB | text, primary button (light), Build box | 17.42 / 14.89 on ground |
| soft | #3F5163 | #A8AFB5 | second text | 8.18 / 8.25 on ground; 7.38 / 7.63 on panel; 5.38 / 6.10 on sky |
| sky | #BBD5E9 | #21303C | picture frames, open fact, selected sample, Build box in dark | ink on sky 11.45 / 11.00 |
| panel | #EEF4F9 | #191D22 | the samples band on home (round 3) | soft 7.38 / 7.63, line 4.47 / 4.66 on panel; the band against the page 1.11 / 1.08 (its rules mark the edge) |
| band, on-band | #0C1B2A on #FFFFFF text | #21303C with #E5E8EB text | the sample label band | 17.42 / 11.00 (dark: the sky tone, so the band is never the brightest thing on a dark page; UI review 2026-12-18) |
| line | #5F7286 | #80878E | box borders, connectors | 4.96 / 5.03 on ground (meets 3:1 for graphics) |
| rule | #D3DDE6 | #2C3136 | dividers only (decorative) | 1.38 / 1.39: never the only sign of a state |
| accent (button) | #0C1B2A | #BBD5E9 | primary button | text on it 17.42 / 11.45 |
| focus | #0C1B2A | #BBD5E9 | focus ring | 17.42 / 12.04 on ground |

One accent pairing only: sky with harbour navy. No gradients, no shadows, no second accent colour. Status is never colour alone: "Met" is a word, the guarantee has a drawn tick, the open fact has a turned chevron.

## Typography

One family, **Onest** (variable, 400 to 800), self-hosted as a latin-subset woff2 with `font-display: swap` and a size-adjusted system fallback so text does not jump. The mockup loaded it from Google Fonts; the site serves it itself (no third-party request, no visitor IP sent to Google; judgment, SPEC section 6).

Sizes are set in rem so a visitor's larger browser text scales the whole page (basics layer D and J). Scale and weights: front matter, `typography.scale` and `typography.roles` (round 3: six sizes, nothing heavier than 650). Headings are tight (negative tracking on the three largest roles only); body text is 16 px at 1.6, at most 53ch a line in prose blocks (about 78 characters of running text: Onest's 1ch is its wide zero, so the earlier 62ch gave 83 to 92), lists, the misses, the text under a full-row picture and the Try it lines included; notes 52ch. A page title is larger than every section heading at every width.

## Layout

- Container 1224 px, gutters 24 px (20 px on a phone), sections 96 px apart (64 px on a phone; round 3), measured from a section's last line to the next heading (no trailing margin adds to it).
- **Home, round 3 (Hari, 2026-12-19: "All as recommended"; the intro centred at his word "more gap in the bottom than the top"):** the first screen is the intro alone, in the middle of the screen below the header, as much space above as below, measured by what the eye sees (the empty space between the header's last mark and the intro's first, and below its last; the header's box ends 28 px below its last mark, so the intro has 28 px more padding below; build review, 2026-12-19): name, role line, one line, "See the samples" and "How I work" on the left; the four facts on the right ("Builds" open on a laptop). The samples start on their own screen, in a band the full width of the window: heading, note and the list of samples on the left, the chosen sample on the right, reading title, links, picture (the hero's 16:10 crop, cut between lines at import), In, Build, Out, line and ticked line; the whole of it fits a laptop screen (checked at 1280 by 720 to 1536 by 864). The same viewer for any number of samples (one to eight). Below 1100 px the intro stacks and no longer fills the screen; below 900 px, and without script, every sample shows one under another.
- **Sample page:** title, lede, actions and guarantee on the left, the picture (no taller than the screen allows) with its In, Build, Out boxes on the right; "On this page" (not on a phone); then the problem, what it does (large rows with the picture capped at 560 by 480 px, the text beside it; then two-column lists, each picture centred in a 16:10 frame, full-row strips last), the results table, the misses folded into one row, what the demo leaves out, how it was tested, try it; then the next sample and all samples. A 2 px ink rule over each section heading, the full width.
- Square corners everywhere (radius 0). The only frames are the sky picture frames.

## Components

Front matter `components` holds the values. In words:

- **Fact list:** the browser's own `details` and `summary`, one open at a time (`name="facts"`), works with no script. Open row turns sky.
- **Viewer:** WAI-ARIA tabs, vertical (arrow keys, Home, End, wrap). Thumbnails are pictures, so their tiny text is not page text. From four samples on they are 120 px wide and the rows closer (change 19); from five on, 96 px wide with the number and title only (change 20); from six on, 72 px, and from seven closer rows (change 22).
- **In, Build, Out boxes:** three boxes joined by drawn arrows; Build is filled ink. Stacks vertically on a phone.
- **Guarantee line:** one short line after a drawn tick. On the home page this is the only result shown (D-63).
- **Report table:** pass mark, target, demo model, working model; no shading, figures in columns; one card per mark below 760 px; the note runs under the table. With no target on any mark there is no Target column. A sample can bring its own last line for the table and its own words over the misses, where the usual ones would be wrong (change 21).
- **Film:** the browser's own player, 16:9, on the band colour until its cover shows; nothing of it loads before it is played; a small note under it gives its length and what it is.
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
| 14 | UI review, step 2 (2026-12-18; tiles replaced by the viewer in change 15; Hari: "Yes, build step 2"; mockups `review-shots/step2-mock/`; critique F1 to F4, F8, F9): with one to three samples the home first screen shows the samples as tiles beside the intro (the viewer stays for four and up); name 54 px; "How I work" the one filled button; menu "Samples"; the facts lose "Builds"; sample pages put what it does before the results, fold the misses into one row with their count, section headings 34 px, sections 96 px apart | The first screen showed no work, and a sample page showed five screens of results before saying what the sample does; a two-tab viewer left a portrait picture half empty |
| 15 | Design round 3 (2026-12-19; Hari: "All as recommended" on the proposal page; audits in `research/2026-12-19-audit-*.md`): the home's intro alone on the first screen, centred; the samples in the viewer on their own screen in a full-width band, for any number of samples (replaces change 14's tiles); every screenshot trimmed and matted in its own edge colour at import, the home picture a 16:10 crop cut between lines; case study lists in two columns of 16:10 frames with each picture centred, full-row strips last, feature pictures capped, a rule over each section heading, "On this page", "Next sample", a plain results table; dark option A; one six-size type scale, weights to 650; the browser icon an ink H on a sky square; the theme switch set apart by a thin rule. After the build review (2026-12-19): every frame hugs its picture, two screenshots that ended part-way through a line cut at import, list pictures at full width on one column, hyphenated titles kept whole | Hari: the samples started three quarters down a laptop screen with no break; text in the screenshots ran to their edges; type too big and heavy; the case study layout looked weird; the dark theme could be better; the HM icon did not look good |
| 16 | A sample may supply its own hero and 16:10 home picture (`use` in its `shots.json`): both show as made, and the home list's small picture is then the home picture. A picture more than 1.15 times as tall as wide shows narrow and whole (before: 1.3), and a near-square featured picture is cut at import to fit its row | Sample 2's retaken pictures (2026-12-22): the browser was trimming its step list and lead card at the 480 px cap |
| 17 | A picture of something that carries on below its cut (sample 1's page panel) keeps no margin at the bottom, so its side lines run to the edge (`open_end` in the sample's words file) | Sample 1's retaken pictures (2026-12-22): the panel's side lines stopped in mid-air above a white margin |
| 18 | Sample 4 (2026-12-25): "How it’s built" stands beside the problem in two equal columns, 40 px apart, one under the other at 900 px and below; names at weight 600, facts in the soft ink. A result with no target shows neither Met nor Not met. On a phone the In, Build, Out arrows stand under the boxes on every sample page (they stood beside them) | All four test clients with an MCP server job asked how sample 4 was built; the right half beside the problem was empty; the arrows were a fault found on all three pages |
| 19 | Sample 5 (2026-12-25): a sample may have a film, "Watch it work", in its own section under "On this page", as wide as the page and no taller than the screen leaves, in the browser's own player with captions to turn on; it prints as nothing. A results table where no mark had a target drops the Target column. On a tablet (560 to 900 px) a phone-shaped picture in the one-column list is 512 px high with its frame round it. From four listed samples on, the home list has 120 px pictures and closer rows | The film was asked for with the page. A column saying "None set" seven times told the reader nothing. At the column's width a phone picture was two tablet screens tall. The home list with four samples ran 20 px past a 1440 by 790 screen |
| 20 | Five samples (2026-12-26; Hari: "A, titles only", chosen on a private page beside the list as it was and a list with every line kept): from five listed samples on, each row of the home list shows a 96 px picture, the number and the title; the ticked line shows only beside the list, with the chosen sample. Five rows are 675 px with the heading. Six would need 84 px pictures (710 px, measured in a scratch copy); a seventh needs a new design | With every ticked line kept the list was 775 px, 55 more than a 1280 by 720 screen and 7 more than 1366 by 768, so the fifth sample was cut off |
| 21 | Six samples (2026-12-28): from six listed samples on, the home list's pictures are 84 px wide, so all six rows fit a 1280 by 720 screen (measured before, change 20). Sample 6 brings its own last line for the results table and its own words over the misses | Six rows with 96 px pictures run past a 1280 by 720 screen; sample 6's saved examples were read by its working models and its demo models are only for the live reading, so "the demo model runs the free public demo" would be wrong there; its record lists every miss of the working pair and only the sure ones of the demo pair |
| 22 | A live product beside the samples (Agam, 2026-12-28, D-69): from six rows on, the home list's pictures are 72 px wide (84 px until then); from seven, rows have 5 px above and below and the band 48 px above its heading, so six rows end at 685 px and seven at 690 px on a 1280 by 720 screen. An eighth row needs a new design. On its page: the label band has a second line; three choices stand in three columns (one below 900 px) under a thin rule, because the section heading above already has the ink rule; a two-part phone picture stands side by side, one under the other on a phone; whole app screens keep their own margins and are not matted | The note under the heading is a line longer, which pushed six rows with 84 px pictures to 735 px and seven to 815 px; two ink rules 60 px apart read as a mistake |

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

The pairing of sky #BBD5E9 with harbour navy #0C1B2A (with the graphite #121519 / #21303C dark theme); Onest as the main face; the opening fact list; the thumbnail viewer of samples.

Already taken by others (do not borrow here): sample 1's lamp yellow #FFD43B, soot #1F1B16, Zilla Slab and Libre Franklin (The Counter); Agam's style D.
