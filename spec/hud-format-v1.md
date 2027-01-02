# Declarative HUD format — v1 (normative)

> **Reserved global:** `hud` is the console's built-in Hardware Layer 1
> (`72×24` for fixed/scalable; an independent readable grid for device display) overlay global. Never declare `const hud = GKHud.create(...)` at
> top level — name your instance `const overlay = GKHud.create(...)`.
> `GKHud.create({ layer: 'auto' | 'hud' | 'screen', ... })` automatically
> targets Hardware Layer 1 `hud` on scalable (`>72` col) screens.

Every 3D cartridge in the corpus wrote the same HUD twice. Not similar HUDs —
*the same code*: the same bar-filling loop, the same centered-text arithmetic,
the same `Math.floor(t * 1.6) % 2` blink, the same callout queue with the same
`unshift`/`pop`, the same background plates painted one write at a time. Two of
them also independently rediscovered the same bug, which is documented below as
rule 2 and which this format makes unreachable.

So: you **declare** your HUD as data, once. `hud.draw()` paints it. The
vocabulary is not a general layout engine and does not want to be — it is the
list of things the corpus actually built, and nothing else.

Three consequences worth stating up front:

- **You do not draw.** No cursor arithmetic, no `screen.width - text.length - 2`,
  no remembering which of two grid sizes you are on.
- **You own the values.** Every dynamic field is a function the format calls at
  draw time. The HUD never becomes a second, staler copy of your game state.
- **You cannot forget the plate, and you cannot forget the clear.** Both are
  structural. See §The three rules.

## Availability

`GKHud` comes from `glyphkitHud.js`. Add it to the manifest's `scripts` and it
is there; leave it out and it is not. It is a **library, not an engine
surface** — it composes `screen.*` and needs no bridge — which is why there is
exactly one implementation of it and both the console and the studio run that
same file.

One half of the format is *not* a library: `scene.project()` (§Anchoring to the
world) needs the camera, and the camera is engine state. That call is native on
both sides and requires the `scene3d` capability. A HUD declared without it
simply has no world-anchored elements.

Optional: `glyphkit.js` + `glyphkitFonts.js`, if a `label` asks for a `face`;
`glyphkit.js` + `fonts.gen.js` for fitted screen titles (§Titles that fit).

## The three rules

**1. Every string paints its own plate.** A full-screen 3D pass covers every
cell, so text with no background behind it lands in a field of `%` and `#`.
Every element in this format writes a background under itself and its padding.
You can turn it off — `plate: false` — but you cannot forget it.

**2. The 2D layer is cleared before the world is drawn.** `scene.draw()`
repaints every cell's glyph and foreground but **not** a background the 2D
layer wrote. A plate drawn once therefore smears across the world forever, on
every subsequent frame, and the game looks like it has a rendering bug rather
than a HUD bug. `hud.frame()` does the clear in the right place. The long-hand
path checks that you did, and says so once if you didn't.

**3. Static art is built once, at declaration time.** Fixed strings, plate
runs, big-text blocks and repeated-character runs are rendered when you declare
them, and memoised when they can't be. Per-frame string building is wasted
time and garbage on a slow phone, and a HUD is where it bites hardest because the HUD
is redrawn every single frame no matter what else the game is doing.

## Declaring

```js
const HUD = GKHud.create({
  plate: 'ink',        // default background for every element
  margin: [2, 1],      // added to every element's `at`
  elements: [ … ],
  screens: { … },
});
```

Then, in the cartridge:

```js
const cartridge = {
  reset() { HUD.reset(); },
  update(dt) { this.dt = dt; /* your game */ },
  render() { HUD.frame(this.dt, () => scene.draw()); },
};
```

That is the whole contract. `HUD.frame(dt, drawWorld)` is
`update(dt)` → `begin()` → `drawWorld()` → `draw()`, in the only order that is
correct. Use it and rule 2 cannot bite you.

If your render order is more complicated than "world, then HUD", call the four
by hand — but `begin()` must come before anything paints, and `draw()` must
come last.

## Elements

Every element is `{ type, … }` plus the common fields:

