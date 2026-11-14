---
version: 1
slug: 'src-pages-index-astro'
primary_target: 'src/pages/index.astro'
related_targets: ['src/pages/blog/index.astro']
---

# ModernPunk desktop

Visitor mode is Experience. Visitors can read about the author, open a post, or launch the existing browser game.

## Direction contract

**Thesis.** The homepage is the author's personal desktop. The open windows are the introduction and the index of work.

**Own-world.** XP-inspired blue title bars, ivory file panes, lime accents, and an original mountain wallpaper. Bold editorial type belongs to the personal workspace.

**Story.** Meet ModernPunk in About Me, launch DOOM in a window, or open a post directly. The taskbar gives Blog a permanent route.

**First viewport.** An icon rail sits beside a large About Me window, with Blog Posts offset below its right side. The wallpaper continues down to a blue taskbar. On phones, windows stack below a horizontal icon strip.

**Form.** User-selected Windows XP inspiration with original ModernPunk styling. The taskbar restores minimized windows, desktop shortcuts reopen closed windows, and title bars move windows on wide screens.

**Finish.** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Implemented design

The desktop styling applies to `/`. The `/blog/` archive uses the shared dark blog theme. The DOOM article and game have their own visual system.

- **Palette.** Ivory panes (`#fcfaf1`) carry ink (`#15233b`). Title bars use a blue gradient (`#4283e1` → `#2257ac` → `#19478e`), with a deeper taskbar base (`#10377d`). Lime (`#cdeb6d`) marks the current Home tab and the project link arrow. Use the original `ridge.webp` as the desktop wallpaper.
- **Type.** Use IBM Plex Sans throughout. The ModernPunk wordmark uses weight 700 at `clamp(2.65rem, 5.4vw, 5.35rem)` with tight tracking. Title bars use compact, semibold white labels. Post rows put dates below their titles.
- **Windows.** About Me and Blog Posts are open by default. Each window uses a `0.66rem` radius, a blue border, and a soft navy shadow (`0 16px 36px #071c3c4f`). The title bar holds separate minimize and close buttons. An active window sits above other windows. Drag the title bar or focus it and press arrow keys to move it on wide screens. With JavaScript disabled, each folder remains a native disclosure. The DOOM shortcut and navy project row open the existing game.
- **Desktop shortcuts.** Drag an icon onto another slot or use Shift and an arrow key. The order is saved in the browser. DOOM loads in its own window when launched. Minimizing or closing that window pauses the game.
- **Motion.** Windows shrink toward their taskbar buttons when minimized and expand on restore. Closing uses a short shrink and fade. Respect reduced motion for all window transitions.
- **Layout.** The workspace caps at `96rem`. The wide layout places the shortcuts to the left, with Blog Posts staggered below and to the right of About Me. At `49rem`, the shortcuts form a horizontal strip above the stacked windows and task buttons get their own row. The taskbar sticks to the bottom of the viewport, with a scroll inset to keep focused content clear of it. At `24rem`, the tray drops the domain label and keeps the RSS link.
