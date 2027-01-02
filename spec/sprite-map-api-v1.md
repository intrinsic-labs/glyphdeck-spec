# GlyphKit 2D runtime — v1 (normative)

`glyphkit.js` is the 2D asset runtime for GlyphDeck realtime cartridges. It
reads `GLYPH_ASSETS` (baked from `assets/**/*.json`; see
`spec/asset-formats-v1.md`) and draws through the console `screen` bridge. It
ships **inside** the cartridge (a script listed in the manifest before `main`),
so a GlyphKit cartridge runs on-device with no console changes.

## Why a library and not a console API

2D cartridges rasterize themselves every frame via `screen.*` — cartridge JS
*can* do 2D (unlike 3D meshes, which need the console's renderer). So GlyphKit is
a thin drawing helper over `screen`, not a retained-mode API the console owns.
The value is that **representation is declarative, editable data**, not glyph
literals buried in game logic.

## Global

`GK` — a global object (the library is a classic script, shared scope). Present
whenever `glyphkit.js` is loaded. Reads `GLYPH_ASSETS` lazily; if absent, GK
behaves as an empty library (no throw at load).

## Sprites

```js
const s = GK.sprite('coin');            // throws if no such asset
GK.draw(s, sx, sy);                      // frame 0 at screen cell (sx,sy)
GK.draw(s, sx, sy, { frame: 2 });        // explicit frame index (mod count)
GK.draw(s, sx, sy, { clip: 'spin', t }); // animated: frame = clip[floor(t·fps) % len]
GK.draw(s, sx, sy, { t });               // animate the whole frames list
```

- **Placement:** the sprite's top-left lands at `(sx − anchor.x, sy − anchor.y)`.
  Art rows draw downward, columns rightward.
- **Transparency:** a space character in `art` is skipped (the cell beneath
  shows through). Out-of-bounds cells clip in `screen` (no bounds checks
  needed), matching the console.
- **Color:** each drawn cell uses `colorName(code)` for its `colors` cell, or
  white if `colors` is absent. Code → name is the billboard mapping.
- **Frame selection** (`{clip, t, frame}`): `frame` wins if given; else if
  `clip` + `t`, step the clip; else if `t`, step the whole list; else frame 0.
  `fps` defaults to 6. A missing clip throws.
- **Generated sprites:** `GK.draw(def, sx, sy, opts?)` accepts any plain
  runtime-generated sprite object matching the same shape (`{ frames: [{ art, colors }], anchor?, fps?, clips? }`
  or `{ art, colors, anchor? }`), without baking through `GLYPH_ASSETS`. For
  larger changing glyph art on the console palette, use `screen.blit(x, y, w, h, charCodes, fg, bg?)`.

## Maps

```js
const m = GK.map('level-1');   // parsed once; throws if no such asset
m.width; m.height;             // grid extent (width = longest row)
m.isSolid(x, y);               // collision: edges = wall; below grid = open
m.spawns('walker');            // [{x,y}] for every role tile with this tag
m.find('player');              // first {x,y} for a tag, or null
m.tileAt(x, y);                // the legend entry at (x,y), or null
m.drawTerrain(camX, camY);     // blit terrain tiles visible in the camera window
```

- **Terrain vs roles:** a legend tile with a `role` is a spawn point — added to
  `spawns(tag)` and **not** drawn by `drawTerrain`. A tile with `glyph` and no
  role is terrain — drawn by `drawTerrain` with its `glyph` + `color` name.
  `solid` applies to both (collision is independent of drawing).
- **`isSolid` edges** exactly match the reference platformer: `x` outside
  `[0,width)` is a wall; `y` below the grid is open air (a pit); within bounds,
  a tile is solid iff its legend entry has `solid: true`.
- **`drawTerrain`** culls to `[0,screen.width) × [0,screen.height)` after the
  camera offset; it never touches role cells.

## Display type

```js
GK.fonts();                         // face names: block, wide, shadow, banner
GK.bigText('block', 'READY');       // → an array of equal-length lines
GK.bigTextWidth('block', 'READY');
```

Faces are data in `glyphkitFonts.js` (`GLYPH_FONTS`), read lazily like
`GLYPH_ASSETS` — a cartridge that never draws a title omits the script. Build
display type **once at load**; it allocates. Full reference, including the face
format and how to add one: `glyphkit-primitives-v1.md`.

## Data and tuning

```js
GK.data('waves');                   // the baked assets/data/waves.data.json, verbatim
const T = GK.tune({ run: 17 });     // defaults, with assets/data/tuning.data.json on top
GK.tune(WEAPONS, 'weapons');        // a second table under a second asset name
```

`GK.data` throws naming the file when the asset is absent, like `GK.sprite`.

`GK.tune(defaults, name = 'tuning')` merges the baked overrides onto `defaults`
**in place** and returns it; with no such data asset the table is untouched, so
adding the mechanism to an existing cartridge changes nothing until a value is
overridden. It is **strict** — an override at a path the table doesn't have, or
an object where the table has a value, throws by path. That is deliberate: a
stale knob after a rename would otherwise be a silently ignored edit, the least
discoverable failure this mechanism could have.

The convention it exists to serve: every gameplay number in one `const T` with
a scale contract in the file header and the unit in each trailing comment,
loaded before `main.js`. Edit the overrides in
`assets/data/<name>.data.json`.

## The rest of GlyphKit

`GK` is the *asset* half. The gameplay half — steering math, timers, meters,
the input layer, background plates, flow fields, vision cones, pools, sliding
collision, the camera rig — lives in `GKPlay`, `GKGrid` and `GK3`, specified in
`glyphkit-primitives-v1.md`.

## Palette codes (shared with 3D billboards)

Index 0–15 → `black white gray dimGray red orange yellow green teal blue purple
pink brightRed brightGreen brightYellow brightBlue`. A `colors` code is a hex
digit `0–f`, a mnemonic (`k w a d r o y g t b p i R G Y B`), or `.`/space =
white. `GK.colorName(code)` exposes the mapping.

Resolution order is **lowercase hex first, then mnemonic** — matching the
reference rasterizer, which arbitrates this encoding
for both sprites and 3D billboards. Consequence: `a`, `b` and `d` are shadowed
by hex digits 10/11/13, so write gray/blue/dimGray as `2`, `9`, `3`. Uppercase
mnemonics (`R G Y B`) are never shadowed — the hex test is lowercase-only
precisely so `B` reaches brightBlue.

Codes name palette *slots*, never RGB, so a cartridge that authors its own
colors (manifest `palette`, `manifest-v1.md` §Palette) repaints every sprite
and map without touching a single asset — as long as the ramp structure the
slots imply is kept.

## Fidelity

The reference guarantee is that a cartridge built on GlyphKit + baked assets
produces the same framebuffer as the equivalent hand-coded `screen.*` calls.
