# GlyphDeck baked asset formats — v1 (normative)

**The console never parses glTF/OBJ/vox.** The studio ingests external
formats and bakes them into the cartridge's own text-based formats below;
baked assets are what ships. Every studio artifact is agent-editable text:
a human paints in the UI, an agent edits the same JSON, both operate on
one substrate. No binary blobs, no databases.

All files live inside the cartridge project and ship with the pack:

```
my-game/
  manifest.json
  main.js
  assets/
    meshes/<name>.mesh.json
    models/<name>.model.json
    actors/<name>.actor.json
    music/<name>.music.json
    music/<name>.cues.json
    sfx/<name>.sfx.json
```

## Mesh — `assets/meshes/<name>.mesh.json`

```json
{
  "format": 1,
  "name": "pine-tree",
  "vertices": [0, 0, 0, 1, 0, 0, 0.5, 2, 0],
  "indices": [0, 1, 2],
  "faceColors": [7],
  "credit": {
    "title": "Pine Tree",
    "author": "Quaternius",
    "source": "https://poly.pizza/m/...",
    "license": "CC0"
  }
}
```

- `format` — schema version, `1`.
- `vertices` — flat array, 3 numbers per vertex, scene-API coordinates
  (right-handed, +Y up, −Z forward). The format itself fixes no origin — where
  the mesh sits relative to `(0,0,0)` is its pivot, and `GK3.place` moves that
  point. The importers normalize by default (X/Z centered, `min y` floored to
  `0`, so a placed model rests on terrain); `--pivot keep` imports the source
  file's own local frame instead, for parts whose origin is a joint.
- `indices` — triangles, 3 per face, CCW winding for the outward normal.
- `faceColors` — one palette index (0–15, or 0–31 in a `"colors": 32`
  project) per triangle.
- `kind` (optional) — what the object is: `nature`, `building`, `vehicle`,
  `character` or `prop`. The map editor lists and hides objects by it. Without
  one it goes by the name (`oak-tree` is nature), so add it when a name would
  mislead. It is **stripped at bake**; any other value is refused.
- `credit` — **required when the asset was ingested from an external
  source**; omitted for original work. All four fields are strings.
- `source` — **studio-only import provenance**, written by the importers and
  used by the studio's palette-mode switch to re-quantize the mesh (re-baking
  it from the source against the new palette width). Two kinds:
  `{ "kind": "library", "pack": "kenney-nature-kit", "model": "Models/…/tree.obj", "scale": 1 }`
  (re-downloadable from the catalog) or `{ "kind": "file", "path": "/…/tree.obj", "scale": 1 }`
  (best-effort — re-quantizes only while the file is present). Either kind also
  carries the import knobs that shaped the geometry when they were not the
  default — `targetTris`, `face`, `yaw`, `pivot` (`bbox` | `median` | `keep`) —
  so the re-bake reproduces this mesh and not a differently framed one. Like `credit`,
  it is **stripped at bake** and never reaches the console runtime; a mesh with
  no `source` is simply not auto-re-quantized (re-import to add it).

### Mesh LOD chains — the `lod` block **[ADDED in DevKit 2.21.0]**

A mesh may carry an `lod` block naming the **coarser geometries of the same
thing**, plus an optional billboard impostor. The file carrying the block *is*
level 0, so it is never listed — its error is 0 by definition
(`spec/scene-api-v1.md` §LOD) and it cannot drift from the geometry it
describes.

```json
{
  "format": 1,
  "name": "pine-l0",
  "vertices": [], "indices": [], "faceColors": [],
  "lod": {
    "levels": [
      { "mesh": "pine-l1", "error": 0.611 },
      { "mesh": "pine-l2", "error": 3.136 }
    ],
    "impostor": { "art": ["^", "|"], "colors": ["F", "A"] },
    "impostorCells": 3
  }
}
```

- `lod.levels` — non-empty, **finest first, ascending by `error`**. Each `mesh`
  names another `assets/meshes/<mesh>.mesh.json` in the same project; it may
  not be the carrying mesh, and it may not itself carry an `lod` block
  (**chains do not nest**). **Optional**: a prop whose only fallback is glyph
  art — a banner that becomes `!` across the valley — authors an `impostor`
  and no levels at all. A block with neither is refused.
- `lod.levels[].error` — the level's geometric deviation from level 0, in
  **world units at bake scale**, and it is a *measurement*: the one-sided
  Hausdorff distance from level 0's vertices to this level's surface. `glyph
  asset import --lod` measures it, and `glyph asset lod <name>` re-measures an
  existing chain. Guessed high, a level never draws; guessed low, the swap
  pops. It must be greater than 0 — a level that measures 0 is redundant, not
  free.
- `lod.impostor` — glyph art in `scene.billboard`'s own shape (`art`, optional
  `colors`, one code per art cell, `spec/scene-api-v1.md` §Billboard). Drawn
  once the whole node lands inside `impostorCells` cells.
- `lod.impostorCells` — number > 0, default 3. Only legal alongside an
  `impostor`. This is the chain's one *taste* knob rather than a measurement:
  3 is the honest floor for anything whose silhouette carries meaning, ground
  cover reads better at 4–5.

**Nothing about a placement enters a chain.** The error is a fact about a pair
of meshes; `selectLevel` re-applies the instance's own `scale` at selection
time, which is exactly why the authored number is scale-free. That is also why
the block lives on the mesh and not on a level object, where
one prop's three numbers would be written once per instance.

**What honors it.** `GK3.mesh(name)` returns a `scene.lod(...)` chain instead
of a bare mesh handle when the named mesh carries a block, and
`GKLevel.load(name)` therefore plants chained nodes; the studio's
Design viewport builds the same chain, so the editor draws what the console
draws. A console that predates `scene.lod` degrades to level 0.

**Why this is format 1 and not asset format v2.** The block is *additive*,
*inert* and *plain text* — the same kind of change as `tilt`, `lighting` and
`sky`, all of which shipped into v1. Asset format v2 is a different thing
entirely: closed, host-validated scene data with opaque handles, a
trust/compliance architecture gated on App Review 4.7.2. A chain is not that
payload.

## Model — `assets/models/<name>.model.json` **[ADDED in DevKit 2.37.0]**

A 3D thing drawn by hand, as named parts made of simple solids. `GKModel.create`
(`glyphkit-primitives-v1.md` §GKModel) stands one up; `GK3.mesh`, a terrain's
A level object and an actor's `mesh` use it as one still mesh. Baked shape:
`GLYPH_ASSETS.models.<name>`, present only when a project has one.

