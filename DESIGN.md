---
name: The Math Behind DOOM
description: A rendering article set inside a hellscape and a battered tech HUD.
colors:
  title-ember: '#ff6854'
  action-red: '#a42730'
  action-red-hover: '#bc353b'
  signal-coral: '#ff7867'
  instrument-amber: '#f4ba70'
  geometry-teal: '#83c8b8'
  charcoal: '#191516'
  chapter-charcoal: '#20191a'
  screen-black: '#171416'
  housing-steel: '#282021'
  seam: '#524340'
  bone: '#f4e9d7'
  warm-muted: '#bdaba3'
  action-bone: '#fff4e7'
  action-steel: '#241b1c'
  action-steel-hover: '#483134'
  rail-steel: '#261f20'
  rail-current: '#552526'
  disclosure-steel: '#292223'
typography:
  display:
    fontFamily: 'Barlow Condensed, Arial Narrow, sans-serif'
    fontSize: 'clamp(6rem, 13.3vw, 12.9rem)'
    fontWeight: 800
    lineHeight: 0.86
    letterSpacing: '-0.02em'
  headline:
    fontFamily: 'Barlow Condensed, Arial Narrow, sans-serif'
    fontSize: 'clamp(2.55rem, 4.65vw, 4.65rem)'
    fontWeight: 800
    lineHeight: 0.94
  body:
    fontFamily: 'IBM Plex Sans, sans-serif'
    fontSize: 'clamp(1.025rem, 1.25vw, 1.15rem)'
    lineHeight: 1.72
  label:
    fontFamily: 'IBM Plex Mono, ui-monospace, SFMono-Regular, monospace'
    fontSize: '0.76rem'
    fontWeight: 600
    lineHeight: 1.3
  chapter-link:
    fontFamily: 'Barlow Condensed, Arial Narrow, sans-serif'
    fontSize: '1rem'
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: '0.055em'
spacing:
  gutter: 'clamp(1rem, 3.5vw, 3.5rem)'
  chapter-gap: 'clamp(1.5rem, 4.5vw, 4.8rem)'
  chapter-inset: 'clamp(3rem, 6vw, 6.25rem)'
  lab-inset: 'clamp(0.5rem, 1.2vw, 0.85rem)'
components:
  hero-primary:
    backgroundColor: '{colors.action-red}'
    textColor: '{colors.action-bone}'
    padding: '0.65rem 0.85rem'
  hero-primary-hover:
    backgroundColor: '{colors.action-red-hover}'
  hero-secondary:
    backgroundColor: '{colors.action-steel}'
    textColor: '{colors.bone}'
    padding: '0.65rem 0.85rem'
  hero-secondary-hover:
    backgroundColor: '{colors.action-steel-hover}'
  chapter-link:
    backgroundColor: '{colors.rail-steel}'
    textColor: '{colors.bone}'
    typography: '{typography.chapter-link}'
    padding: '0.58rem 0.78rem'
  chapter-link-current:
    backgroundColor: '{colors.rail-current}'
  diagram-housing:
    backgroundColor: '{colors.housing-steel}'
    textColor: '{colors.bone}'
    padding: '{spacing.lab-inset}'
  ray-disclosure:
    backgroundColor: '{colors.disclosure-steel}'
    textColor: '{colors.bone}'
    padding: '0.65rem 0.85rem'
---

# Design System: The Math Behind DOOM

## Overview

**Creative North Star: "An infernal field terminal"**

A pixel-art basin gives way to a continuous chapter rail, charcoal reading surfaces, and working instruments. The game uses a widescreen DOS-style presentation with a separate gray stone status bar.

This system applies to _The Math Behind DOOM_, its diagrams, and its playable renderer. The blog theme outside the article is independent.
The homepage's desktop styling is documented in the [ModernPunk desktop brief](.impeccable/surfaces/src-pages-index-astro.md).

## Colors

- **Ember and coral** mark the title, primary actions, chapter numbers, and active chapter. Coral also marks alerts in the game HUD.
- **Instrument amber** marks equations, lab readouts, and figure labels. **Geometry teal** marks selected rays, the front side of the BSP split, and focus outside the game console.
- **Bone and muted clay** keep prose and supporting labels readable against matte charcoal. Steel surrounds the darker inset screens.

## Typography

Set the title and chapter headings in uppercase Barlow Condensed (800). Use inherited IBM Plex Sans for prose, and monospace with tabular numbers for chapter indexes, equations, and readouts. The game uses original bitmap glyphs for live counters. Reserve the two-step extruded shadow for the article title mark.

## Layout

The hero and chapter content share a 100rem maximum width and fluid gutters. On wide screens, the hero title sits over the dark left edge of the artwork, with lava brightest at the right. Chapter text sits beside a sticky diagram. At 880px, chapters stack and expose a jump link to each diagram. At 760px, the hero art sits above the title without the text scrim. The chapter rail scrolls horizontally as needed. Keep the grid trace and wall columns side by side on phones so one selected ray can be followed across both views.

## Elevation & Depth

Light top edges and dark bottom edges give controls their stamped-metal profile. Diagram screens use a shallow inset shadow and faint scanlines that leave grid labels readable. The hero image brightens over 480ms when motion is allowed. Reduced motion disables that reveal, smooth scrolling, and the game's muzzle flash.

## Shapes

Use square edges, one-pixel seams, and rectangular readout cells. Separate adjacent rail tabs and HUD meters with dark and light edges that make each cell distinct.

## Components

- **Hero actions** use red for Explore the engine and dark steel for Play the game. An inset shadow signals press, and a teal outline signals keyboard focus.
- **Chapter rail** keeps numbered links in a single strip. The current chapter has a red backing and a coral lower edge.
- **Diagram housing** holds labeled canvases, controls, and readout cells. Use native sliders and keep the current value adjacent to its control. The ray comparison opens from a native disclosure.
- **Mission HUD** puts red bitmap counts, real gate indicators, and a reactive portrait in a stone strip below the viewport. Short landscape touch screens place the controls beside the viewport.
- **Mission menus** use large red text over original pixel artwork on arrival and a shaded gameplay frame on pause.