| field | default | what |
|---|---|---|
| `type` | — | one of the twelve below. Required. |
| `at` | `[0, 0]` | offset from the anchor, measured **inward**. |
| `anchor` | `topLeft` | one of the nine (§Layout). |
| `align` | `left` | `left` / `center` / `right`, within the element's own box. |
| `color` | `white` | a palette name, or a function returning one. |
| `plate` | the HUD's | a palette name, or `false` for no plate. |
| `pad` | `1` | cells of plate either side of the text. |
| `blink` | — | `true` for 1.6 toggles a second, or a number for that rate. |
| `when` | — | a function; the element draws only when it returns truthy. |
| `always` | `false` | keep drawing this even under a full-screen state. |

Any field documented as dynamic may be **a value or a function**. A value is
resolved once, at declaration; a function is called every frame.

### `text` — one line

```js
{ type: 'text', text: () => 'ALT ' + Math.round(PLAYER.y) + ' M', color: 'silver' }
```

### `rows` — a stack of lines on one shared plate

The shared plate is the point: a common width gives the block a straight edge
instead of a ragged one, which is most of what makes a dark plate read as
deliberate rather than as damage.

```js
{ type: 'rows', anchor: 'topRight', align: 'right', lines: () => [
    { text: 'ALT ' + alt + ' M', color: 'silver' },
    { text: 'WALKED ' + km + ' KM', color: 'gray' },
] }
```

A line is a string or `{ text, color }`.

### `bar` — a filled meter

| field | default | what |
|---|---|---|
| `value` / `max` | `0` / `1` | dynamic; the fraction is clamped to 0…1. |
| `width` | `20` | cells of bar, **not** counting brackets. |
| `fill` / `empty` | `█` / `░` | the two run characters. |
| `emptyColor` | `charcoal` | |
| `brackets` | `false` | draw `[` `]` outside the width. |
| `bracketColor` | `charcoal` | |

### `pips` — progress as a row of marks

Progress a player can read at a glance without reading a number, and the flash
that says *you got one*. `recent` is the index to light this frame; leave it
out for a plain row.

| field | default | what |
|---|---|---|
| `value` / `max` | `0` / `0` | dynamic; how many are earned, and how many exist. |
| `on` / `off` | `▮` / `▯` | |
| `offColor` | `charcoal` | |
| `recent` | — | dynamic index to light, or `-1` for none. |
| `recentColor` | `white` | |

Drawn in at most three writes, never one per pip.

### `label` — text at a bigger glyph scale

See §Glyph scale. `{ scale: 1 }` is the console font; `{ scale: 2 }` is two cell
rows; `{ face: 'block' }` hands off to `GK.bigText`.

### `art` — fixed multi-line art

```js
{ type: 'art', anchor: 'bottomRight', lines: GUN_ART }
```

Rendered once, at declaration. `lines` is an array or a `\n` string.

### `plate` — a bare rectangle

`{ type: 'plate', width, height, plate: 'ink' }`. The plate under a panel you
draw yourself — the escape hatch that keeps the format from having to grow a
type for every panel anyone will ever want.

### `banner` — the timed banner slot

Declares *where* the banner goes. What it says comes from `hud.banner(…)`.
One at a time; a new one replaces the old.

### `callouts` — the callout feed slot

Declares where the feed goes and how deep it is (`lines`, default 3). Entries
come from `hud.callout(…)`, newest first, each on its own clock.

### `flash` — the damage flash

`{ type: 'flash', color: 'brightRed', style: 'edges' | 'fill', thickness: 1 }`.
Ignores anchor and `at` — it *is* the frame. Triggered by `hud.flash()`.
`edges` is the default because a full tint covers the thing that just hurt you.

### The aiming marks — `crosshair`, `hitmarker`, `damageArc`

Added by `glyphkitFPS.js` when it loads after `glyphkitHud.js`; undefined
without it. All three draw on `screen`, the fine grid, whatever the HUD's layer:
they line up with the world, and a HUD-sized cell is a finger-width of error.
They paint no plate. `GKFPS.hud` declares all three for you.