```json
{
  "format": 1,
  "title": "Small plane",
  "parts": {
    "body": { "solids": [
      { "tube": [0.6, 3.6], "sides": 6, "taper": 0.7, "color": 4, "front": 5 },
      { "plate": [[0.5, 1], [3.7, 0.4], [3.7, -0.2], [0.5, -0.4]], "thick": 0.14, "color": 6, "top": 14, "mirror": true }
    ] },
    "prop": { "parent": "body", "at": [0, 0, 1.95], "solids": [{ "box": [2.2, 0.16, 0.06], "color": 16 }] }
  },
  "sockets": { "gun": { "part": "body", "at": [0, -0.3, 1.8] } },
  "looks": { "red": {}, "blue": { "4": 25, "6": 9 } },
  "clips": { "spin": { "seconds": 0.2, "loop": true, "ease": false, "parts": { "prop": { "turn": [[0, 0, 0, 0], [1, 0, 0, 360]] } } } }
}
```

- +z is the front, +y is up and +x is the model's own **left**. Positions are
  scene units; **every angle is in degrees**, `[yaw, pitch, roll]`, turning as
  `scene.place` does. The bake converts them to the radians the runtime uses.
- A part takes `solids`, or `mesh` naming a mesh asset, or neither, which makes
  it a bare joint. `parent` hangs it off another part, `at` and `turn` are its
  rest pose there, and it turns about `pivot`.
- Each solid is exactly one of these, centred on its `at`:

  | solid | fields of its own |
  |---|---|
  | `"box": [w, h, d]` | `top`, `front` |
  | `"tube": [radius, length]` along z | `sides` (6), `taper` (1, scales the front end), `front` |
  | `"lathe": [[radius, y], …]` spun about y, bottom up | `sides` (8), `colors` (one a band), `top` |
  | `"plate": [[x, z], …]` a convex outline | `thick` (required), `top` |

  All take `at`, `turn`, `color` (2), and `mirror: true` for a second copy across
  x = 0. `top` and `front` recolour those faces. Every colour is a palette index.
- `looks` are named palette remaps, `{ "from": to }`. An empty one names the
  model's own colours.
- `clips` offset parts from the rest pose. Keys are `[time 0…1, a, b, c]` in
  time order: `move` in scene units, `turn` in degrees. Motion eases in and out
  of every key; `"ease": false` keeps one speed, which is what a wheel, a
  propeller or a radar needs so that it does not pause once a turn.
- `glow` lights a colour from within, `{ "palette index": 0 to 1 }`, so a lamp or
  a window stays bright in shade. It lights nothing around it; add a light for that.
- `title`, `kind` and `credit` are as for a mesh. A model and a mesh may not share a name.

The bake **refuses** an unknown field, more than 64 parts or 512 solids, a
reference to a part or mesh that is not there, and a plate that is not convex.
`glyph budget` counts each drawn part as one mesh.

## Actor — `assets/actors/<name>.actor.json` (3D characters)

A gameplay character's **stable visual identity**: a reference to one baked
mesh plus appearance knobs. Actors exist so a 3D cartridge's cast is a
discoverable project artifact instead of literal geometry buried in runtime code. Gameplay tuning —
health, speed, AI — deliberately stays in game code; the actor is appearance
only.

```json
{
  "format": 1,
  "name": "zealot",
  "title": "Zealot",
  "mesh": "biped",
  "scale": 1.0,
  "recolor": { "26": 21, "10": 14 }
}
```

- `format` — schema version, `1`.
- `mesh` — **required**; the name of a mesh or model asset in the same project. Validated at bake time, like level objects.
- `title` (optional) — display name for editors/UI.
- `scale` (optional, default 1, > 0) — uniform scale applied when the actor is
  placed (`GK3.actor(name).place(...)` passes it to `scene.place`).
- `targetHeight` (optional, > 0) — how tall this actor should stand, **in
  metres**, measured on the mesh's own bounding height. The bake divides it by
  the mesh height and writes the result as `scale`, so the console still sees
  only a multiplier. Give `targetHeight` **or** `scale`, never both.
  Prefer it: a scale of `1.5` means nothing without knowing the source model's
  units, which is how a game ends up with a player the same size as its trees,
  while `1.8` is a unit the designer already thinks in (a person 1.8, a door
  2.1, a two-storey house ~6).
