# Browser DOOM reference and audit

The gameplay target is DOOM (1993) and The Ultimate DOOM. The four reference
screenshots show sharply scaled sprites, sector height changes, earth and steel
materials, and a gray status bar with red numbers and a centered face. The
article uses original art and an original relay map.

The four episode routes follow id Software's secret-map return points. The
game uses relay variants for all 36 map slots. The original release source
also shows how the status bar and BFG spray work.
[Game flow](https://github.com/id-Software/DOOM/blob/master/linuxdoom-1.10/g_game.c) ·
[Status bar](https://github.com/id-Software/DOOM/blob/master/linuxdoom-1.10/st_stuff.c) ·
[Weapons](https://github.com/id-Software/DOOM/blob/master/linuxdoom-1.10/p_pspr.c)

## Starting point

The existing Astro article, BSP renderer, textured walls and flats, courtyard
sky, working gates, fixed-step WASD/arrow and touch controls, wall sliding,
pistol muzzle flash and weapon bob, two-enemy relay mission, and inspection map
built successfully on Node 24. The baseline browser suite passed 13 tests and
skipped seven duplicate mobile checks.

## Implementation and checks

1. Keep the existing route and add an adjoining room with a raised window.
   Check wall bands, sprite clipping, collision, and shots at different heights.
2. Extend the fixed-step simulation with the classic weapons, enemies, moving
   sectors and pickups. Check each weapon and monster state, crowded rooms,
   projectile impacts, and the original route.
3. Connect the classic HUD, automap, menu, audio, campaign and local saves.
   Exercise the browser on desktop and mobile, restore live world state, and
   check normal and secret progression. Run the repository quality gate.

## Fidelity limits

The four episodes reuse the relay's overall layout and original game art.
Damage, AI and skill behavior are tuned for the relay. The game uses synthesized
effects, one original music loop, a widescreen viewport, and one browser-local
save slot. Original WAD levels, soundtrack, scripted boss finales and demo
playback are outside this implementation.
