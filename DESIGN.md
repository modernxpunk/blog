---
name: ModernPunk Field Notes
description: A midnight cathedral workstation and a DOOM rendering article with its own battered tech HUD.
colors:
  desktop-window: '#0e0c10'
  desktop-seam: '#5b506c'
  desktop-ivory: '#fff0dc'
  desktop-muted: '#cec2d2'
  desktop-amber: '#f7be75'
  desktop-focus: '#ffce83'
  desktop-glow-core: '#ffd19b'
  desktop-glow-ruby: '#dc4b30'
  desktop-title: '#f5e5cf'
  desktop-shortcut-hover: '#211b3399'
  desktop-taskbar: '#110910'
  desktop-start-menu: '#191424'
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
    fontFamily: 'Cinzel, Georgia, serif'
    fontSize: 'clamp(1.7rem, 4vw, 3rem)'
    fontWeight: 500
    lineHeight: 1.1
  desktop-body:
    fontFamily: 'IBM Plex Sans, sans-serif'
    fontSize: 'clamp(1rem, 1.42vw, 1.2rem)'
    lineHeight: 1.55
  desktop-label:
    fontFamily: 'IBM Plex Sans, sans-serif'
    fontSize: '0.82rem'
    fontWeight: 500
    lineHeight: 1.3
  desktop-shortcut:
    fontFamily: 'IBM Plex Sans, sans-serif'
    fontSize: '0.84rem'
    fontWeight: 600
    lineHeight: 1.15
  desktop-window-title:
    fontFamily: 'Cormorant Garamond, Georgia, serif'
    fontSize: 'clamp(1.25rem, 1.45vw, 1.48rem)'
    fontWeight: 600
    lineHeight: 1.1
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
  desktop-taskbar-height: 'clamp(6rem, 9.85vw, 13.375rem)'
  desktop-taskbar-height-mobile: '6rem'
  gutter: 'clamp(1rem, 3.5vw, 3.5rem)'
  chapter-gap: 'clamp(1.5rem, 4.5vw, 4.8rem)'
  chapter-inset: 'clamp(3rem, 6vw, 6.25rem)'
  lab-inset: 'clamp(0.5rem, 1.2vw, 0.85rem)'
components:
  desktop-taskbar:
    backgroundColor: '{colors.desktop-taskbar}'
    textColor: '{colors.desktop-ivory}'
    typography: '{typography.desktop-label}'
    height: '{spacing.desktop-taskbar-height}'
  desktop-start-menu:
    backgroundColor: '{colors.desktop-start-menu}'
    textColor: '{colors.desktop-ivory}'
    padding: '0.45rem'
  desktop-shortcut:
    textColor: '{colors.desktop-ivory}'
    typography: '{typography.desktop-shortcut}'
  desktop-shortcut-hover:
    backgroundColor: '{colors.desktop-shortcut-hover}'
  desktop-window:
    backgroundColor: '{colors.desktop-window}'
    textColor: '{colors.desktop-ivory}'
  desktop-window-title:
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

### Midnight cathedral desktop

The homepage is a Windows-like workstation in a midnight cathedral. Illustrated shortcuts sit in violet shadow beside an amber rose window. See the [ModernPunk desktop brief](.impeccable/surfaces/src-pages-index-astro.md).

### The Math Behind DOOM

The article takes its cues from an infernal field terminal. A pixel-art basin gives way to a continuous chapter rail, charcoal reading surfaces, and working instruments. The game uses a widescreen DOS-style presentation with a separate gray stone status bar.

The article tokens apply to its diagrams and playable renderer as well. The blog index and conventional posts use the palette in [the global stylesheet](src/styles/global.css).

## Colors

### Midnight cathedral desktop

- **Ink indigo and violet** ground the workspace and taskbar. The windows use charcoal stone with a crimson-lit cloister. The foreground window catches light in its metalwork and lower ruby.
- **Warm ivory and muted lilac** carry text. Amber highlights the active task. Pale amber outlines indicate keyboard focus. Blackened silver and garnet belong to the frame artwork.

### The Math Behind DOOM

- **Ember and coral** mark the title, primary actions, chapter numbers, and active chapter. Coral also marks alerts in the game HUD.
- **Instrument amber** marks equations, lab readouts, and figure labels. **Geometry teal** marks selected rays, the front side of the BSP split, and focus outside the game console.
- **Bone and muted clay** keep prose and supporting labels readable against matte charcoal. Steel surrounds the darker inset screens.

## Typography

### Midnight cathedral desktop