- `recolor` (optional) — a palette-index remap applied to the mesh's
  `faceColors` (`"from": to`, both indices within the project's palette).
  **Two actors sharing one mesh and differing only by recolor is the intended
  way to author ranks/variants** without duplicating geometry.

Like every other asset, actors bake into `GLYPH_ASSETS` and are resolved at
runtime by plain cartridge JS (`GK3.actor(name)` → `{ def, handle, scale,
node(), place(node, x, y, z, yaw) }`), so they run on any scene3d console with
no console changes. **Every actor built on a mesh shares that one scene
resource, recolored or not** — the remap rides on the node
(`scene.node(handle, { recolor })`, scene-api-v1.md §Node semantics) and is
resolved at shade time, so a recolored actor costs **zero triangles and zero
resources**, however many nodes instance it.

The asset name (filename stem, kebab-case) is the identity — game code and the
studio address the same actor by the same name.

## Sprite — `assets/sprites/<name>.sprite.json` (2D)

Glyph art an entity is drawn as. Unlike meshes/terrain (which the *console*
rasterizes for 3D), sprites are read at runtime by **glyphkit.js** and blitted
via `screen.*` — 2D cartridges already rasterize themselves, so there is no
console-side sprite renderer. The art/colors encoding is the **same as 3D
billboards** (`spec/scene-api-v1.md` §Billboard): rows of glyphs, one palette
*code* per cell, space = transparent.

```json
{
  "format": 1,
  "name": "coin",
  "fps": 6,
  "frames": [
    { "art": ["o"], "colors": ["Y"] },
    { "art": ["0"], "colors": ["Y"] },
    { "art": ["O"], "colors": ["Y"] }
  ],
  "clips": { "spin": [0, 1, 2] },
  "anchor": { "x": 0, "y": 0 }
}
```

- `frames` — one or more `{art, colors}`. `art` is an array of equal-or-varying
  length glyph rows; a space is transparent. `colors` (optional) mirrors `art`
  cell-for-cell with palette **codes** (hex `0–f` or the mnemonic set
  `k w a d r o y g t b p i R G Y B`; `.`/omitted = white). Codes resolve
  **lowercase hex first, then mnemonic** — so `a`, `b` and `d` are shadowed by
  hex digits 10/11/13; write gray/blue/dimGray as `2`, `9`, `3`. Every other
  mnemonic, including uppercase `B` = brightBlue, resolves as written.
  Projects on the extended palette (manifest `"colors": 32`) may also use the
  uppercase extended codes `K C S Z M A L F D N V W O T P I` (indices 16–31,
  same table as 3D billboards in `scene-api-v1.md` §Billboard).
- `fps` (optional, default 6) — animation rate for time-driven playback.
- `clips` (optional) — named frame-index lists. Covers **stateful** sprites
  (player `alive`/`dead`) and **directional** ones (an 8-heading ship). No
  clips → the whole `frames` list is the default sequence.
- `anchor` (optional) — origin offset in cells; the sprite is drawn at
  `(x − anchor.x, y − anchor.y)`. Default `{0,0}` = top-left.

Sprites are the one universal 2D asset — every 2D cartridge blits glyph art.

## Map — `assets/maps/<name>.map.json` (2D, grid games)

A tile grid: a **legend** mapping single glyph characters to tile definitions,
plus `rows` of those glyphs. Read at runtime by **glyphkit.js**
(`GK.map(name)`). Opt-in — free-space games (vector shooters) use sprites in
their own world coordinates and need no map.

```json
{
  "format": 1,
  "name": "level-1",
  "legend": {
    "#": { "solid": true, "glyph": "#", "color": "orange" },
    "=": { "solid": true, "glyph": "=", "color": "dimGray", "tag": "ground" },
    "o": { "role": "pickup", "tag": "coin",   "sprite": "coin" },
    "g": { "role": "spawn",  "tag": "walker", "sprite": "walker" },
    "P": { "role": "spawn",  "tag": "player" },
    "F": { "role": "goal",   "tag": "flag",   "sprite": "flag" }
  },
  "rows": ["        ", "   o    ", "########"]
}
```

- Legend value fields:
  - `solid` (bool) — contributes to `map.isSolid` (collision), regardless of
    role. Level edges read solid; below the grid reads open (pit).
  - `glyph` + `color` — a **terrain** tile the runtime draws (`drawTerrain`).
    `color` is a full console color **name** (not a code — one per tile type,
    readable in the editor). The classic sixteen are always nameable; the
    **extended sixteen** (`ink charcoal slate silver maroon amber olive forest
    deepTeal navy violet wine brightOrange brightTeal brightPurple brightPink`)
    only under manifest `"colors": 32`, exactly as at the screen API. The bake
    rejects an extended name in a classic-16 project, and says which of the two
    to change — rendering it white would be a silently wrong colour.
  - `role` — a **closed** set: `solid`, `spawn`, `pickup`, `goal`, `hazard`.
    A tile with a `role` is extracted as a spawn point (`map.spawns(tag)`) and
    **not** auto-drawn — the game instantiates an entity (usually a `sprite`)
    there.
  - `tag` — **free-form** label the game reads (`spawns('walker')` vs
    `spawns('player')`). Opinionated where it helps the editor (roles), open
    where games differ (tags).
  - `sprite` — optional editor hint: which sprite asset represents this tile.
- `rows` — array of strings. Glyphs with no legend entry are air (the studio
  warns so a typo'd brush isn't silently lost).
- **v1 is single-layer** (one legend grid). A separate decorative background +
  collision layer is out of scope; sprites cover backgrounds meanwhile.

## Music — `assets/music/<name>.music.json` (chip compositions)

One independently previewable chip composition. Discovered by convention
(no manifest registration); the kebab-case filename stem is its stable code
identity. Authored in **integer ticks with explicit starts** — natural for
a piano roll, and an agent can edit one event without re-summing a whole
channel — then **lowered at bake time** to the device score the console
already plays.

```json
{
  "format": 1,
  "kind": "chip",
  "title": "Combat",
  "tags": ["combat", "high-intensity"],
  "tempo": 138,
  "ticksPerBeat": 2,
  "lengthTicks": 16,
  "tracks": [
    { "id": "drums", "name": "Drums", "wave": "noise", "volume": 0.45,
      "events": [
        { "at": 0, "duration": 1, "note": "k" },
        { "at": 1, "duration": 1, "note": "h" },
        { "at": 2, "duration": 1, "note": "s" }
      ] },
    { "id": "bass", "wave": "triangle", "volume": 0.85,
      "events": [ { "at": 0, "duration": 2, "note": "E2" } ] }
  ]
}
```

- `kind` — required discriminator, `"chip"`. A later DevKit may add a
  separately specified file-backed music kind under the same identity/cue
  model; format 1 deliberately has **no** dormant `file`/codec/streaming
  fields (packaged audio raises codec, size, licensing, and App Review
  questions that get specified when that capability is built).
- `tempo` — 30–300 BPM. `ticksPerBeat` — one of 1, 2, 3, 4, 6, 8, 12, 16,
  24, 32 (music-v2 added the multiples of three; see below). This is
  the composition's authoring resolution, and it is the *only* thing that
  limits how finely notes can be placed: at 32 a note lands on a
  thirty-second of a beat, and lowering carries that through as a fractional
  `beats` value, which the runtime score has always allowed — resolution is
  an authoring-side concern and no console change accompanies any step of
  it (32 was added 2026-07-29 with zero device delta). Because every choice
  is a power of two, raising a composition's resolution is an exact rescale
  (multiply `at`, `duration` and `lengthTicks` by the ratio) that lowers to
  a byte-identical score — the studio's piano roll does exactly this when
  you ask for a snap grid finer than the file currently holds. **Triplets and
  compound meter** get their own resolutions (3, 6, 12, 24) since music-v2:
  a third of a beat has no exact tick on a power-of-two grid, so it needed a
  grid of its own rather than a rounding rule. Rescaling between a power-of-two
  grid and a multiple-of-three grid is not exact and the editor does not
  pretend otherwise.
- `lengthTicks` — the shared loop length. Every track is padded with rests
  to exactly this length at bake time, because **the console loops the
  whole rendered mix at the longest channel** — equal lengths are the only
  honest authoring model. There is **no `loop` field: a score always
  loops** (the device renders one buffer and schedules it looping; there is
  no completion callback). Presence of `loop` is a validation error.
- `tracks` — 1–12 (music-v2 raised the chip from 4 voices to 12). Waves:
  `pulse25`, `pulse50`, `triangle`, `noise` — optional since music-v2 when the
  track names an `instrument`. `volume` 0–1, default 1. Optional `instrument`
  — a **named console voice** (`lead`, `pluck`, `bell`, `nylonGuitar`,
  `violins`, …; see the instruments and music-v2 specs) that supplies the
  track's oscillator, ADSR envelope, vibrato, FM and — since music-v2 —
  its unison, filter, transient and Karplus-Strong parameters. Omitted, or
  `"classic"`, is the voice the chip has always had, and lowers to a
  byte-identical channel. An unknown name is a bake error. **On a noise track
  the same socket names a drum KIT** (`classic`, `tight`, `boom`, `brush`).
- `events` — `{ at, duration, note, velocity? }` in integer ticks;
  **monophonic per track, no overlaps**, must end by `lengthTicks` (or by
  `patternTicks` when the track declares one). `note` is a pitch name
  (`"C4"`, `"F#3"`, `"Eb5"`; A4 = 440, MIDI mapping) or, on the noise
  wave, a drum letter — `"k"`/`"s"`/`"h"` plus music-v2's
  `"o"`/`"t"`/`"c"`/`"r"`/`"m"`/`"x"`. `velocity` is 0–1, default 1. An
  **empty `events` array is a valid, silent track** — new compositions are
  editable from zero.
- **music-v2 additions**, all optional and all detailed in `music-v2.md`:
  score-level `sampleRate` (22050 | 44100), `swing` + `swingUnit`, `effect`
  (`room` | `tape` | `hall`) and `tempoMap` (`[{ atTick, tempo, ramp? }]`);
  per-track `pan` (−1…1), `send` (0…1) and `patternTicks` (a pattern the bake
  unrolls to `lengthTicks`). A composition that uses none of them bakes to a
  byte-identical score.
- `tags` — search/browse metadata for humans and agents; they never
  trigger playback and are stripped from the bake.

**Lowering (bake contract):** `instrument` passes straight through to the
channel (and is omitted entirely when the track is on the classic voice, so
re-baking a pre-instrument composition is a zero-byte diff); events sort by
`at`; gaps become `null`
rests (split at the 64-beats-per-note device cap); ticks convert to beats
(`ticks / ticksPerBeat`); the runtime score id is generated, never
authored: **`${manifest.id}-${name}`** — deterministic, and renaming a
file is visibly equivalent to replacing the playing score. The lowered
score is then checked by the **same validator the emulator and device
apply** (≤12 channels,
≤4096 notes/channel, ≤300 s of integrated wall clock). Nothing bakeable is
unplayable. Every v2 field is emitted only when it says something: `pan: 0`,
`send: 0`, `velocity: 1`, `swing: 0` and a track on the default voice or kit
all lower to nothing at all.

Baked shape: `GLYPH_ASSETS.music.<name> = { name, title, score }` — the
score is ready for `music.play` with zero runtime math.

**Device semantics an editor can rely on:** the console renders the whole
score offline (22050 Hz by default or 44100 when the score asks, **stereo**
since music-v2, channels panned and summed, soft-clipped per side) and loops
the single buffer, so channels never drift. The documented contract is that
re-playing the currently playing id is a no-op; **the device today
restarts the track instead and relies on cartridges to dedup** — use
`GKAudio` (below), which implements the dedup. The studio emulator matches
the device here (it restarts too), so a missing dedup sounds wrong in both
places. (Flagged for the console hardening pass: move the dedup
console-side.)

## Cue map — `assets/music/<name>.cues.json`

Game-defined moments bound to compositions — the deliberate integration
seam between game code and the Music editor. Code asks for a **cue**; the
map decides which composition that means. Swapping a scene's music is a
data edit, and one composition may serve many cues.

```json
{ "format": 1, "cues": { "title": "chant", "exploration": "chant", "combat": "combat" } }
```

Every cue target must name a loaded music asset (bake-time error
otherwise, never a silent device failure). One cue map per project is the
convention (`soundtrack.cues.json`); multiple files merge, and defining
the same cue twice is an error. Baked shape: `GLYPH_ASSETS.cues` =
`{ cue: musicName }`.

**Runtime helper:** `glyphkitAudio.js` (vendored like glyphkit3d.js;
list in `scripts` after `assets.gen.js`) provides `GKAudio.playCue(cue)`,
`GKAudio.playTrack(name)`, `GKAudio.stop()`, `GKAudio.sfx(name)` — cue
resolution plus redundant-play suppression, independent of game state so
calling `playCue` every frame from a state machine is free. Fades,
crossfades, layers, and transition bars are **not** in format 1 — the
runtime API has no primitives for them; they arrive, if ever, alongside
playback primitives that honor them.

## Sound effect — `assets/sfx/<name>.sfx.json`

A one-shot effect in the console's own recipe vocabulary (the same shape
as the 12 built-in `sound.play` effects): sequential segments, phase
carried across them, rendered console-side.