| type | fields |
|---|---|
| `crosshair` | `spread` (radians) and `fov` (vertical radians), both dynamic; `gap` (0.5 rows), `length` (2) |
| `hitmarker` | `state`, from `GKFPS.hud(...).state`; `killColor` |
| `damageArc` | `state`, `camera` (dynamic); `radius` (0.3 of the height), `fadeColor` |

### Your own types — `GKHud.define(type, compiler)`

`compiler(el)` runs once per declaration and returns `draw(ctx)`, called each
frame the element shows: `ctx.s` is the target layer and `ctx.t` the HUD clock.
Defining a type twice throws. Reach for it when a mark is drawn every frame in
several places; for a one-off, draw on the layer yourself.

### `marker` — anchored to a world position

See §Anchoring to the world.

## Layout

`at` is always measured **inward** from the anchor, so one declaration lays out
correctly on every grid the console ships:

```
  topLeft        top        topRight
     left       center         right
bottomLeft     bottom   bottomRight
```

`anchor: 'bottomRight', at: [2, 1]` is two cells in from the right edge and one
up from the bottom — at 72×24 and at any other size. A `margin` on the HUD is
added to every element's `at`, so the whole HUD insets at once.

Center anchors center the element's box and then apply `at` as a nudge.

## Anchoring to the world

A reticle over a thing, and an arrow toward it when it is off screen, are the
same feature as `scene.project()` — which is why they ship together.

```js
scene.project(x, y, z) → {
  x, y,       // the cell, CLAMPED into the grid — draw here either way
  sx, sy,     // continuous cell coordinates, unclamped
  depth,      // metres along the view axis; negative means behind you
  onScreen,   // in front of the near plane AND inside the grid
  edge,       // null when onScreen; else 'left' | 'right' | 'top' | 'bottom'
  angle,      // radians from screen centre toward the point, +x right, +y up
}
```

Never null. A point with no screen position still has a *side*, and an arrow
needs the side more than it needs the position — so `x`/`y` come back clamped
to the grid and an off-screen element can simply draw at them.

Four things the contract pins down:

- **`depth` is along the view axis, not the distance to the eye.** It is the
  same number the renderer sorts by, so a range readout built from it agrees
  with what you can see.
- **Behind the camera reports the correct side.** A thing behind you and to
  your left reports `left`. A thing *dead* behind you — no side at all —
  reports `bottom`, because "turn around" is the message and the bottom edge is
  the one a HUD has the fewest reasons to already be using.
- **The dominant overflow wins**, so something off the top-left corner gets one
  arrow rather than two.
- **`angle` is a visual angle**, not a grid angle: the 2:1 cell is undone
  first, so up-right points up and right on the glass. It is advisory — the
  console computes it with the platform's `atan2` rather than the reference's,
  so it may differ in the last bit. Never pick a cell with it; `x`/`y` are the
  answer for that.

Everything else about `scene.project` — that it costs one call, that it is
answered against the camera as it stands right now, that a non-finite argument
throws `scene.project requires finite numbers` — matches the rest of the
spatial-query family in [3D Scene API](scene-api-v1.md) §Spatial queries.

The `marker` element wraps all of it:

```js
{ type: 'marker',
  world: () => [target.x, target.y, target.z],
  glyph: 'v', color: 'brightOrange',
  label: () => dist + ' M',        // drawn under the glyph, when on screen
  offscreen: true,                 // false to hide it entirely when off screen
  offscreenColor: 'amber' }
```

On screen it draws `glyph` at the cell, and `label` under it. Off screen it
draws `<`, `>`, `^` or `v` at the clamped edge cell. Without the `scene3d`
capability it draws nothing and faults nothing.

## Glyph scale

cx-20's ask was "a HUD label at 2× cell size while the scene renders at native
resolution". The grid has one cell size and always will, so a bigger glyph can
only ever be a glyph **composited out of several cells**. Two things fall out
of that, and both are load-bearing:

**Replicating the console glyph does not work.** Drawing each character as an
N×N block of itself produces `AAMMMMOO`, which is not bigger text — it is the
same text, stuttered. This was prototyped and rejected; do not reach for it.

