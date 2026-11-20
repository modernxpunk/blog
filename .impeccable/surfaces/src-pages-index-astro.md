---
version: 1
slug: 'src-pages-index-astro'
primary_target: 'src/pages/index.astro'
related_targets:
  [
    'src/components/desktop-window.astro',
    'src/components/desktop-parallax.astro',
    'src/desktop/windows.ts',
    'src/desktop/icon-slots.ts',
  ]
---

# ModernPunk desktop

Visitor mode is Experience. This brief applies to the homepage.

## Direction contract

**Thesis.** A Windows-like workstation in a midnight cathedral, built around a rose window that illuminates the right side of the desktop.

**Own-world.** Ink-indigo and violet stone, warm ivory type, amber stained glass, and blackened-silver tracery. Recessed rails and amber activity indicators carry the same materials into the chrome.

**Story.** About Me and Blog Posts open by default. Start and the movable shortcuts launch all three windows, including DOOM. Open and minimized windows have taskbar buttons, and RSS sits at the right of the taskbar.

**First viewport.** A shallow arc of shortcuts sits above two open windows. The cathedral and its glowing rose window fill the background. On phones, the shortcuts and windows stack while the taskbar stays at the bottom.

**Form.** Midnight cathedral workstation, selected by the user. The 70e28160 seed informs layered depth, clearly indexed destinations, and active window indicators. The code-led implementation uses the original cathedral frame and new wallpaper artwork.

**Finish.** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Implementation

- Start launches About Me, Blog Posts, and DOOM. Esc dismisses the menu. Active and minimized windows get taskbar buttons. Windows opened from Start return focus there on close.
- Shortcuts start in an arc and snap to grid slots when dragged or moved with Shift + arrow keys. Saved positions use the existing desktop and mobile grids. [Shortcut artwork](../../src/assets/desktop/cathedral-about.webp.json) · [Ledger](../../src/assets/desktop/cathedral-ledger.webp.json) · [DOOM monitor](../../src/assets/desktop/cathedral-doom.webp.json)
- The wallpaper uses separately painted sky, cirrus, valley and lake, inlet haze, connected bridge and cathedral, near mist, rocky bank, and gargoyle balustrade. Warm lights pulse in the glass and bridge lamps. Two narrow canvases refract the original painted reflections. One pointer-driven camera moves them at different depths. Reduced motion and image-loading failures use the registered still for the current framing. [Wallpaper artwork and generation prompts](../../src/assets/desktop/moonlit-lake/artwork.json)
- The carved frame surrounds the existing About Me, Blog Posts, and DOOM windows. Pointer and keyboard controls remain available. Window, menu, and shortcut hover animation respect reduced motion. [Frame artwork](../../src/assets/desktop/cathedral-window-frame.webp.json)

### Cathedral dock

The left Start tower, the central stone face and the right status plaque use reliefs from the supplied facade. A continuous cornice and sill sit behind two wings of pointed arches. The native controls provide Start, each window icon and RSS. Each bay paints one trailing pier. The app list feeds both wings, and blind bays occupy the remaining space. The same easing curve opens an app bay and closes its neighboring blind bay. Narrow screens retain the face as a compact bust and allow horizontal scrolling within each wing.

[Facade](../../src/components/cathedral-dock.astro) · [Shared SVG carvings](../../src/components/dock-carvings.astro) · [Window bay](../../src/components/dock-bay.astro) · [Artwork source](../../src/assets/desktop/silver-facade.webp.json)