```json
{
  "format": 1,
  "kind": "chip",
  "title": "Plasma zap",
  "segments": [
    { "wave": "square", "from": 900, "to": 240, "duration": 0.09, "volume": 0.16 },
    { "wave": "noise", "duration": 0.05, "volume": 0.2 }
  ]
}
```

- `wave` — `square` | `triangle` | `noise`. `from`→`to` Hz linear sweep
  (`to` defaults to `from`; noise ignores frequency). `duration` seconds.
  `volume` linear gain, default 0.22. `decay` — linear 1→0 fade over the
  segment, default true.
- Limits: ≤16 segments, ≤2 s per segment, ≤4 s per effect, 10–11000 Hz
  (the engine is 22050 Hz mono).
- `GKAudio.sfx(name)` prefers a project effect of that name and falls back
  to the canned console effect. **Studio-plays-today, device-pending:**
  the studio emulator synthesizes project effects; the iOS bridge does not
  expose `__sfxPlay` yet, so on device a project effect is silently
  skipped (never a fault) until the console mirrors it. Ship canned names
  for must-hear moments meanwhile.

**Trust-boundary note (platform plan):** all of this stays declarative
data validated console-side against hard caps — cartridges never gain an
audio-synthesis or IO surface, and the authoring and device bridge API is
unchanged except for the bounded `__sfxPlay` mirror. Files are the one
exception, and they are held to the same idea: a cartridge names a file it
shipped, and the console alone reads, checks and decodes it (below).

## Recorded sound — `assets/audio/<name>.mp3` or `.wav` **[ADDED in DevKit 2.33.0]**

Voices, engines, weather, explosions: anything better recorded than synthesized.
Drop a file in the folder; there is nothing to declare. Baked shape, present
only when a project has one:

```js
GLYPH_ASSETS.clips.engine; // { file: 'assets/audio/engine.wav', seconds: 2.5 }
```

Only that index is baked. The file ships beside the scripts and is fetched when
it is first wanted. Play it with `GKAudio` (`glyphkit-primitives-v1.md`
§GKAudio) or `sound.start` (`runtime-api-v1.md` §`sound`).

