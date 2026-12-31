# Cartridge manifest — v1 (normative)

Status: **normative spec.** `manifest.json` is the first thing the console
reads and the only file it *must* understand before running any cartridge
code. This document is the studio-side reference for every field.

```json
{
  "format": 1,
  "spec": "1.0",
  "profiles": ["scene3d"],
  "id": "my-game",
  "title": "My Game",
  "description": "One or two sentences shown in the launcher.",
  "runtime": "realtime",
  "eachFrame": "clear",
  "version": "1.2.0",
  "developer": "Intrinsic Labs",
  "genre": "FPS",
  "sticker": { "art": ["  ##  "], "colors": ["..ZZ.."] },
  "main": "main.js",
  "scripts": ["assets.gen.js", "glyphkit.js", "world.js"],
  "screen": { "width": 144, "height": 48 },
  "display": "scalable",
  "capabilities": ["scene3d"],
  "colors": 32,
  "palette": ["#000000", "…30 more…", "#ffe9c2"],
  "fonts": ["ansi-shadow"],
  "credits": [{ "title": "Pine Tree", "author": "Quaternius", "license": "CC0" }],
  "haptics": { "buttons": "standard", "trackpadSurface": "off", "stick": 0.5 },
  "audience": { "hazards": "none", "reading": "none", "failState": "none" }
}
```

## Fields

