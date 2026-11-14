---
name: ModernPunk Field Notes
description: A Gothic desktop and a DOOM rendering article with its own battered tech HUD.
colors:
  desktop-frame: '#140c0d'
  desktop-window: '#170e0f'
  desktop-seam: '#6b5148'
  desktop-ivory: '#f2e5d7'
  desktop-muted: '#c3aaa0'
  desktop-ruby: '#f58f7f'
  desktop-focus: '#ffd0bb'
  desktop-active: '#321619'
  desktop-title: '#eedace'
  desktop-shortcut-hover: '#211315cc'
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
  desktop-display:
    fontFamily: 'UnifrakturMaguntia, Georgia, serif'
    fontSize: 'clamp(3.15rem, 7.5vw, 6rem)'
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: '-0.035em'
  desktop-body:
    fontFamily: 'IBM Plex Sans, sans-serif'
    fontSize: 'clamp(1rem, 1.42vw, 1.15rem)'
    lineHeight: 1.55
  desktop-label:
    fontFamily: 'SFMono-Regular, Consolas, Liberation Mono, monospace'
    fontSize: '0.8rem'
    lineHeight: 1.3
  desktop-shortcut:
    fontFamily: 'SFMono-Regular, Consolas, Liberation Mono, monospace'
    fontSize: '0.82rem'
    fontWeight: 600
    lineHeight: 1.15
  desktop-window-title:
    fontFamily: 'Georgia, serif'
    fontSize: '1rem'
    fontWeight: 600
    lineHeight: 1.2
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
  desktop-gutter: 'clamp(0.5rem, 3vw, 3rem)'
  gutter: 'clamp(1rem, 3.5vw, 3.5rem)'
  chapter-gap: 'clamp(1.5rem, 4.5vw, 4.8rem)'
  chapter-inset: 'clamp(3rem, 6vw, 6.25rem)'
  lab-inset: 'clamp(0.5rem, 1.2vw, 0.85rem)'
components:
  desktop-system-panel:
    backgroundColor: '{colors.desktop-frame}'
    textColor: '{colors.desktop-muted}'
    typography: '{typography.desktop-label}'
  desktop-current-link:
    backgroundColor: '{colors.desktop-active}'
    textColor: '{colors.desktop-ivory}'
    typography: '{typography.desktop-label}'
  desktop-shortcut:
    textColor: '{colors.desktop-ivory}'
    typography: '{typography.desktop-shortcut}'
  desktop-shortcut-hover:
    backgroundColor: '{colors.desktop-shortcut-hover}'
  desktop-window:
    backgroundColor: '{colors.desktop-window}'
    textColor: '{colors.desktop-ivory}'
  desktop-window-title:
    backgroundColor: '{colors.desktop-active}'
    textColor: '{colors.desktop-title}'
    typography: '{typography.desktop-window-title}'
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

# Design System for ModernPunk Field Notes

## Overview

### Gothic desktop

The homepage is a Linux desktop in a Gothic observatory. Carved charcoal masonry and crimson ruins frame the centered ivory wordmark and an arc of illustrated shortcuts. See the [ModernPunk desktop brief](.impeccable/surfaces/src-pages-index-astro.md).

### The Math Behind DOOM

The article takes its cues from an infernal field terminal. A pixel-art basin gives way to a continuous chapter rail, charcoal reading surfaces, and working instruments. The game uses a widescreen DOS-style presentation with a separate gray stone status bar.

The article tokens apply to its diagrams and playable renderer as well. The blog index and conventional posts use the palette in [the global stylesheet](src/styles/global.css).

## Colors

### Gothic desktop

- **Ivory and muted stone** carry titles, instructions, and metadata. The ruby accent marks the shell prompt and small action details. Pale peach rings identify keyboard focus.
- **Charcoal and oxblood** ground the workspace, window interiors, and round controls. Dark pewter highlights define the shortcut artwork and window ornaments. Crimson accents link the ruins and the illustrated DOOM screen.

### The Math Behind DOOM

- **Ember and coral** mark the title, primary actions, chapter numbers, and active chapter. Coral also marks alerts in the game HUD.
- **Instrument amber** marks equations, lab readouts, and figure labels. **Geometry teal** marks selected rays, the front side of the BSP split, and focus outside the game console.
- **Bone and muted clay** keep prose and supporting labels readable against matte charcoal. Steel surrounds the darker inset screens.