- **Names** are letters, numbers, `-` and `_`, up to 64, with no folders inside
  `assets/audio`. Two files cannot share a name. One that matches a canned effect
  replaces it, with a warning.
- **MP3** (Layer III) or **WAV** (plain PCM or float; 8, 16, 24 or 32 bits), mono
  or stereo, 8 to 96 kHz. `.md` and `.txt` files are ignored, so credits can sit
  beside the sounds.
- **Limits:** 8 MiB and 120 seconds a file. The console reads the length out of
  the file before decoding and refuses one that is over, whoever packed it.
- **Memory:** the console holds about 64 MiB of decoded sound, what is playing
  and what is kept ready together, and reloads the rest when needed: a minute of
  stereo is about 23 MiB decoded, and mono is half that. When the sounds that are
  playing leave no room, a loop waits until one of them ends and a one-shot is
  not heard. Two long stereo loops at once are the usual way to get there. A
  single sound within the limits above always plays on its own.
- **A shared link** carries at most 10 MiB for the whole game, so ship speech as
  mono MP3 at 64 to 96 kbps and keep WAV for short sounds and loops.
- **A loop that must not click should be a WAV.** MP3 adds a little silence at
  each end.

Only ship sound you may give away. Speech from a paid voice service needs that
service's commercial licence.

## Level — `assets/levels/<name>.level.json`

A level is one place: land, built pieces, objects, spawns, pickups, triggers and
its complete environment. `format` is **2**. Include at least one of `land`,
non-empty `pieces` or non-empty `objects`. Empty space may contain objects alone.
All positions use local coordinates, Y up. Land's corner, when present, is
`[0,0,0]`. Every authored angle is in **degrees**. `areas` is reserved and
refused; this version does not stream child areas.

```json
{
  "format": 2,
  "land": { "cols": 2, "rows": 2, "cellSize": 20, "heights": [0,1,2,3], "bands": [{"upTo":40,"color":7}] },
  "materials": {"shell":{"color":25,"trim":9}},
  "pieces": [{"type":"wall","at":[0,0,4],"size":[12,3,0.4],"material":"shell"}],
  "objects": [{"mesh":"pine","onLand":[10,12],"rotation":[0,130,0],"alignToGround":0.3,"scale":1.2}],
  "lighting": {"ambient":0.24,"lights":[{"id":"sun","kind":"sun","azimuth":30,"elevation":50,"intensity":0.8}]},
  "sky": {"mode":"day","clouds":true,"driftSpeed":0.03},
  "haze": {"start":260,"end":1250,"density":0.75},
  "day": {"startHour":10,"moments":[
    {"hour":6,"sky":{"mode":"day","twilight":1},"lighting":{"lights":{"sun":{"azimuth":90,"elevation":2,"intensity":0.05}}}},
    {"hour":12,"sky":{"twilight":0},"lighting":{"lights":{"sun":{"azimuth":180,"elevation":60,"intensity":0.8}}}},
    {"hour":21,"sky":{"mode":"night","twilight":1},"lighting":{"lights":{"sun":{"azimuth":275,"elevation":-12,"intensity":0}}}}
  ]}
}
```

### Land

`cols` and `rows` are integers ≥2, `cellSize` finite and positive. `heights`
contains exactly `cols * rows` finite numbers, row-major. Each cell uses the
renderer's two triangles, split along `fx + fz = 1`; queries clamp to the land
edge. `bands` is a non-empty array of `{upTo, color}`, ascending by finite
`upTo`, with palette indices valid for the cartridge. There is no independent
land-size ceiling: land and all resident geometry must fit the scene's budget.

### Built pieces and things

`pieces` contains `floor`, `wall`, `ramp`, `stairs`, `ceiling` or `cover`.
`at:[x,y,z]` is the centre of the underside, `size:[width,height,depth]` is
positive, and optional `yaw` is degrees toward +X from +Z. Ramps and stairs
climb along +Z before yaw. `stairs.steps` is 1–64 (omitted: rise ≤0.3 per step).
A wall's `doors:[{offset,width,height}]` cut real openings; offset is across X.
Openings must stay within the wall, not overlap, and admit the character.
`solid:false` omits collision; `visible:false` omits rendering. `id`, `layer`
and `material` are optional. A named material must exist in `materials`.

Materials map names to `{color, alt?, trim?, tile?}`; palette indices are
checked. A piece defaults to its type's material or color 2 with tile 2.
`alt` checkerboards horizontal surfaces; `trim` colors edges and stair risers;
positive `tile` controls subdivision so local lights can shade a large face.

`bounds`, when supplied, is `{minX,maxX,minY,maxY,minZ,maxZ}`, finite with each
minimum below its maximum. Geometry and thing origins must be within it.
`body` optionally overrides `{radius:0.35,height:1.8,stepHeight:0.4,slopeLimit:1}`
for the playability checks.

`spawns` are optional `{id?,team?,at,yaw?,free?}`. Walking spawns need supporting
land or a piece within 1 unit below and body clearance/headroom. `free:true`
skips these checks for flying things. Pieces without spawns produce a warning.
`pickups` are `{id?,kind,at,yaw?,respawn?,...}`; `kind` is a non-empty string,
positive `respawn` is seconds; other gameplay fields such as `amount` survive.
Buried pickups warn. `triggers` are `{id?,at,size,yaw?}` volumes, underside
anchored. IDs must be unique within each kind.

### Objects

An object names a mesh or model asset with `mesh`. Its placement is exactly one
of `at:[x,y,z]` (fixed model origin) or `onLand:[x,z]` (requires land).
`scale` defaults to 1, finite and strictly positive with no upper bound.
`rotation:[X,Y,Z]` defaults to zero, each in `[-180,180)`, matrix **Ry·Rx·Rz**.
The model's original pivot never moves. Handles may turn indefinitely; writers
normalize the stored angles.

On land, omitted `lift` means automatic rest: transform every rest-pose vertex
by rotation and scale and set origin Y to
`max(land.heightAt(x+dx,z+dz)-dy)`. No vertex is below its land and at least one
touches. Recompute when land, model, placement, rotation or scale changes.
An explicit finite `lift`, **including 0**, instead sets origin Y to the land
under the origin plus that offset. Negative offsets sink objects.
`alignToGround` is on-land only, 0–1, default 0. Blend world up toward the exact
face normal by that amount and normalize, then pre-multiply authored rotation
by the shortest up-to-normal rotation. Lower the final matrix to the console's
yaw/pitch/roll; at a pole fix roll to 0 and assign the remaining turn to yaw.
`lift` and `alignToGround` are refused on fixed `at` objects. Objects are visual;
they do not create solid colliders. LOD chains and models keep their references.