| Field | Required | Notes |
|---|---|---|
| `format` | yes | Manifest schema version. Use `1`. The console refuses a format newer than it understands — see [Format versioning](#format-versioning). |
| `spec` | no | The cartridge spec version the cartridge was written for, a `"MAJOR.MINOR"` string. Absent → `"1.0"`. A client refuses a cartridge whose major differs from its own or whose minor is higher. `glyph pack` always writes it. See [Spec version and profiles](#spec-version-and-profiles). |
| `droid` | no | Core 1.1 policy: mode, reason, required gates and bounded declarations. See [Droid policy](#droid-policy-droid). |
| `profiles` | no | The optional spec profiles the cartridge needs: any of `"scene3d"`, `"audio"`, `"multiplayer"`. Core is implied and never listed. Absent → the profiles `capabilities` imply. A client refuses a cartridge naming a profile it lacks. `glyph pack` always writes it. See [Spec version and profiles](#spec-version-and-profiles). |
| `multiplayer` | no | `{ "network": "anywhere" }` (what you get by leaving it out) lets players join from the same network or over the internet with a code. `{ "network": "local" }` keeps play to consoles on the same network. Needs the `"multiplayer"` capability. DevKit 2.35. See [the wire spec](multiplayer-wire-v1.md#same-network-play). |
| `id` | yes | The game's permanent identity: lowercase words joined by hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`), at most 64 characters, not starting with `share-` or `local-`. It owns a player's saves. **Never change it after release, and never reuse it for another game.** `title` can change at any time. `glyph check` and `glyph pack` refuse an id outside this rule. |
| `title` | yes | Launcher row text. ≤256 characters, non-empty. |
| `description` | yes | Shown in the cartridge's Info screen. |
| `runtime` | yes | `"realtime"`. (`"turnBased"` decodes but is not listed in the launcher — don't ship one; the studio warns.) |
| `eachFrame` | to build | `"clear"` or `"keep"`: what the console does with the last picture before each frame. There is no default; `glyph check`, `run`, `pack` and `dev` refuse a manifest without it. A player treats an absent or unreadable value as `"keep"`. DevKit 2.40. See [Each frame](#each-frame-eachframe). |
| `main` | no | Entry script, default `"main.js"`. |
| `scripts` | no | Ordered supporting scripts evaluated **before** `main` in the same JavaScript context. Do not repeat `main` here. Generated scripts (`assets.gen.js`, `fonts.gen.js`) and vendored runtimes go here, before your own code. |
| `screen` | no | Character grid, default 72×24 — which fills the 3:2 bezel exactly; anything else letterboxes (fine, and it looks intentional). A new 3D cartridge starts at 144×48 with `"display": "scalable"` and `"colors": 32`; a coarser grid is an art choice. Keep the aspect near 3:2. |
| `display` | no | Whether the console may render this cartridge at a finer grid than it was authored at: `"fixed"`, `"scalable"`, or Core 1.1 `"device"`. Absent → inferred from `capabilities`. See [Display class](#display-class-display). |
| `capabilities` | no | Opt-in console features — see [Capabilities](#capabilities). |
| `colors` | no | Palette width: `16` (classic, the default) or `32` (extended). Any other value is refused. See [Palette](#palette-colors-and-palette). |
| `palette` | no | The cartridge's own 32 screen colors. See [Palette](#palette-colors-and-palette). |
| `fonts` | no | Display faces from the studio's font catalog, by name. Managed with `glyph font add`; the glyph data is baked into `fonts.gen.js`, which must also be listed in `scripts`. See `glyphkit-primitives-v1.md` §display type. |
| `credits` | no | Attribution entries (`{ title, author, source, license }`) the console can render as a credits page. `glyph pack` aggregates every asset `credit` block into this array automatically — see `asset-formats-v1.md` §Manifest `credits`. |
| `version` | no | The cartridge's own version string, e.g. `"1.2.0"`. Free-form, ≤32 characters. Shelf metadata — see [Shelf metadata](#shelf-metadata). |
| `developer` | no | Who made it, as you want it read. ≤128 characters. Not a verified identity. |
| `genre` | no | Short genre label, e.g. `"FPS"`. ≤64 characters. |
| `sticker` | no | The cartridge's own cover art for the launcher's cartridge graphic — glyph rows plus palette codes. See [Sticker](#sticker). |
| `haptics` | no | Per-category override of the console's built-in haptics: `"standard"`, `"off"`, or a number (intensity multiplier — `0.5` = half). Categories: `buttons`, `trackpadSurface`, `stick`, `rumble` (the game-driven `haptics.rumble()` API — the player-facing scale/mute for it). An unknown category, or a value that is neither `"standard"`, `"off"`, nor a finite non-negative number, is refused by `glyph pack`. Omit unless the game has a reason (a horror game silencing the pads, a racing game boosting stick buzz). Not emulated in the studio — there is no hardware. |
| `controls` | no | What the game needs from desktop input devices: `{ "pointerLock": true }` captures the mouse. See [`controls`](#controls--mouse-capture). |
| `audience` | no | Who the game is for — `hazards`, `reading`, `failState`. Specified as a launcher badge; not yet decoded by the console (studio-only today). See [`audience`](#audience--who-the-game-is-for). |

**Console-decoded vs tooling-only.** The console decodes `format`, `id`,
`title`, `description`, `main`, `scripts`, `runtime`, `screen`, `display`,
`haptics`, `capabilities`, `colors`, `palette`, `version`,
`developer`, `genre`, `sticker`. `eachFrame` is read by the web player,
Studio and `glyph run`; the console's decode is owed, and until then a console
behaves as `"keep"`. `spec` and `profiles` are read by every
client that claims cartridge spec 1.0. Today that is the web player, which
refuses at load, and Studio, whose validator refuses before `glyph dev`,
`glyph run` or `glyph pack` runs any code. The console's decode is owed. `fonts` and `credits` are packaging
contracts: the studio consumes them at bake/pack time, and the console's
decode ignores unknown keys, so they are additive and safe. Anything you
invent yourself is likewise ignored — the manifest is not a scratchpad the
runtime can read back (there is no manifest bridge; a cartridge that wants
its own config puts it in a script).

**`audience` is specified but not console-decoded yet** — see
[`audience`](#audience--who-the-game-is-for) for the current split between
what the studio does with it and what the console has yet to build.

## Each frame (`eachFrame`)

**[DevKit 2.40.0]** The screen is a grid that holds what was last written to each
cell, and a 3D pass with no sky writes only the cells its geometry covers. So
every cartridge says what happens to the picture between frames:

```json
"eachFrame": "clear"
```

- **`"clear"`** — the console wipes `screen` and `hud` once before each frame's
  `update`, exactly as `screen.clear()` and `hud.clear()` would. Anything drawn
  lasts one frame. A 2D backdrop drawn before `scene.draw()` shows through the
  cells the 3D pass leaves. **Choose this unless the game depends on the last
  picture.**
- **`"keep"`** — the last picture stays until the cartridge draws over it or
  clears it. For trails, and for games that redraw only what changed.

It applies to 2D and 3D alike. A sky is a separate choice made while the game
runs (`scene-api-v1.md` §Sky) and works under either.

Under `"clear"`:

- The wipe happens once per frame, however many `update` calls the frame runs,
  and only on a frame that runs the cartridge: a paused or suspended game keeps
  its picture.
- Anything drawn in `reset()` or in a callback between frames (`onMusicLooped`,
  `onPauseOption`, `onViewportChanged`) is wiped before it is seen. Draw from
  `update` or `render`.
- A picture drawn only from a fixed-step loop flickers on frames that run no
  step. Draw in `render`, which runs every frame.
- A fill that means something, such as `screen.clear('.', 'navy')`, is still
  drawing: call it every frame.

**Building requires the choice.** `glyph check`, `run`, `pack` and the dev
server refuse a missing or unknown value. **Playing never does:** a player runs
a `.glyph` without the field, or with a value it cannot read, as `"keep"`.

## Format versioning

`format` is the number the console checks *before* anything else: it refuses
a cartridge whose format is newer than it understands, because a newer format
may mean the file it is holding is not the file it thinks it is.

That check is why **the format stays `1` while fields are merely added.** Every
optional field on this page — `capabilities`, `colors`, `palette`, the shelf
metadata below — is safe for a console that has never heard of it: unknown
keys are ignored, and the cartridge still runs, minus a decoration. Bumping to
`format: 2` for those would do the opposite of what a version bump is for — it
would make every already-shipped console *refuse* a cartridge it could have
run perfectly.

So the rule, and the deviation from the platform plan's "additive under a
format bump" wording, is:

- **Additive, ignorable fields ship under `format: 1`.** Old consoles skip
  them; the studio validates them so authors still find their typos.
- **`format: 2` is reserved for the change that genuinely breaks old readers**
  — the trust-state migration (package signature / `packageHash`, publisher
  identity, `contentRating`, privacy declaration) together with the closed
  asset payload it rides with. That one is deliberately *not* ignorable: a
  console that skipped a signature would be reading a claim it cannot check.
  It is App-Review-gated and frozen only after confirmation.
- **v1 manifests load forever.** There is no migration to run and none
  planned; a cartridge written the day the console shipped still loads.

**Reserved names.** `audience` is now specified — see
[`audience`](#audience--who-the-game-is-for). `publisher`, `contentRating`, `privacy`, `packageHash` and `signature`
are reserved for the trust-state work above; `developer` here is a *display*
name, and deliberately not `publisher`, which will mean a verified identity.

## Spec version and profiles

`spec` and `profiles` say which cartridge spec a cartridge needs. The rules
are normative in `cartridge-spec-v1.md`. This section covers only the manifest
side.

```json
"spec": "1.0",
"profiles": ["scene3d", "audio"]
```

- **`spec`** is a JSON string `"MAJOR.MINOR"`. A number is refused, because
  `1.10` and `1.1` are the same number. An absent `spec` means `"1.0"`, so
  every manifest written before the field existed is a 1.0 manifest.
- **`profiles`** lists optional profiles only. Core is implied and is never
  listed. An absent `profiles` means exactly the profiles `capabilities`
  imply: `"scene3d"` implies `scene3d` and `"multiplayer"` implies
  `multiplayer`. Other capabilities imply none, and `audio` is never inferred.
- When `profiles` is present it must include the profile each declared
  capability implies. `glyph pack` refuses a `"scene3d"` capability without
  `"scene3d"` in `profiles`, an unknown or duplicate profile, a malformed
  `spec`, and a `spec` newer than its DevKit implements.
- **`glyph pack` stamps both.** The packed manifest always carries them. A
  declared value is kept. An absent `spec` becomes `"1.0"` forever, regardless of the
  packing DevKit version. Absent `profiles` become the inferred set plus `audio` when the
  cartridge bakes chip music, SFX or cues.

These are additive fields under `format: 1`, for the reason
[Format versioning](#format-versioning) gives. A client that predates them
ignores them and runs the cartridge as it always did.

## Shelf metadata

`version`, `developer`, `genre` — three optional one-line labels the launcher
can print next to a cartridge. They exist so a sideloaded cartridge can say
about itself the small things a store listing says about a catalog title.

- **The console repeats them; it does not verify them.** They are the author's
  sentences, exactly like `description`. Verification is the trust-state
  work's job, not a check that is trivial to route around.
- **A label that is empty or over its limit is treated as absent** rather than
  refusing the cartridge — this is decoration, and a cartridge that won't load
  is a worse outcome than a shelf row missing a genre. `glyph pack` errors on
  both cases, so the author hears about it at pack time rather than by
  squinting at the shelf.

## Sticker

The cartridge's own cover art, drawn on the launcher's cartridge graphic. Up
to **30 columns × 7 rows**.

```json
"sticker": {
  "art":    ["  ##  ", " #### "],
  "colors": ["..ZZ..", ".ZZZZ."]
}
```

The encoding is the one sprites and 3D billboards already use
(`asset-formats-v1.md` §Sprite, `scene-api-v1.md` §Billboard), so the art
editor, the codes in your head, and the cartridge's own `palette` all carry
over:

- `art` — rows of glyphs, top row first. A **space is transparent** (the
  launcher's own graphic shows through). Rows may be ragged; each is at most
  30 cells, and there are at most 7 of them.
- `colors` — optional, mirrors `art` **cell for cell** (same row count, and
  each row the same length as its art row). Codes are the palette codes: hex
  `0–f`, the mnemonics `k w a d r o y g t b p i R G Y B`, `.` = white, plus
  the uppercase extended set `K C S Z M A L F D N V W O T P I` for cartridges
  that declare `"colors": 32`. Omit `colors` entirely for white art.
- Codes name palette **slots**, so a cartridge with its own `palette` gets a
  sticker in its own colors for free.

**Malformed degrades to no sticker.** Too many rows, a row too wide, a colors
grid that doesn't line up, an unknown code, an extended code without
`"colors": 32` — any of these and the *whole* block is dropped, exactly as a
malformed `palette` drops rather than half-applying (`CartridgeSticker`).
`glyph pack` refuses it outright, so this only reaches the device through a
hand-edited, unpacked manifest.

## Scripts

Script paths must be relative, must stay inside the cartridge folder, and may
name subfolders. Supporting scripts and `main` execute as **classic scripts in
one shared context**, in manifest order: no `import`, no `export`, no
`require`. A top-level `const` in one script is visible to the next.

## Package and hardware limits

Enforced at load time by the console and at pack time by the studio, with the
same error wording. Stay below them rather than relying on the fault behavior:

- `manifest.json`: at most 64 KiB.
- All scripts combined, baked assets included, at most 8 MiB. There is no limit on
  how many files that is or how big one of them is: split a game into as many
  small files as makes it easy to work on.
- `id` ≤128 characters, `title` ≤256 characters, both non-empty.
- Fixed/scalable screen: positive dimensions, at most 160 columns, at most 80 rows, and at
  most 9,600 total cells — the **authored** grid. A `scalable` cartridge is
  rendered above these on the console; see [Display class](#display-class-display).
  Device reference grids and bounds use [Device display](device-display-v1.md) limits instead.
- Shelf labels: `version` ≤32, `genre` ≤64, `developer` ≤128 characters. The
  console treats an over-long label as absent; `glyph pack` errors on it.
- Sticker: at most 7 rows of at most 30 cells.
- Total packed bytes: no ceiling is enforced today. The limit is a
  hosted-catalog decision that is not set yet.

## Display class (`display`)

For fixed/scalable cartridges, the console's panel is a fixed piece of glass. Scaling the grid does not make
the screen bigger — it subdivides the same glass more finely, so the picture is
drawn out of smaller cells. For a 3D cartridge that is a resolution increase:
the rasterizer gets more samples and it reads as detail. For a 2D cartridge it
is vandalism — hand-placed glyph art *is* the art, and half-size cells make it
smaller, not better.

So the manifest declares a **class**, never a multiplier:

| `display` | Meaning |
|---|---|
| `"fixed"` | The authored grid **is** the picture. Never scaled. |
| `"scalable"` | `screen` is an *authoring resolution*; the console renders it finer and fills a screen of any shape. What a 3D game gets unless it says otherwise. |
| `"device"` | Core 1.1: `screen` is a reference grid; glass and the game’s `screen.cellWidth` select live dimensions within declared bounds. See [Device display](device-display-v1.md). |

The following scaling policy applies to fixed/scalable cartridges.

**The class says whether; the console says how much.** Today a `scalable`
cartridge runs at ×2. Keeping
the number off the cartridge is what lets that answer change (a denser panel, a
new ruling) without re-packing every cartridge ever shipped. Do not encode a
multiplier in your manifest; there is no field for one, deliberately.

**`screen` stays the authoring truth.** Compose, place and test at the grid you
declare. The packaging limits below still validate the **authored** dimensions —
they are a rule about what a `.glyph` may declare, not about what the engine may
rasterize. The multiplied grid has its own, higher ceiling (320×160, twice the
packaging cap), applied per axis and uniformly.

**A `scalable` game fills the screen [DevKit 2.36.0].** The multiplied grid is
the least you ever get. A player can make the screen wider or taller, and the
console then adds columns or rows at the same cell size instead of showing
black bars: a 288×96 game on a wide screen might get 390×96. The `hud` layer
grows the same way from 72×24. Growth stops at 640 columns, 320 rows or 138,240
cells, and any glass left over stays black. `"display": "fixed"` opts out: the
game keeps its own shape, with black around it. A game opened from a shared
build or a `.glyph` file keeps its own shape too.

**What a scaled cartridge sees.** `screen.width` / `screen.height` report the
*scaled* numbers, the 3D rasterizer is sized to them, and `screen.set(...)`
addresses them. They can change while the game runs, when the player resizes the
screen, so read them (and `hud.width` / `hud.height`) where you draw and never
keep them. If you hold something sized to the screen, rebuild it in
`onViewportChanged(viewport)`, called before `update` after a resize. The
camera's vertical field of view stays the same; a wider screen shows more to
the sides. What a player can see must never decide what happens in the game. A
cartridge that lays itself out off `screen.*` simply renders finer for free; one
that hard-codes cell coordinates draws into the corner it always drew into, at
half size. If that would ruin your game, declare `"fixed"` — that is what the
class is for.

**Inference, for a manifest that says nothing.** A cartridge declaring
`"scene3d"` is `scalable`; everything else is `fixed`. A scene is
resolution-hungry and a hand-placed screen is not, so the guess is right for
every cartridge on the shelf and no existing manifest had to be edited. It is
also exactly what a console that predates this field does.

**Degrades, never refuses.** A `display` the console doesn't recognize falls
back to the inferred class — a game that won't load is a worse outcome than a
game at the wrong scale. `glyph pack` errors on it, so the author hears about
the typo at pack time rather than by squinting at the glass.

**The ASCII-identity lock.** `"fixed"` on a `scene3d` cartridge is a supported,
intended combination: a game whose chunky low-res look is the point keeps its
cells, and the console honors it.

**Seeing a wide or tall screen.** `glyph run --viewport 700x330` renders a
`scalable` game on glass of that shape, and an input step may change it mid-run.

**Seeing it without a console.** `glyph run --grid auto` inserts the cartridge
at the grid its display class earns it, so a headless still, a `.glyphshot` or
a `.glyphreel` can be captured at the resolution the player actually sees. An
explicit multiplier or `WxH` outranks the class there, the same way DEV OPTIONS
does on the device. The default stays the authored grid: a harness pinned to
`screen` keeps the answer it has always had.

**Not scaled, ever:** the launcher, settings and every console screen, and the native cartridges, which hold their own
grids for life. A player's console is always in `AUTO`; DEV OPTIONS → GRID SCALE
can force a multiplier for a legibility playtest, and that override outranks the
class in both directions.

## Capabilities

`capabilities` is an array of strings naming console features the cartridge
opts into. The console **refuses to load** a cartridge naming a capability it
doesn't support — a clear launcher error beats a mid-game fault on an
undefined global. Only declare what you use; declare everything you *do* use,
because an undeclared capability fails at runtime instead.

| Capability | Grants | Spec |
|---|---|---|
| `"scene3d"` | The 3D `scene.*` global. Absent → `scene` is `undefined`. | `scene-api-v1.md` §Availability |
| `"multiplayer"` | The real `multiplayer.*` session surface. Reaches anyone with the code unless `multiplayer.network` says otherwise. Absent → the API exists but every call throws, so an undeclared cartridge can never trigger the local-network permission prompt. | DevKit 2.4.0+ |

`glyph pack` **refuses** a manifest naming a capability outside this table.
The studio used to warn and pack anyway, on the reasoning that a newer console
may know a capability this DevKit doesn't — but the console does not ignore an
unknown capability, it refuses the cartridge, so the lenient reading turned a
one-character typo (`"scene3D"`) into a green pack, a working simulator and an
empty shelf with no message on either side. The forward-compatible case keeps
its path: a capability arrives with a DevKit mint, so `glyph devkit update`
teaches this tooling about it.

## Palette (`colors` and `palette`)

Two independent fields. `colors` chooses **how many color names the cartridge
may use**; `palette` chooses **what those colors look like**. A cartridge can
set either, both, or neither.

### `colors` — the palette mode

`16` (classic, default) or `32` (extended). The display renders all 32 slots
unconditionally either way; the mode only gates which names resolve. Under
`colors: 16` the extended names (indices 16–31) are unknown and render white,
so declare the mode before using them. Anything but 16 or 32 is refused by
both the console and `glyph pack`.

The extended sixteen complete the table: four more grays (`ink charcoal slate
silver`) finishing an 8-step gray ramp, a dark variant of each hue (`maroon
amber olive forest deepTeal navy violet wine`), and the four bright variants
the classic set lacked (`brightOrange brightTeal brightPurple brightPink`) —
so every hue has a dark/base/bright triple. In-hue shading (`scene-api-v1.md`
§In-hue shading) needs those triples and is therefore a 32-color feature.

### `palette` — the cartridge's own colors

**Exactly 32 `"#rrggbb"` strings**, in palette-index order. While the
cartridge runs, these replace the console's default swatches; on eject the
console restores its own. Authoring one is the normal move, not an advanced
option — it is the cheapest way for a game to stop looking like every other
cartridge.

Rules, all normative:

- **Exactly 32 entries, always** — even under `colors: 16`. The screen renders
  the whole table, so a short array is not a partial palette, it's a malformed
  one. The palette *mode* gates naming, not rendering.
- **`#rrggbb` only.** Six hex digits, leading `#`, case-insensitive. No
  shorthand, no `rgb()`, no alpha.
- **Malformed degrades to the console defaults.** Not exactly 32 parseable
  entries → the whole override is dropped rather than half-applied. `glyph pack` refuses it outright, so this case only reaches the
  device via a hand-edited, unpacked manifest.
- **Slot *meanings* do not move.** Index 23 is still "the dark green"
  (`forest`) whatever hex you put there. Cartridge code, baked assets, and the
  scene rasterizer all address colors by index/name; you are repainting the
  table, not reordering it.
- **Keep the ramp structure.** In-hue shading picks a neighbouring variant
  *within a hue's own ramp*, so the ramps must stay monotonic even though the
  slots that form them are scattered across the table:
  - the gray ramp, darkest → lightest, is **0, 16, 17, 3, 18, 2, 19, 1**
    (black · ink · charcoal · dimGray · slate · gray · silver · white);
  - each hue is a **dark / base / bright** triple — red 20/4/12, orange
    21/5/28, yellow 22/6/14, green 23/7/13, teal 24/8/29, blue 25/9/15,
    purple 26/10/30, pink 27/11/31.

  Break that ordering and lit 3D geometry shades to visibly wrong variants.
  Half-block art and the 2D color mnemonics assume the same shape.
- **Screen only.** The shell chrome — companion bar, ABXY, menus outside
  a running game — keeps resolving through the console theme. A cartridge cannot
  restyle the console.

Slot order is `GK.colorName`'s and the
sprite/billboard code table's (`sprite-map-api-v1.md` §Palette codes):

| | 0–3 | 4–7 | 8–11 | 12–15 |
|---|---|---|---|---|
| **classic** | `black white gray dimGray` | `red orange yellow green` | `teal blue purple pink` | `brightRed brightGreen brightYellow brightBlue` |

| | 16–19 | 20–23 | 24–27 | 28–31 |
|---|---|---|---|---|
| **extended** | `ink charcoal slate silver` | `maroon amber olive forest` | `deepTeal navy violet wine` | `brightOrange brightTeal brightPurple brightPink` |

### Authoring one in the studio

The Palette Lab (Design → ◐ Palette) edits the live 32 slots and every
emulator frame follows immediately. **While any slot is being auditioned,
`glyph pack` embeds the whole live lab palette as the packed manifest's
`palette`, replacing an authored one**, and says so in the pack log — a lab
session is exactly what the next sideload puts on glass. Clear the lab (or
copy its colors into `manifest.json`) before packing a build that should ship
the authored palette.

Resolution order, in both the emulator and `glyph pack`: **lab override →
the cartridge's `manifest.palette` → the console defaults.** The device knows
only the last two; the lab is a studio-side stage in front of them.

## `controls` — mouse capture

**[ADDED in DevKit 2.32.0]**

```json
{ "controls": { "pointerLock": true } }
```

| value | what a browser player does |
|---|---|
| `true` | a click on the game captures the mouse. Movement reaches `input.mouseX/Y`, left button is `r1`, right button is `l1`. |
| `false` | never captures it, whatever the scripts read. |
| absent | the player reads the cartridge's own scripts and captures when one calls the right pad, `input.mouseX/Y` or `GKInput.firstPerson`. |

Declare it in any game aimed with a mouse. The scan is a fallback for older
cartridges and cannot see an aim read that only happens inside a vendored
helper. A `pointerLock` that is not a boolean is refused by `glyph pack`; an
unknown key in the block is a warning. A client with no mouse ignores the block,
and the console's decode ignores it as it does any unknown key. It asks for
nothing on touch or gamepad, which always work.

## `audience` — who the game is for

Optional. A cartridge says who it is for. **Specified for the console, not
yet built there**. The authoring tool implements its half — the full
readout in the cartridge panel, described below — and packs the field into
every manifest that declares it, so a `.glyph` already carries the claim
whenever the console catches up. Until then this section describes what a
console that reads `audience` prints on the shelf above the description, in
bright green, before anything runs:

```json
{
  "audience": {
    "hazards": "none",
    "reading": "none",
    "failState": "none"
  }
}
```

```
[ NO HAZARDS · NO WAY TO LOSE · NO READING ]
```

This is not a rating, not a capability and not a mode. It is a **claim,
surfaced where the adult holding the phone can read it without launching
anything** — the parent-facing counterpart to `description`.

| Key | Values | Question it answers |
|---|---|---|
| `hazards` | `none` · `mild` · `present` | Can the player be hurt, chased, startled? |
| `reading` | `none` · `helpful` · `required` | How much reading does the *player* need? |
| `failState` | `none` · `present` | Is there a way to lose? |

**`hazards`** — `none` means nothing can hurt or threaten the player at all.
`mild` is cartoon peril and nothing frightening. `present` is ordinary game
danger.

**`reading`** — about *need*, not about whether text is on screen. A game
whose text is all aimed at the adult on the other half of the couch is `none`.
`helpful` means text saves you from discovering things the slow way but nothing
is only reachable by reading. `required` means you cannot play without it.

**`failState`** — `none` is a whole-design constraint, not a difficulty
setting: no deaths, no timers, no dead ends, no stranding. The state machine
has no failure branch at all.

Every key is independently optional, and values are case-sensitive. **Absence
is silence, not a claim**: a cartridge that declares nothing gets no badge, and
no badge never means "unsafe", only "unstated".

### What the console and the studio do with it, today

**Only the studio implements any of this.** The full readout — every declared
axis, plainly worded, including `mild` and `helpful` — is live in the studio's
cartridge panel now. The **console implements none of it**: no shelf badge,
no INFO-screen readout, no gate, no refusal. The console does not decode
`audience` at all, so a `.glyph` that declares the field loads on-device
exactly as one that doesn't — the block is inert cargo until a console reads
it. The rest of this section is normative for the console side once it's
built, not a description of current device behaviour.

**The badge**, once a console reads this field, is meant to carry the
reassuring facts and only those — each part appears only if its axis was
declared at its most forgiving value. `mild` and `helpful` are real
information but they are not badges; a badge that has to be qualified is
worse than no badge, so they are meant to appear only in the full readout on
the INFO screen (which the studio's cartridge panel already shows today),
where there is room to say them plainly.

**Nothing else happens.** The block does not gate a launch, change input
handling, alter the palette or switch on any console behaviour, and **nothing
verifies it** — these are sentences, exactly like `description`. Enforcement,
where it eventually exists, belongs to the published-vs-development trust split
and manifest v2, not to a check that is easy to route around.

**A misspelled value refuses the cartridge in `glyph pack` today.** A console
that implements this field is meant to refuse it the same way, naming the
key, the value and the spelled alternatives — but since no console decodes
`audience` yet, that half is unbuilt rather than merely undocumented; a
misspelled value on-device currently does nothing at all, same as a correct
one. Dropping the bad key instead of refusing it in `glyph pack` would make
the shelf say nothing where the author meant to say something, and a missing
claim reads as a claim never made — which the author cannot see. An unknown
*key* inside the block is ignored, so a later console can add a fourth axis
without invalidating today's cartridges; an empty block
is valid and claims nothing.

### The young-audience profile is derived, not declared

There is deliberately no `"profile": "young"` shorthand. All three axes at
their most forgiving value **is** the young-audience profile, and the studio
reads it as one (a console that implements this field is meant to as well). A
named profile would need consistency rules to stop a cartridge claiming the
name and then contradicting it axis by axis; deriving it means the
contradiction cannot be expressed.

### The design language behind it

The profile exists because a specific kind of game exists: for a player who
cannot read, has never held a controller, and will not understand a fail
state. The techniques are the cartridge's job, not the console's, but they are
what the badge is claiming:

1. **World-space stick with a fixed camera heading.** Up on the stick is up
   the screen, forever. Ship it from GlyphKit rather than deriving it again:
   `GK3.worldStick` + `GK3.camera({ mode: 'fixed' })` — see
   `glyphkit-primitives-v1.md` §the world-space stick, which also writes down
   the sign of the screen-right mapping and the first-frame camera snap.
2. **Depenetration collision, not axis-reject.** `GK3.moveSlide`. Axis-reject
   snags in corners, and a three-year-old reads a snag as the game being
   broken.
3. **Generous interaction radii, tiered by consequence.** The more the player
   wants the outcome, the larger the radius: ~1× the player's collision circle
   for the player, ~4× for a collectible, ~6× for the goal that ends the
   chapter. Nothing in this profile should ever require precision.
4. **No fail state as a whole-design constraint.** With no way to lose, the
   only failure mode left is *you cannot get there from here* — so the test
   that matters is a bot that walks to every objective (`glyph run` with a
   frame cap), plus adversarial input.
5. **Icon HUD.** Progress is a row of marks, not a fraction; state is a
   picture; one short bright line says what to do next. Every HUD string
   paints its own background plate, because a full-screen 3D pass covers every
   cell. Build static art once at load.

## Droid policy (`droid`)

Core 1.1 adds an optional `droid` object (set `version:2` for new integrations); format remains 1.
The authoritative shapes, defaults, ceilings, contradictions and deliberate
opt-out requirements are in [Droid API — Manifest policy](droid-api-v2.md#manifest-policy).
`mode` is `full`, `score-only` or `disabled`; omitted policy on a 1.1
cartridge means full. Score-only and disabled require a reason. `required`
and nonempty `gates` require each other and full mode. `budgets` can lower
but MUST NOT raise the Core ceilings. Unknown block fields, malformed
values, duplicate gates, contradictory modes and excess budgets MUST be
rejected by manifest validation and packing. A present block requires
explicit `spec: "1.1"`; omitting spec never upgrades an existing cartridge.

## Device display (Core 1.1)

`display: "device"` uses `screen.width`/`height` as a reference grid and optional
`minWidth`, `minHeight`, `maxWidth`, `maxHeight`, `maxCells` as bounds.
The complete validation, resolver and lifecycle contract is
[Device display](device-display-v1.md). Fixed/scalable limits remain unchanged.

Device cartridges declare optional `screen.cellWidth` (finite 6–12 CSS px, default 8) and `hud.cellWidth` (finite 9–12, default 10). Invalid values refuse the manifest. The HUD resolves independently with 24×8 minimum bounds. See [Device display](device-display-v1.md) for the complete contract.
