---
version: 1
slug: 'src-pages-index-astro'
primary_target: 'src/pages/index.astro'
related_targets:
  [
    'src/components/desktop-window.astro',
    'src/components/desktop-parallax.astro',
    'src/desktop/icon-slots.ts',
  ]
---

# ModernPunk desktop

Visitor mode is Experience. This brief applies to the homepage.

## Direction contract

**Thesis.** A Linux desktop dressed as a Gothic observatory frames an arc of carved pewter shortcuts.

**Own-world.** Charcoal masonry, oxidized metal, ivory blackletter, restrained terminal typography, and intense crimson light. A carved arch frames the scene.

**Story.** The wallpaper follows the pointer as visitors open the author’s files, browse the blog, launch DOOM, or arrange the shortcuts.

**First viewport.** The Linux panel sits overhead. ModernPunk and a short author line center above About Me, Blog Posts, and DOOM. The Blog Posts ledger sits one row above the other shortcuts, including on phones.

**Form.** An invisible 9 × 5 desktop grid becomes 5 × 4 at 49rem and below. A dashed outline reveals the target slot during dragging. Windows retain keyboard movement, taskbar restoration, and reduced-motion transitions.

**Finish.** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Implemented surface

- The Linux panel links to Home, Blog, and RSS. All three windows start closed. The taskbar lists open and minimized windows and restores a minimized window when selected.
- Drag a shortcut or use Shift + arrow keys to move into a free slot or swap with an occupied one. Desktop and phone layouts save separately. [About Me artwork](../../src/assets/desktop/about-me-icon.webp.json) · [Blog Posts artwork](../../src/assets/desktop/blog-posts-icon.webp.json) · [DOOM artwork](../../src/assets/desktop/doom-icon.webp.json)
- DOOM loads in a window on first launch and pauses when minimized or closed. With JavaScript unavailable, the DOOM shortcut opens the game page and the folder shortcuts jump to native disclosures.
- About Me, Blog Posts, and DOOM share a Victorian Gothic frame with a bat-wing crest, pewter scrollwork, and burgundy controls. The frame artwork is sliced so the corners retain their shape as the window changes size. The original image was generated with ImageGen using the supplied screenshot as visual inspiration. [Window frame provenance](../../src/assets/desktop/victorian-window-frame.webp.json)
- The wallpaper’s sky, ruins, and foreground arch are separate sprites. Moving the pointer or swiping across the background pans the arch farther than the ruins and sky. Parallax starts on, including with system reduced motion. The switch remembers the visitor’s choice for this homepage. The original wallpaper covers loading and asset errors. [Gothic wallpaper provenance](../../src/assets/desktop/gothic-arch.webp.json)