Use Cinzel for the About Me heading, Start button, and Start menu title. Window titles and file lists use Cormorant Garamond, with italic dates and counts. Desktop shortcut labels use IBM Plex Sans. The taskbar session path uses small monospace type.

### The Math Behind DOOM

Set the title and chapter headings in uppercase Barlow Condensed (800). Use inherited IBM Plex Sans for prose, and monospace with tabular numbers for chapter indexes, equations, and readouts. The game uses original bitmap glyphs for live counters. Reserve the two-step extruded shadow for the article title mark.

## Layout

### Midnight cathedral desktop

The desktop opens with a shallow arc of shortcuts above the About Me and Blog Posts windows. The two windows sit side by side on wide screens. At 49rem and below, the wallpaper crops toward the rose window, the invisible 14 × 8 grid becomes 6 × 4, and the shortcuts and windows stack in the page. The sticky taskbar holds Start, window tasks, and RSS.

### The Math Behind DOOM

The hero and chapter content share a 100rem maximum width and fluid gutters. On wide screens, the hero title sits over the dark left edge of the artwork, with lava brightest at the right. Chapter text sits beside a sticky diagram. At 880px, chapters stack and expose a jump link to each diagram. At 760px, the hero art sits above the title without the text scrim. The chapter rail scrolls horizontally as needed. Keep the grid trace and wall columns side by side on phones so one selected ray can be followed across both views.

## Elevation & Depth

### Midnight cathedral desktop

Eight registered depth planes run from the moon and cirrus to the mountain lake, abbey and foreground terrace. Haze drifts on both sides of the cliffs. Water flows over the painted falls, reflections ripple on the lake, and amber light catches the rose window and lanterns. The guardian shares its perch’s depth. Its ember eye follows the pointer. After 18 seconds of inactivity the eyelid closes and the head bows. Every fifth primary click or tap plays a 32-pose double wingbeat at 26 frames per second, with the claws planted. Portrait and panoramic views have their own framing. Desktop effects default to On. Choosing Off, or choosing Use system setting with reduced motion enabled, displays the matching still and disables desktop animations. The shortcut art casts a soft shadow. Active windows brighten the carved frame. Pendant swings and ruby illumination respect both desktop effects and the system reduced-motion setting.

### The Math Behind DOOM

Light top edges and dark bottom edges give controls their stamped-metal profile. Diagram screens use a shallow inset shadow and faint scanlines that leave grid labels readable. The hero image brightens over 480ms when motion is allowed. Reduced motion disables that reveal, smooth scrolling, and the game's muzzle flash.

## Shapes

### Midnight cathedral desktop

Use straight rails and compact beveled controls. Window frames contrast a rectangular opening with cathedral tracery, gargoyles, and carved corner finials. The shortcut silhouettes use blackened metal and amber glass.

### The Math Behind DOOM

Use square edges, one-pixel seams, and rectangular readout cells. Separate adjacent rail tabs and HUD meters with dark and light edges that make each cell distinct.

## Components

### Midnight cathedral desktop

- **Taskbar** spans the desktop in oxidized silver. A pointed Start portal and a matching status tower frame a central stone face, roses, and thorn tracery. The sill and cornice run continuously behind the two wings. Each window opens an enamel arch, taking space from the neighboring blind arches. A minimized window keeps its arch. Narrow screens use a compact bust and independently scrollable wings. Reduced motion applies the new layout immediately.
- **Desktop shortcuts** pair illustrated icons with labels. Drag or use Shift + arrow keys to move a shortcut to a free slot or swap it with another icon. A dashed outline marks the target slot, and desktop and mobile positions save separately.
- **Desktop window** uses the same titlebar pattern for About Me, Blog Posts, and DOOM. The titlebar supports pointer and arrow-key movement on wide screens. Close returns focus to the launcher, and minimize puts focus on the corresponding taskbar button. Window transitions are skipped when reduced motion is requested.

### The Math Behind DOOM

- **Hero actions** use red for Explore the engine and dark steel for Play the game. An inset shadow signals press, and a teal outline signals keyboard focus.
- **Chapter rail** keeps numbered links in a single strip. The current chapter has a red backing and a coral lower edge.
- **Diagram housing** holds labeled canvases, controls, and readout cells. Use native sliders and keep the current value adjacent to its control. The ray comparison opens from a native disclosure.
- **Mission HUD** puts red bitmap counts, real gate indicators, and a reactive portrait in a stone strip below the viewport. Short landscape touch screens place the controls beside the viewport.
- **Mission menus** use large red text over original pixel artwork on arrival and a shaded gameplay frame on pause.