**Half a cell is square.** The cell is 2:1 (twice as tall as wide), so
splitting it with `▀` and `▄` yields a square pixel grid for free. `scale: 2`
is therefore two cell rows carrying **four square pixel rows**, drawn with
` ` `▀` `▄` `█`. That is the mechanism, and it is the only one that produces a
genuinely larger letterform without a second framebuffer.

The ladder, honestly:

| scale | cells tall | how | use it for |
|---|---|---|---|
| 1 | 1 | the console font, unchanged | everything |
| 2 | 2 | the built-in four-pixel face | short caps and digits |
| — | 5+ | `face: 'block'` → `GK.bigText` | titles, victory, defeat |

**Where scale 2 is honest and where it is not.** Four pixel rows cannot carry a
general alphabet. `H`/`M` and `0`/`8` are near-misses, and `R`/`D`/`P` are
distinguished only by their bottom row. The face reads as **words you already
half-know** — `AMMO`, `SHIELD DOWN`, `3/8`, `GAME OVER` — and not as arbitrary
text. It also costs about **4.3× the width** of native: `AMMO 12` is 7 cells at
scale 1 and 32 at scale 2, so a 72-column screen holds two of them per row.

Use it where a number must be readable from the far end of a couch. Use `scale:
1` for everything else, and `GK.bigText` when you have the whole screen. There
is deliberately no scale 3 or 4: at three cell rows the width cost has already
reached `GK.bigText`'s, and `GK.bigText` is unambiguous and has 300 faces.

`GKHud.microLines(text)` and `GKHud.microWidth(text)` expose the face directly,
for the cases the `label` element does not cover.

## Full-screen states

Title, victory, defeat and pause-your-own-menu are 90% of the corpus's menu
code, and they are all the same screen with different words.

```js
screens: {
  title: {
    title: 'RINGFALL', face: 'block',
    lines: ['THREE SQUADS', 'ONE RIFLE'],
    prompt: 'PRESS A TO DROP',
    dim: 'ink',
  },
  defeat: { title: 'DOWN', color: 'brightRed', prompt: 'PRESS A' },
},
```

| field | what |
|---|---|
| `title` | a string or a function. Fitted (below) unless `face` or `scale` asks for a `label` exactly so. |
| `lines` | a centered `rows` block below it. |
| `prompt` | one centered blinking line near the bottom. |
| `art` | a centered `art` block above the title. |
| `dim` | a palette name to flood the grid with first, or omit for none. |
| `elements` | any additional elements, in the normal vocabulary. |
| `*At` | `titleAt` / `linesAt` / `promptAt` / `artAt` — nudge one row. |

### Titles that fit

When manifest `"fonts"` declares `ansi-shadow` (and `fonts.gen.js` is listed in
`scripts` after `glyphkit.js`, before the HUD is created), a screen with a
`title` and neither `face` nor `scale` fits it to the screen:

1. ANSI Shadow on one line;
2. ANSI Shadow broken between words onto two or three lines;
3. the smaller `ansi-compact` face, when declared, the same way;
4. the narrow `future` face, when declared, the same way;
5. the micro face;
6. plain text, wrapped, broken mid-word only if one word is wider than the screen.

A face that lacks any character of the title is skipped, so nothing is dropped.
Art, title and `lines` are stacked from their real heights and centered above
the prompt. Art, lines and the prompt sit on plates. A title in ANSI Shadow or
`ansi-compact` is solid enough to carry itself, so it has none unless the screen
declares `plate`; give it a `titleColor` that stands out from what is behind it.
The thinner faces and plain text keep their plate. `artAt`, `titleAt` or
`linesAt` pins that block where it always sat; with only `linesAt` set the title sits above the
lines. `elements` keep their own anchors, so put text that belongs under the
title in `lines`, which may be a function.

Without `ansi-shadow`, or with `face` or `scale`, screens use the fixed offsets
(`title` centered three rows above the middle, `lines` one below).

The same fitting works without a HUD instance:

```js
const art = GKHud.fitTitle('Midnight Harbor', { width: screen.width - 2, height: 14 });
art.lines;  // rows of one width, at most `width` cells
art.face;   // 'ansi-shadow' | 'ansi-compact' | 'future' | 'micro' | 'plain'
```

`height` bounds the drawn faces; only a name too long even for plain text runs
past it. Results are remembered per text and size.

`hud.show('title')` enters a state; `hud.play()` leaves it. While a state is
up, `hud.draw()` paints **that** instead of your play HUD — except for elements
declared `always: true`, which survive it.

## Driving

| call | what |
|---|---|
| `hud.update(dt)` | advance banner, callouts, flash and the blink clock. |
| `hud.begin()` | clear the 2D layer (rule 2). |
| `hud.draw()` | paint. |
| `hud.frame(dt, fn)` | all four, in order. Prefer this. |
| `hud.banner(text, { color, seconds })` | one line, 3 s by default. Replaces any banner up. |
| `hud.callout(text, color, seconds)` | push onto the feed, 2.8 s by default. |
| `hud.flash(seconds)` | trigger the damage flash, 0.28 s by default. |
| `hud.show(name)` / `hud.play()` | enter / leave a full-screen state. |
| `hud.showing` | the state's name, or `null`. |
| `hud.reset()` | back to a fresh HUD. Call it from `cartridge.reset()`. |

## Limits

| bound | value | over it |
|---|---|---|
| callouts retained | 8 | the oldest is dropped |
| memoised scale-2 strings | 200 | the cache is emptied and refills |

Elements are not counted. A HUD that declares fifty of them is a HUD that draws
fifty of them, slowly, and that is the author's decision to make — unlike a
pause menu, nothing here has to fit a fixed panel.

## Degrading

Declaring your HUD badly is a HUD with fewer elements — **never** a fault, and
never a corrupted screen. The rules, in order:

1. An element that is not an object, or has an unknown `type`, or an unknown
   `anchor`, or throws while compiling → **that element** is dropped; the rest
   survive.
2. `hud.show()` on a name that was never declared → nothing happens; the HUD
   keeps drawing what it was drawing.
3. A `marker` without `scene.project` → draws nothing.
4. A dynamic field that returns nothing sensible draws nothing sensible. The
   format does not validate your game's numbers, and pretending otherwise would
   only hide the bug one layer deeper.

The first reason anything was dropped is logged once — repeatedly on device
would mean a line per frame, which is a log nobody reads. The
`draw()`-without-`begin()` warning is likewise once per cartridge.

Functions you supply run under the cartridge's own fault rules: throwing inside
a `when` or a `text` faults the cartridge, exactly as throwing inside `update`
does. Everything *else* on this page is fault-free by construction.

## Not in v1

**The radar stays imperative.** It is the one HUD element in the corpus that is
genuinely a little renderer — a rotation into the player's facing frame, a
range cull, a per-blip glyph choice by rank — and every declarative shape for
it examined so far was longer than the twenty lines it replaces. Draw it
yourself, over a `plate` element. If a second cartridge writes a radar that is
the *same* radar, that is the evidence v2 needs.

Also absent, deliberately: nested layout, percentage sizes, per-cell animation,
and any notion of a scene graph. Each would make the format able to express
things the corpus has never once wanted.

## A worked example

A HUD for an exploration game.