### Lighting, sky and haze

`lighting` replaces the whole rig. Its settings are `ambient` (0–1, default
0.25), `exposure` (≥0, default 1), `shadeInHue` (boolean, default false), and
`lights` (an array, empty stays empty). Omitted lighting uses the console's
initial rig: ambient 0.25, exposure 1, shadeInHue false, sun azimuth 0,
elevation 45, intensity 0.75. Up to 64 lights may be declared; eight shade a
frame under the Scene API's selection policy.

Each light needs a unique non-empty `id` and `kind`: `sun`, `directional`, or
`point`. One sun at most. A parallel light's `azimuth` defaults to 0 and its
`elevation` to 50 (−90 through 90); azimuth 0 faces +Z and increases toward +X.
These angles point **toward the source**; negate the direction for the renderer.
The sun is always sent first, even at zero intensity, so its sky disc follows
it. Point lights have `at:[x,y,z]` and positive `range`. All lights have finite
`intensity` ≥0, default 1. Colored lights are outside this format.

`sky` takes `mode` (`day`, `night`, `overcast`, default day), `twilight` (0–1,
default 0), `stars`, `moon`, `clouds` (booleans, default false), `driftSpeed`
(≥0, default 0), `starSize`, `starDensity`, `moonSize`, `sunSize`, `cloudSize`
(positive, default 1). Drift is elapsed seconds × driftSpeed; it is independent
of clock hour. Omitted sky clears it.

`haze` is the Scene API fog configuration: `start` (≥0, default 0), `end`
(required, greater than start), `density` (0–1, default 1), optional `color`
(palette index or null) and `luminance` (0–1 or null). Null or omitted anchors
follow the current sky. Omitted haze clears it.

### The day

`day.startHour` defaults to 0 and lies in `[0,24)`. `moments` is an array of
unique hours in `[0,24)` with partial `sky`, `lighting`, and `haze` settings.
Sky/haze tracks need their base section. Unknown settings or light IDs are
errors. Moment `lighting.lights` is an **ID-keyed object**, never an array;
light kind and id cannot change. Point position and range may be keyed.
Parallel light azimuth and elevation are keyed together as one direction.
`driftSpeed` cannot change through the day.

Each setting has its own sparse track. Zero keys: hold the base. One key:
hold that value all day. Multiple keys: cyclic interpolation, including across
midnight. Preserve explicit values equal to the base: they bring a setting
back. Numbers interpolate evenly. Directions slerp along the shortest arc,
including over the zenith; exactly opposite adjacent directions need an
intermediate key. `mode`, `stars`, `moon`, `clouds`, `shadeInHue` and haze
`color` hold until the next key naming them. Null haze anchors hold until the
next key as well. Haze end must exceed start throughout the day.

The game owns time. Loading compiles tracks once; nothing advances by itself.
`level.look(hour,seconds)` applies the complete sampled environment and only
submits changed sections. It clears absent sky/haze, restores omitted lighting,
and re-applies after a scene reset or another environment write.
`level.look()` uses the opening hour; `level.sampleLook(hour,seconds)` returns
independent plain authored data, including sky drift, safe to change.

### Authoring and packaging

`glyph bake`, `glyph check` and `glyph pack` validate this format using the
shipping runtime. Referenced models/meshes must exist. Land, piece and object
geometry share scene budgets; repeated objects share geometry and cost one
node each. An authored look/day no game script applies warns. Credits use the
same `credit` block as meshes and flow into the packed manifest.

`glyph level convert <file.terrain.json|file.level.json> [--out FILE]` converts
format 1 authoring files. Terrain conversion writes to `assets/levels/`, keeps
the source for review and refuses to overwrite an existing destination; remove
the terrain source after updating game code to `GKLevel.load` and `look`.
Level conversion replaces the named source unless `--out` is supplied. Converted
angles round to three decimals. Level writers use two-space JSON, one land row
per line in `heights`, numeric vectors inline and short placement/light records
on one line (about 160 columns); unknown JSON fields are preserved.
Terrain sources are refused by bake with one actionable message. Bundle readers
still accept old paths in already packed cartridges, which carry their own
runtime scripts. Conversion never rewrites game-owned clocks or drawing code.

## Data — `assets/data/<name>.data.json` (the generic kind)

Any JSON value, baked **verbatim** into `GLYPH_ASSETS.data.<name>` and read
back with `GK.data('<name>')`. Every other kind here is a format the runtime
interprets; this one is whatever the game says it is — a wave table, a chapter
list, a dialogue tree, a tuning table.

```json
{ "run": 17, "coyote": 0.09, "ranks": { "grunt": { "hp": 30 }, "elite": { "hp": 45 } } }
```

- Limits: nesting ≤ 16 levels, and no size limit of its own. It bakes into
  `assets.gen.js`, which the console parses on every boot and which counts
  toward the 8 MiB all scripts share, so keep out what the game doesn't use.
- Source files do **not** ship in the `.glyph` (the baked values do), the same
  as music and sfx.
- **This is the tuning path.** Edit `assets/data/<name>.data.json`, the dev
  server re-bakes on save, and
  `GK.tune(table)` merges it onto the game's tuning table — see
  `sprite-map-api-v1.md` for `GK.data` / `GK.tune`.

## Baking (why 2D assets become JS)