## Typography

### Gothic desktop

Use UnifrakturMaguntia for the author mark and the About Me heading. IBM Plex Sans carries the author line and window prose. Georgia titles sit beneath the ornamental window rail. Small monospace labels identify navigation, shortcuts, and the Parallax control.

### The Math Behind DOOM

Set the title and chapter headings in uppercase Barlow Condensed (800). Use inherited IBM Plex Sans for prose, and monospace with tabular numbers for chapter indexes, equations, and readouts. The game uses original bitmap glyphs for live counters. Reserve the two-step extruded shadow for the article title mark.

## Layout

### Gothic desktop

The system panel and sticky taskbar span the workspace. The centered author mark sits above an invisible 9 × 5 grid. About Me and DOOM flank the Blog Posts icon one row lower in the initial arc. At 49rem and below, the grid uses 5 × 4 slots. Open windows sit above the wallpaper on wide screens and join the document flow on narrow screens.

### The Math Behind DOOM

The hero and chapter content share a 100rem maximum width and fluid gutters. On wide screens, the hero title sits over the dark left edge of the artwork, with lava brightest at the right. Chapter text sits beside a sticky diagram. At 880px, chapters stack and expose a jump link to each diagram. At 760px, the hero art sits above the title without the text scrim. The chapter rail scrolls horizontally as needed. Keep the grid trace and wall columns side by side on phones so one selected ray can be followed across both views.

## Elevation & Depth

### Gothic desktop

The wallpaper’s sky, ruined skyline, and carved foreground are separate images. They shift at different rates when the pointer moves or a visitor swipes the background. Parallax starts on, including when the operating system requests reduced motion. The switch in the system panel remembers the visitor’s choice. Shortcut artwork casts soft shadows on the background. The window frame casts a deeper shadow, and the active window has brighter metal and an oxblood title strip.

### The Math Behind DOOM

Light top edges and dark bottom edges give controls their stamped-metal profile. Diagram screens use a shallow inset shadow and faint scanlines that leave grid labels readable. The hero image brightens over 480ms when motion is allowed. Reduced motion disables that reveal, smooth scrolling, and the game's muzzle flash.

## Shapes

### Gothic desktop

Use square system panels. Windows have sculpted bat-wing and scrollwork corners around a rectangular opening, with round burgundy controls set into the top rail. The shortcuts use sculpted pewter silhouettes with oxblood details and transparent edges.

### The Math Behind DOOM

Use square edges, one-pixel seams, and rectangular readout cells. Separate adjacent rail tabs and HUD meters with dark and light edges that make each cell distinct.

## Components

### Gothic desktop

- **System panel and taskbar** use the same small monospace labels. A warm inset underline marks the current navigation link. Open windows have taskbar buttons, and a dashed border marks a minimized window.
- **Desktop shortcuts** pair illustrated icons with visible labels. Drag an icon or use Shift + arrow keys to move it into a free slot or swap with another icon. A dashed outline marks the potential drop slot while dragging. The desktop and mobile layouts save separately.
- **Desktop window** uses the same titlebar pattern for About Me, Blog Posts, and DOOM. The titlebar supports pointer and arrow-key movement on wide screens. Close returns focus to the launcher, and minimize puts focus on the corresponding taskbar button. Window transitions are skipped when reduced motion is requested.

### The Math Behind DOOM

- **Hero actions** use red for Explore the engine and dark steel for Play the game. An inset shadow signals press, and a teal outline signals keyboard focus.
- **Chapter rail** keeps numbered links in a single strip. The current chapter has a red backing and a coral lower edge.
- **Diagram housing** holds labeled canvases, controls, and readout cells. Use native sliders and keep the current value adjacent to its control. The ray comparison opens from a native disclosure.
- **Mission HUD** puts red bitmap counts, real gate indicators, and a reactive portrait in a stone strip below the viewport. Short landscape touch screens place the controls beside the viewport.
- **Mission menus** use large red text over original pixel artwork on arrival and a shaded gameplay frame on pause.