```js
const HUD = GKHud.create({
  plate: 'ink',
  margin: [2, 1],

  elements: [
    // The waypost tally and the region, one plate, top left.
    { type: 'rows', anchor: 'topLeft', lines: () => [
        { text: 'WAYPOSTS ' + LANDMARKS.litCount() + '/' + LANDMARKS.total,
          color: LANDMARKS.litCount() === LANDMARKS.total ? 'brightGreen' : 'brightOrange' },
        { text: HUD_STATE.region.toUpperCase(), color: 'silver' },
    ] },

    // Altitude and distance walked, one plate, top right, right-aligned.
    { type: 'rows', anchor: 'topRight', align: 'right', lines: () => [
        { text: 'ALT ' + Math.round(PLAYER.y) + ' M', color: 'silver' },
        { text: 'WALKED ' + (PLAYER.walked / 1000).toFixed(2) + ' KM', color: 'gray' },
    ] },

    // The nearest dark waypost: a caret over it, an arrow toward it when it
    // is behind you, and its range underneath. One element, both behaviours.
    { type: 'marker', glyph: 'v', color: 'brightOrange', offscreenColor: 'amber',
      when: () => LANDMARKS.nearestDark(PLAYER.x, PLAYER.z) !== null,
      world: () => { const t = LANDMARKS.nearestDark(PLAYER.x, PLAYER.z);
                     return [t.x, t.y, t.z]; },
      label: () => Math.round(LANDMARKS.rangeToNearestDark()) + ' M' },

    // The toast, bottom centre, and only when the panels are closed.
    { type: 'banner', anchor: 'bottom', align: 'center', at: [0, 3] },

    // The button hints, which the panels hide.
    { type: 'text', anchor: 'bottomLeft', color: 'gray',
      when: () => !HUD_STATE.slateOn && !HUD_STATE.mapOn,
      text: 'B RUN  A HOP  L1 VIEW  X MAP  Y SLATE' },

    // The engine readout, behind Y. Every row is a `text`; the shared plate
    // under them is one `plate` element declared first.
    { type: 'plate', anchor: 'topRight', at: [0, 4], width: 38, height: 17,
      when: () => HUD_STATE.slateOn },
    { type: 'label', scale: 2, anchor: 'topRight', at: [1, 5], plate: false,
      color: 'brightOrange', when: () => HUD_STATE.slateOn,
      text: () => 'SUB ' + HUD_STATE.stats.triangles.submitted },
    { type: 'bar', anchor: 'topRight', at: [1, 8], width: 36, plate: false,
      when: () => HUD_STATE.slateOn,
      value: () => HUD_STATE.stats.triangles.submitted, max: 40000,
      color: () => (HUD_STATE.stats.triangles.submitted > 40000 ? 'brightRed' : 'brightGreen') },
  ],

  screens: {
    title: {
      title: 'THE SILL', face: 'block',
      lines: ['583 METRES OF NOTHING', 'AND EIGHT LAMPS TO LIGHT'],
      prompt: 'PRESS A',
      dim: 'ink',
    },
  },
});

const cartridge = {
  reset() { HUD.reset(); HUD.show('title'); },
  update(dt) { this.dt = dt; /* … */ },
  render() { HUD.frame(this.dt, () => scene.draw()); },
};
```

The hand-written version of that HUD is 304 lines, of which roughly 190 are
plates, centering, stacking, blink and toast bookkeeping. What the format
cannot express is the map and the compass strip — the map because it is a
downsampled heightfield, the compass because it is a projection of its own —
and both stay imperative, drawn over `plate` elements, exactly like the radar.

## Studio parity

There is nothing to mirror. `glyphkitHud.js` is a vendored runtime: the console
and the studio evaluate the same file, so the HUD a cartridge draws in the
studio is the HUD it draws on glass, cell for cell.

`scene.project()` carries the rasterizer's own formulas verbatim, including
`tan` and the Kahan-compensated `hypot`. A reticle one
cell off the thing it points at is the failure this buys off. Both sides are
pinned by tests that project a point and assert the rasterizer actually covered
that cell.

## Versioning

Write `typeof GKHud` nowhere — a cartridge that lists `glyphkitHud.js` in its
manifest either has it or has a manifest that no longer matches its DevKit,
which is `glyph devkit update`'s problem and not a runtime branch. `scene.project`
is likewise not to be feature-detected: `marker` already degrades to nothing
without it, which is the same graceful nothing as declaring no markers.

## Device safe rectangle

For device cartridges, overlay `safeArea: "device"` (default) and the same
per-element option anchor and clip inside the selected layer’s safe area (`screen.viewport().hud.safeArea` for HUD).
Use `safeArea: "screen"` for deliberate edge art. Damage flashes always cover
full glass. Sizes and scales stay in cells. The exact nine-anchor
arithmetic is specified in [Device display](device-display-v1.md#world-lens-and-hud-anchors).