The console bridge has **no runtime file IO** — a cartridge cannot read a
bundled `.json`. So `glyph dev` / `glyph pack` **bake** `assets/**/*.json` into
`assets.gen.js`, a plain script defining a frozen `GLYPH_ASSETS`, listed in the
manifest `scripts` before `main`. This is the same "studio bakes; console runs
the baked result" contract as 3D, for a device that only ever runs JS. The bake
is idempotent (unchanged content isn't rewritten) so editing assets doesn't
loop the dev-server watcher.

## Manifest `credits` (packaging contract)

The field is specified in `manifest-v1.md`; what follows is how the asset
pipeline fills it. `manifest.json` carries an **optional `credits` array** the
console can render as a credits page (aligned with the manifest v2 direction in
the platform plan; the field is additive and ignored by format-1 consoles):

```json
"credits": [
  { "title": "Pine Tree", "author": "Quaternius", "source": "https://…", "license": "CC0" }
]
```

**`glyph pack` aggregates every asset `credit` block into `credits`
automatically** (merged with any hand-written entries, deduped by
title+author+source). Attribution is carried by tooling, not by memory.

## Version compatibility

The rules above are stated in the present tense and are what every current
implementation does. This appendix records what changed, for anyone reading an
older cartridge or an older console. **An asset written to any earlier revision
still bakes and still renders correctly.**

| revision | change |
|---|---|
| DevKit 2.40.0 | **Manifest `eachFrame`**: `"clear"` wipes `screen` and `hud` before each frame's `update`; `"keep"` leaves the last picture. `glyph check`, `run`, `pack` and `dev` require one of the two. Players treat an absent value as `"keep"`, so a cartridge packed earlier behaves as before. A console predating this mint ignores the field and keeps the picture, so a `"clear"` cartridge that relies on the wipe leaves stale cells there. Core stays at 1.0. |
| DevKit 2.42.0 | **Level format 2**: one place carries land, pieces, fixed or land-planted objects, lighting, sky, haze and sparse day tracks. `GKLevel.load`, `heightAt`, `look` and `sampleLook` own it; refresh `glyphkitLevel.js` and `glyphkit3d.js` together. `GK3.terrain` is removed. Source files use degrees, +Z azimuth and explicit placement. Omitted on-land `lift` rests transformed vertices automatically; an explicit number, 0 included, sets the origin offset. `glyph level convert` preserves format 1 placement and rigs; terrain source files are refused at bake. Already packed cartridges retain their own runtime and old file paths. Mesh/model `kind` is authoring metadata for object categories and is stripped at bake. **Studio pictures itself:** `glyph screenshot` gives a PNG of the whole Studio window, and `glyph screenshot --game` the running game alone. A game whose guidance predates this gets the window from the address it already knows. **Fitted titles**: `GKHud.fitTitle`, and declared screen titles fitted when the cartridge carries the `ansi-shadow` face. Fitted titles in the solid faces draw with no plate unless the screen declares one. Runtime script only: a console predating the mint runs it unchanged, because the faces travel in `fonts.gen.js`. A cartridge without that face, or with a screen `face` or `scale`, draws as before. **Live generation, binary data files, background compute, fast dynamic 3D, generated sound, and binary world saves:** cartridges may package uncompressed binary data under `assets/data/` (read whole or by byte range via `files.*`), declare `"compute"` and `manifest.workers` for sandboxed background workers (`compute.spawn()`), create large meshes mid-run or amortized via `scene.stageMesh()`, bend vertices/colors in place via `scene.updateMeshVertices()`/`scene.updateMeshColors()`, blit fast glyph arrays via `screen.blit()`, synthesize clips and continuous worker-attached PCM streams (`sound.reserveClip()`/`sound.createStream()`), and persist quota-controlled transactional binary world checkpoints (`saves.*`), with alternating durable manifests, immutable blobs, serialized operations, explicit read failures, exclusive writer ownership, and bounded save draining. Generated clip registrations pin decoded space until freed; streams negotiate the actual output sample rate, refuse opening writes, bound fallback queues, preserve gain on resume, ignore invalid/unaligned PCM bytes, and explicitly shut down their processor. Save directories use one injective scope encoding, including guest scopes. The Player caps guest binary file bytes at a provisional 128 MiB across the origin, evicts closed guests least recently played with text saves, and protects loaders/open games/writers across tabs. Provisional save limits also bound 512 keys, 1,024 staged operations, 128 KiB manifests and physical blob storage; startup/discard/close sweep orphans, faults revoke saves, and a complete drain has one deadline. Binary saves are unreleased; this mint replaces their initial format without migration. Local data is CRC-verified in 64 KiB chunks before code runs; data-bearing large bundles get a v3 actual-content SHA-256 identity, while legacy and sound-only v2 identities stay unchanged. Local data entries must be ZIP-stored; compressed data slices are refused instead of inflating outside their byte reservation. Catalog data ranges use release-keyed OPFS caching and exact bounded HTTP responses; offline-ready includes complete binary coverage. Runtime memory and queue budgets are provisional until profiled on real mobile devices. Core stays at 1.0; `"compute"` is a new optional profile. |
| DevKit 2.41.0 | **Wording and the publish check**: maker-facing docs, skills, starters and the intake brief call the companion the droid (code names, stored keys and field names are unchanged, and a brief saved under the earlier heading still opens). `glyph check --publish` now requires a manifest `sticker`. The audio guide describes the Music tab as it is. No file format or runtime behaviour changes, so a console predating this mint runs these cartridges as before. |
| DevKit 2.39.0 | **Multi-level scenes**: `scene.reset()` clears all nodes and resources across CPU and GPU renderers, returns lighting, fog, sky and camera to starting defaults, advances released handle generations, and re-opens bulk creation until the next `scene.draw()`; `scene.stats().resets` counts resets. `GKLevel.load` returns `meshes` and an idempotent `unload()` that frees only that level's nodes, meshes and colliders in a shared world; `GK3` and `GKModel` handle caches stay current automatically across `scene.reset()`. `glyph budget` evaluates each level individually alongside shared assets. Purely additive; feature-detect `typeof scene.reset === 'function'` on older consoles and refresh `glyphkit3d.js`, `glyphkitLevel.js` and `glyphkitModel.js` together. Core stays at 1.0. |
| DevKit 2.37.0 | **Models as assets.** `assets/models/*.model.json` (§Model), stood up by `GKModel.create('<name>')`; `GK3.mesh`, `scatter` and actors accept one by name. `GKModel` gains `lathe` and `plate` solids, `turn` and `mirror`, looks, `glow`, clips that keep one speed (`ease: false`), `flatten` and `merge`. All of it is vendored GlyphKit: refresh `glyphkit3d.js` and `glyphkitModel.js` together. No new host API; Core is unchanged. |
| DevKit 2.33.0 | **Recorded sound and a camera that rolls.** `.mp3` and `.wav` files in `assets/audio` (§Recorded sound), played by `sound.start/set/stop/load` and `GKAudio.start/load/seconds`; `GKAudio.sfx` and `playAt` find them by name. `scene.camera` takes an optional up direction, and `GK3.orientation` keeps a craft and its camera in agreement through loops and rolls. All additive and feature-detected: an older console is silent where a recording would play, and ignores the up direction. Core stays at 1.0. |
| DevKit 2.32.1 | GKNet prediction freezes after 0.5 seconds without authority; `maxStallSec` tunes the limit and `packet(input)` allocates sequences without movement. Older vendored helpers predict without a stall cap and lack `packet`; refresh `glyphkitNet.js` together with game code using it. No new host API; Core stays at 1.0. |
| DevKit 2.32.0 | **Multiplayer v2 & First-person primitives**: `glyphkitNet.js`, realtime streams and diagnostics, plus nine FPS GlyphKit scripts (`glyphkit-primitives-v1.md` §First-person and combat primitives), the `fps` template and the level asset (§Level). Additive host surfaces: `input.mouseX/mouseY/mousePadX/mousePadY/mouseAim`, `sound.play` `mix` (`gain`/`pan`), and manifest `controls`. `GK3.moveSlide` no longer tunnels on long moves or creeps past `slopeLimit`. Core stays at 1.0. |
| DevKit 2.31.0 | Droid v2 and glyphkitDroid.js. Earlier droid clients reject version 2 before play. Core 1.0 is unchanged. |
| 2.30.0 | Core 1.1 game-selected cell widths and independent readable HUD grid. Clients implementing only 1.0 refuse before evaluation; Core 1.0 is unchanged. |
| 2.29.0 | Core 1.1 device display: bounded glass resolver, live viewport/HUD and resize lifecycle. Clients implementing only 1.0 refuse before evaluation; fixed/scalable cartridges retain 1.0 behavior. |
| node-recolor revision (`scene-api-v1.md` v1.1) | A recolored actor costs **zero triangles and zero resources** — the remap rides on the scene node and resolves at shade time. Before it, `GK3.actor` built a *derived mesh* per recolored actor and charged it in full against the scene's triangle budget; one shipped cartridge spent 49% of its budget on those copies. `GK3` still falls back to that path when it detects a console predating the revision, so old consoles keep rendering the right colors — they just keep paying for them. |
| DevKit 2.21.0 | **The `lod` block** (§Mesh LOD chains) added to `.mesh.json` — additive and inert plain text in format 1, like `tilt`, `lighting` and `sky` before it. A mesh without one bakes and renders byte-for-byte as it always did; a console predating `scene.lod` draws level 0 and ignores the chain. `glyph asset import --lod` generates chains with measured errors; `glyph asset lod` re-measures them. |
| DevKit 2.22.0 | **music-v2** (`music-v2.md`) — the score gains up to 12 channels, 300 s, triplet `ticksPerBeat`, per-note `velocity`, per-channel `pan` and `send`, score-level `swing`/`swingUnit`/`tempoMap`/`effect`, six more drum letters and four drum kits, and 25 more instruments. Every one of them is **optional and additive inside score format 1** — the format number did not move, because a v1 score is a v2 score with the new fields absent, and absent means the branch is skipped rather than neutralized. The graceful-nothing direction is the one music-v2 §Versioning states: a console predating the mint plays a `pan` in mono, a `velocity` at full, a kit as `classic` and an unknown drum letter as the rest it always was. The *limits* are the exception and are not gracefully ignored — a score that actually uses more than 4 channels, longer than 120 s, or a triplet `ticksPerBeat` is a v2 score, and the console it needs is one at this DevKit or later. |
| DevKit 2.23.0 | **`input.controls()`** (`runtime-api-v1.md` §Input) — `'touch'` or `'gamepad'`, which physical controls are driving the console. The console has answered it since 2026-08-12; this mint is the studio catching up, so what moved is the *emulator and the spec*, not the contract. Additive and label-only: a cartridge that never calls it is unaffected, and one that does must feature-detect (`input.controls ? input.controls() : 'touch'`) because a console or studio predating its own side of this is missing the method entirely — calling it bare faults rather than degrading. Nothing a replay or a score may branch on, so a cartridge reading `'touch'` on an older host plays identically and only prints different button names. |
| DevKit 2.24.0 | **The `"pixel"` capability** (`manifest-v1.md` §Pixel mode) — `screen.set`'s `bg`/`fg` render as solid color blocks instead of glyph + tint, at `pixelResolution: "full"` (default) or `"half"`. **Not gracefully-nothing like the rows above: a console build that predates the console-side change refuses to load a `"pixel"` cartridge outright**, same as any other unrecognized capability (§Capabilities) — there is no fallback render, because rendering it as glyphs would draw a wall of the default char (space) tinted by whatever `fg` a pixel-only cartridge never bothered to set, which is a worse failure than a clear launcher refusal. Ship a `"pixel"` cartridge only once every console it targets has the capability. `pixelResolution` itself *does* degrade gracefully — an absent or unrecognized value reads as `"full"`. |
| DevKit 2.25.0 | **`runtime-api-v1.md`** makes the existing glyph-mode prelude, lifecycle and frame loop normative and corrects the minimum-player and emulator-fidelity summaries. This mint changes no runtime behavior and requires no new console feature: a console predating it continues to expose the behavior it already implemented. Compatibility for an individual optional method or capability remains governed by the mint that introduced that feature. |
| DevKit 2.26.0 | **Glyph mode is the only display mode.** The `"pixel"` capability and the `pixelResolution` manifest field are removed, and so are the never-admitted native-3D surfaces (textures under `assets/textures/`, and `uvs`/`materials`/`faceMaterials` on a mesh). `glyph pack` now refuses `"pixel"` as an unknown capability, exactly as it refuses `"native3d"`. A console that predates this mint still loads a `"pixel"` cartridge and draws it as blocks; one built after it refuses that cartridge at load, like any other unknown capability. No glyph-mode cartridge is affected: nothing it can call or declare changed, and the conformance fixtures did not move. |
| DevKit 2.27.0 | **Cartridge spec 1.0** (`cartridge-spec-v1.md`): a cartridge spec version separate from the DevKit version, a Core plus the optional Scene3D, Audio and Multiplayer profiles, the language pinned at ECMAScript 2022, and the manifest's optional `spec` and `profiles` fields. `api.json` lists the runtime surface. `glyph pack` now stamps `spec` and `profiles` into every packed manifest, and refuses a malformed or too-new `spec`, an unknown profile, or a `profiles` list missing a capability's profile. A console predating the mint ignores both fields as unknown keys and runs the cartridge as before; nothing about an existing cartridge's behavior changes. A client claiming spec 1.0 refuses, before running any code, a cartridge declaring a newer spec or a profile it lacks. |
| DevKit 2.29.0 | **Core 1.1 player choices**: `droid.ask` and registered `cartridge.droid.answer`, semantic answer inputs and deterministic traces. Older runtimes lack the global; feature-detect before calling. Required gates still need a droid world effect. |
| DevKit 2.28.0 | **Core 1.1 Droid API contract**, declaration schemas and conformance cases. Omitted `spec` stays 1.0; tooling validates explicit 1.1 declarations. Existing clients advertise only their implemented level and refuse 1.1 before script evaluation until the controller ships. No runtime effects are added by this mint. |
