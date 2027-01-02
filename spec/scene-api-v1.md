# GlyphDeck 3D Scene API — v1 (normative)

> The conformance fixtures compare covered-cell sets and fg *indices*,
> so a renderer that colorizes or places glyphs wrongly still passes. Looking
> at a cartridge on a real device is the only check for that.

Design premises (settled, not up for redesign):

1. **Cartridges describe; the console renders.** No rasterization ever
   happens in cartridge JS (far too slow on a phone). The API is
   retained-mode: resources created at init, cheap mutations per frame.
2. **One framebuffer contract.** 2D `screen.*` and 3D `scene.draw()` land in
   the same char-grid framebuffer (charCode + fg + bg palette index per
   cell). 3D draws first, 2D HUD overlays on top, within the same
   `render()` call.
3. **Style-agnostic 3D geometry.** Cartridges supply indexed triangle meshes
   with per-face or per-vertex palette colors (voxels, stylized props,
   architectural spaces, and detailed silhouettes are all expressible as
   meshes). The renderer does not prescribe a single aesthetic or low-poly
   art style — games choose whatever mesh density and lighting mood fits
   their look within the console's frame budget.
4. **Closed palette everywhere.** Face colors are palette indices. Lighting
   modulates glyph choice (luminance ramp / half-blocks) and, with in-hue
   shading on a 32-color cartridge, may pick a different variant *within the
   authored color's own hue ramp* — but it never invents a color outside the
   closed palette.

## Availability

`scene.*` is an injected global, gated by the manifest capability
`"scene3d"` (manifest v2 `capabilities` array). Absent capability →
`scene` is undefined.

## Coordinates & units

Right-handed, **+Y up, −Z forward** (glTF convention, eases ingestion). The front
of a **model** is +Z: at yaw 0 `scene.place` leaves it facing +Z, and `GK3.forward(0)`
and `GKModel` agree.
Angles in **radians**. Units arbitrary.

Grid dimensions start from the manifest `screen`. **Query
`screen.width`/`screen.height` where you draw; never hardcode or keep them** —
a `scalable` game gets more columns or rows when the player's screen is wider or
taller, and it can change mid-run. The vertical field of view holds. Cells are 2:1
height:width, so a W×H grid has pixel aspect `W / (2·H)` (72×24 → 1.5, the
console's 3:2 screen).

## Resources

Created during `init`/load — or streamed in later. All constructors return
opaque **integer handles**.

**Streaming contract** — creation is legal at any time, under an amortized
budget:

- Before the first `scene.draw()` of the cartridge's life — and again after
  `scene.reset()` until the next `scene.draw()` (the load window) — creation is
  unmetered up to the global budgets below; bulk-load freely.
- After it, synchronous mesh/terrain creation is governed by the per-frame
  streaming construction budget in **§Budgets** below (with `scene.stageMesh()`
  spreading large builds across frames). Billboards and nodes are not metered
  (they are cheap). Exceeding the allowance throws at creation time with the
  budget named in the message.

"Creation is expensive, do it rarely" is guidance, not law: build rarely,
mutate per frame — and when a streaming world needs the room back,
`scene.free(handle)` returns a resource's triangles and its slot
(§Resource lifecycle).

```js
const m = scene.mesh({
  vertices: [x, y, z, ...],   // flat array, 3 numbers per vertex
  indices:  [a, b, c, ...],   // triangles, 3 indices per face
  faceColors: [p, ...],       // one palette index per triangle (0–15, or 0–31 with "colors": 32)
  emissive: { 14: 0.9 },      // optional: palette index → glow (§Emissive)
  castLight: true,            // optional: false glows without lighting anything else
});

const t = scene.terrain({
  cols, rows,                 // heightfield samples
  cellSize,                   // world units between samples
  heights: [...],             // row-major, cols·rows numbers
  bands: [                    // altitude → palette color (sorted ascending)
    { upTo: 2.0, color: 7 },  // green below 2
    { upTo: 5.0, color: 3 },  // dimGray to 5
    { upTo: Infinity, color: 1 }, // white caps
  ],
});

const b = scene.billboard({
  art:    ["/\\", "\\/"],     // rows of glyphs, drawn upright facing camera
  colors: ["rr", "rr"],       // per-glyph palette codes (encoding below)
});

const n = scene.node(m);      // instance a mesh/terrain/billboard in the world
const n2 = scene.node(m, {    // …the same geometry wearing another livery
  recolor: { 26: 21, 10: 14 },//   palette index → palette index, at shade time
});
```

Validation is strict and throws with a clear message: `indices` length must
be a multiple of 3 and in range; `faceColors` length must equal the
triangle count; palette indices must be 0–15 (0–31 when the manifest
declares the extended palette, `"colors": 32`); `heights` length must be
`cols·rows`; `bands` must be non-empty and sorted ascending by `upTo`.

### Mesh semantics

- Faces are **double-sided**. The geometric normal comes from
  counter-clockwise winding (`normalize(cross(v1−v0, v2−v0))` in world
  space) and is **flipped toward the camera** for shading
  (`if dot(n, eye − centroid) < 0 then n = −n`).
- Face colors are palette indices; there is no per-vertex color
  interpolation in v1 (flat shading only).
- `emissive` marks *painted regions* as light sources — see §Emissive faces for
  the map's validation, the self-illumination floor, and the derived lights it
  puts into the rig.

### Terrain semantics

Local origin at sample (0,0); sample (c, r) sits at
`(c·cellSize, heights[r·cols + c], r·cellSize)`. Each grid cell becomes two
triangles: `(c,r) (c+1,r) (c,r+1)` and `(c+1,r) (c+1,r+1) (c,r+1)`. A
face's altitude is the **average of its three vertex heights**; its color
is the first band whose `upTo >= altitude` (last band catches everything
above). Terrain faces shade exactly like mesh faces.

### Editing a terrain in place — `scene.updateTerrain`

A terrain is a *bake*: the grid becomes vertices, band colors and two derived
indexes, and everything downstream reads the bake and never the grid. That is
right for a landscape authored once, and wrong for one being **sculpted**,
where a brush moves a dozen samples and the only way to see it was to bake all
of them again. Rebaking a 193×193 field costs 76 ms of which 73 is the
feature-edge pass over triangles nobody touched — a stroke that has to redraw
at two frames a second is a stroke you cannot aim.

```js
scene.updateTerrain(t, { heights });                     // the whole field
scene.updateTerrain(t, {                                 // …or one rectangle
  heights,                                               // region.cols·region.rows
  region: { col: 12, row: 30, cols: 5, rows: 5 },
});
```

**The result is defined to be the bake.** An updated terrain is, sample for
sample and face for face, the resource `scene.terrain` would have produced from
the updated grid: same triangles in the same order, same band colors, same
feature edges, same bounds. Nothing a frame can see distinguishes the two
routes — which is the whole contract, and it is what lets an implementation
recompute only what moved. The `terrain-update` fixture pins it by drawing the
same hill as `terrain-bands` after sculpting it back from a flattened summit;
the two fixtures' grids are byte-identical.

- **`heights`** is `cols·rows` long without a region, or `region.cols·region.rows`
  long with one, row-major **within the region**.
- **`region`** is `{ col, row, cols, rows }` in samples; omitted fields default
  to the whole field, so `{ region: { row: 4, rows: 1 } }` is one full row.
  It must lie inside the field, and `cols`/`rows` must be at least 1.
- **The handle does not change**, nodes instancing the terrain keep drawing it,
  and a LOD chain listing it selects against its **new** bounds.
- **Nothing is created**, so an update spends nothing against the resident
  triangle budget and nothing against the streaming meter (§Resources). Sculpt
  every frame if you like; that is what it is for.
- **Band colors are re-checked.** `scene.terrain` only validates the colors it
  actually selects, so a band outside the palette can sit unused in a terrain
  that loaded. Raising the ground into it throws here, naming the color.
- It **throws on a dead handle** exactly as `scene.free` does — a freed slot or
  a handle from an earlier life of one names nothing (§Resource lifecycle) —
  and on a handle that names a mesh, a billboard or a LOD chain rather than a
  terrain.

Only the heightfield moves. `cols`, `rows`, `cellSize` and `bands` are the
terrain's shape and its palette, not its state: changing any of them changes
the triangle count or recolors every face, which is a new resource. Build one
and `scene.free` the old.

### Billboard semantics **[DECIDED v1]**

Billboards are glyph art, and glyph art has exactly one legible size: the
grid's. In v1 a billboard draws **1 art cell = 1 screen cell**, unscaled by
distance; the node's yaw/pitch/roll/scale are ignored (reserved). The
node's world position projects to a cell; the art block is placed with its
**bottom row on that cell, centered horizontally** (even widths bias left:
offset `floor(width/2)`). Every cell depth-tests at the node's depth. Cells
whose art character is a space are transparent. Rationale:
distance-scaling character art at glyph resolution mangles it; billboards
are markers, labels, pickups — legibility wins.

`colors` uses one code character per art cell (rows must match `art`
shape). Codes, both accepted:

Codes resolve **lowercase hex first, then mnemonic**. `a`, `b` and `d` are
therefore shadowed by hex digits 10/11/13 — write gray/blue/dimGray as `2`,
`9`, `3`. The hex test is lowercase-only so uppercase mnemonics (`R G Y B`) are
never shadowed. The same encoding and order applies to 2D sprites; the
reference rasterizer arbitrates both.

- Hex digit `0–9 a–f` = palette index 0–15.
- Mnemonic: `k` black, `w` white, `a` gray, `d` dimGray, `r` red,
  `o` orange, `y` yellow, `g` green, `t` teal, `b` blue, `p` purple,
  `i` pink, `R` brightRed, `G` brightGreen, `Y` brightYellow,
  `B` brightBlue.
- Extended palette (only with manifest `"colors": 32`; all uppercase, so
  lowercase-only hex can never shadow them): `K` ink, `C` charcoal,
  `S` slate, `Z` silver, `M` maroon, `A` amber, `L` olive, `F` forest,
  `D` deepTeal, `N` navy, `V` violet, `W` wine, `O` brightOrange,
  `T` brightTeal, `P` brightPurple, `I` brightPink. On a classic-16
  cartridge these codes are unknown (throw).
- `.` (or omitting the `colors` array entirely) = white.

### Node semantics — `recolor` **[ADDED v1.1]**

`scene.node(resource, options)` takes an optional second argument. The only
option in v1 is `recolor`: a palette-index remap applied **at shade time, to
that node only**.

```js
const knight = scene.node(bipedMesh);
const elite  = scene.node(bipedMesh, { recolor: { 26: 21, 10: 14 } });
```

- The map is `from → to`, both **palette indices** in the cartridge's palette
  (0–15, or 0–31 with `"colors": 32`). Keys arrive as object keys, so they
  are integer-valued strings; non-integer keys, out-of-range keys or values,
  and a non-object `recolor` all throw. An empty map is legal and is a no-op.
- **Order of operations, normative:** the remap replaces the face's authored
  palette index *before* lighting picks a hue variant. So under
  `shadeInHue: true` the node ramps within the **remapped** color's hue, not
  the authored one. A face color with no entry in the map is unchanged.
- It applies to **every** resource kind — a billboard node remaps its per-cell
  color codes by the same table. The rule is "this node's palette indices are
  remapped," with no exception for resource kind.
- **It costs zero triangles and zero resources.** Recolored nodes share the
  one geometry resource they instance; only the remap table is per-node. This
  is *the* way to author ranks/variants/liveries.
- A node's recolor is fixed at creation for the node's life. Per-frame
  recoloring (damage flashes) is **not** in v1.1; `scene.remove` + a new node
  is the escape hatch (legal at any time — see §Resources), and a mutator is
  reserved for a later revision.
- Unrecognized keys in `options` throw, so a cartridge written against a later
  revision fails loudly on an older console instead of silently losing an
  effect.

### LOD chains + impostors **[ADDED in DevKit 2.14.0]**

`scene.lod(config)` builds a **level-of-detail chain**: several geometries of
the same thing, plus an optional billboard impostor, instanced by one node.
Which one draws is the engine's per-frame decision.

```js
const chain = scene.lod({
  levels: [
    { mesh: treeHigh },                 // level 0 — the reference; error is 0
    { mesh: treeMid,  error: 0.08 },    // world-unit deviation from level 0
    { mesh: treeLow,  error: 0.30 },
  ],
  impostor: treeBillboard,              // optional
  impostorCells: 3,                     // optional, default 3
});
const n = scene.node(chain);            // a chain instances like any resource
```

- `levels` is non-empty, finest first, **sorted ascending by `error`**; level 0
  must have `error` 0 (omitted means 0). Each `mesh` is a mesh or terrain
  handle. `impostor` is a billboard handle or omitted. `impostorCells` is a
  number > 0. Anything else throws, including an unknown key.
- A chain costs **no triangles of its own** — the levels are already resident.
  It counts as one resource against the mesh budget.
- `recolor` on the node applies to whichever level draws, including the
  impostor (§Node semantics: the rule has no exception for resource kind).

**Selection, normative.** The medium decides this, not a taste-tuned distance
table. A cell subtends a fixed world width at a given view depth, and a cell is
half as wide as it is tall, so the honest floor is the horizontal one:

```
worldPerCell(depth) = depth · tan(fovY / 2) / rows
```

Let `depth` be the view depth of the node's world bounding-sphere centre
(distance along the camera forward axis), clamped to the near plane 0.1, and
`radius` the sphere's world radius. Then, in this order:

```
if impostor and 2 · radius <= impostorCells · worldPerCell(depth):
    draw the impostor
else:
    draw the COARSEST level i with  levels[i].error · |scale| <= worldPerCell(depth)
    (level 0 always qualifies, so there is always an answer)
```

A level whose scaled error comes in under one cell **cannot** differ from level
0 on this screen — that is the whole argument, and it is why the impostor rule
is the same argument taken to its end: once the node itself lands in a couple
of cells, no mesh survives the sampling either.

**Determinism (normative).** Selection is a pure function of camera, node
transform and grid size. It must never read frame time, thermals, device
identity, a frame budget, or the previous frame's choice — no hysteresis. Two
consoles at the same camera pick the same level; that is what makes the
`lod-chain` fixture able to pin it.

**Queries never see LOD** (§Spatial queries): what the world *is* must not
depend on where the camera is standing.

## Per-frame mutations

Cheap, callable every frame from `update()`/`render()`:

```js
scene.place(n, x, y, z, yaw, pitch, roll, scale);
scene.visible(n, bool);
scene.remove(n);                    // frees the node slot (handle dead forever)
scene.free(resourceHandle);         // reclaims a resource (§Resource lifecycle)
scene.reset();                      // empties the whole scene and reopens bulk creation
scene.stageMesh(def);               // amortized mesh creation; publishes atomically over draws
scene.updateMeshVertices(m, verts, opts); // bend mesh vertices in place (vertTex-only on GPU)
scene.updateMeshColors(m, faceColors);    // update per-face palette colors in place
scene.updateTerrain(t, { heights, region }); // new heights on an existing terrain
scene.camera(px, py, pz, tx, ty, tz, fovYRadians, upX, upY, upZ); // up is optional (below)
scene.light(dx, dy, dz, ambient01); // convenience: one directional sun + ambient
scene.lighting(rig);                // full monochrome rig (below); replaces all
scene.sky(config);                  // skybox behind the geometry (§Sky); null clears
scene.fog(config);                  // distance fog (§Fog); null turns it off
scene.ramp(id);                     // luminance ramp (§Shading); null restores the console's
scene.ramps();                      // { active, variants } — for a menu that hardcodes nothing
scene.draw();                       // rasterize the full grid into the framebuffer

scene.placeAll(batch);              // batched place — stride 8 (below)
scene.visibleAll(batch);            // batched visible — stride 2
```

- **Transform order** for `place`: scale → roll (Z) → pitch (X) → yaw (Y)
  → translate. Omitted trailing args default to `yaw=pitch=roll=0`,
  `scale=1`.
- **Camera:** position `(px,py,pz)`, look-at target `(tx,ty,tz)`, up
  `(upX,upY,upZ)` or world up `(0,1,0)` when omitted, vertical field of view `fovYRadians`, near plane 0.1 (fixed
  in v1). Default if never set: eye `(0,0,10)`, target origin, fovY 60°
  (π/3).
- **Rolling the camera [ADDED in DevKit 2.33.0]:** the up direction is what lets
  a view bank, roll and loop. It need not be unit length or square to the view.
  One that is zero, not finite or only partly given means world up. With world up
  alone, a view passing straight overhead turns half around; give the craft's own
  up and it does not. Detect with `scene.camera.length > 7`; an older console
  ignores the extra arguments and stays level. `GK3.orientation`
  (`glyphkit-primitives-v1.md` §GK3.orientation) keeps the direction for you. Billboards stay upright on screen
  under roll, and `GKView`'s held item does not tilt with it.
- **Light (`scene.light`):** the back-compat convenience for the common case —
  one directional "sun" plus ambient. `(dx,dy,dz)` is the direction light
  **travels** (from source toward scene, normalized internally); `ambient01`
  in [0,1]. Exactly equivalent to
  `scene.lighting({ ambient: ambient01, exposure: 1, lights: [{ type: 'dir',
  dx, dy, dz, intensity: 1 − ambient01 }] })`, and rasterizes identically.
  Default (never call either): direction `(0,−1,−1)`, ambient 0.25.
- **Lighting (`scene.lighting`):** the full monochrome rig. Declarative and
  retained-mode — one call **replaces the entire lighting state**. Lights carry
  **intensity, never color** (design premise #4); light only moves a face along
  the glyph ramp. The rig:

  ```js
  scene.lighting({
    ambient: 0.15,          // [0,1] shadow floor
    exposure: 1,            // ≥0 global luminance multiplier (default 1)
    shadeInHue: false,      // 32-color in-hue shading (below); default false
    lights: [
      { type: 'dir',   dx, dy, dz, intensity },          // parallel; dir travels
      { type: 'point', x, y, z, intensity, range },      // local; falls off to 0 at range
    ],
  });
  ```

  Validation throws with a clear message: `ambient`/`exposure`/`intensity`
  finite and ≥0 (`ambient` clamped to [0,1]); each `dir` non-zero-length; each
  point `range` > 0; unknown `type` rejected. `exposure` defaults to 1 when
  omitted.

  **The per-frame light policy [ADDED in DevKit 2.14.0].** A rig may declare up
  to **64** lights; at most **8** shade any one frame. Every face sums every
  active light, so a rig is a multiplier on the whole triangle budget — the
  measured device numbers have lights improving less than geometry did, which
  makes them the frame's next cost centre. The policy runs once per
  `scene.draw()`, after culling, and has two halves:

  1. **Unreachable point lights are dropped, and this is exact.** Shading
     evaluates a point light from the face centroid and skips it beyond
     `range`; a centroid always lies inside its node's bounding sphere; so a
     point light whose influence sphere (`pos`, `range`) intersects no drawn
     node's world bounding sphere contributes exactly zero to every drawn face.
     Dropping it cannot move a cell. Directional lights are never dropped this
     way — they are parallel and global.
  2. **Past 8 active, the weakest are dropped, and this is visible.** Survivors
     are chosen by score: a directional light scores its `intensity`; a point
     light scores `intensity · range / max(range, distance(eye, pos))`. Highest
     first, ties to the **lower declaration index**. The kept set then shades in
     **declaration order** — float addition is not associative, so a rig of
     eight lights must accumulate in the order it was authored.

  Selection reads camera and rig only — never frame time, thermals or device
  identity. A rig of eight or fewer reachable lights is untouched by all of
  this, so v1 scenes and the fixtures are unaffected.
- **Batched transforms [ADDED in DevKit 2.14.0]:** `scene.placeAll(batch)` and
  `scene.visibleAll(batch)` take a flat array (or typed array) of fixed-stride
  records — `[handle, x, y, z, yaw, pitch, roll, scale, …]` at stride 8, and
  `[handle, visible, …]` at stride 2. Semantics are **exactly N individual
  calls in array order**, so a batch and a loop are interchangeable; the point
  is that a crowd moving 500 nodes crosses the JS↔native bridge once instead of
  500 times. A length that is not a multiple of the stride throws, as does a
  dead handle or a non-finite number — a partial batch may already have been
  applied when it throws, exactly as a loop would leave it.
- `scene.draw()` writes glyph + fg (and optionally bg, see shading) for
  every cell any face covers, and **leaves uncovered cells untouched** —
  the 2D buffer beneath shows through. What that buffer holds depends on the
  manifest's `eachFrame` (`manifest-v1.md` §Each frame): under `"clear"` only
  what this frame drew; under `"keep"` earlier frames too, so moving geometry
  with no sky leaves trails until the cartridge clears. Draw order in a frame:
  any 2D backdrop, then `scene.draw()`, then 2D HUD on top.

## Resource lifecycle **[ADDED — `scene.free`; DevKit version minted at release]**

```js
scene.free(handle);   // returns a resource's triangles and its slot
scene.remove(node);   // returns a node's slot (§Per-frame mutations)
```

v1.0 handed out handles and never took one back: `scene.remove` marked a node
dead and left its slot behind, and no verb freed a resource at all. That is
fine for a world built once at load and fine for nothing else. A cartridge that
**remeshes** — a world the player edits, a chunk that streams in at one range
and out at another — allocates on every remesh and deallocates never, so it
walks into the 4,096-mesh or 393,216-triangle wall a couple of minutes into play,
however small its world actually is. `scene.free` is the verb that makes a
long-running world possible.

**What `free` does.** It accepts any resource handle — mesh, terrain,
billboard or LOD chain. Its triangles come off the resident total (§Budgets) and
its slot comes off the mesh count; both walls are therefore caps on what is
**live**, not on what has ever been created. The handle dies.

**`free` refuses; it never cascades.** It throws if anything still points at
the resource:

- **a live node instances it** — `scene.remove` the nodes first;
- **a live LOD chain lists it** as a level or as its impostor — `scene.free`
  the chain first.

Silently killing the nodes that instance a freed mesh would make a dangling
reference erase a piece of the world with **no error**, which is the worst
debugging experience the API could offer. Eviction is therefore explicitly
two-step — `scene.remove(node)`, then `scene.free(mesh)` — and that is more
typing on purpose.

**`free` does not refund the per-frame construction budget.** The per-frame
synchronous construction work budget (§Budgets) measures work done in one
frame; freeing does not un-do work already done. Free as often as you like;
large mid-run builds should use `scene.stageMesh()`.

**Handles are generational.** Slots are recycled, so a handle is not a slot —
it is the slot plus the **generation** of that slot:

```
handle = generation · stride + slot

stride  = 65,536 for node handles   (slots < 65,536; the node cap is 8,192)
        =  8,192 for resource handles (slots < 8,192; the mesh cap is 4,096)
generation starts at 0, increments every time the slot is released,
and wraps at 32,768 (nodes) or 262,144 (resources) — which keeps every handle a non-negative int32.
```

Normative consequences:

- **Generation 0 is a slot's first life**, so a world that never frees anything
  hands out exactly the indices v1.0 handed out. Nothing written against v1
  handle values changes meaning.
- **A stale handle names nothing.** A handle whose generation does not match
  its slot's current generation is refused by every call that takes one, with
  the same message an unknown handle gets (`scene.place: no such node 65536`,
  `scene.free: no such resource 1024`). It never aliases whatever moved into
  the slot. Detection is exact for a slot's first 32,768 lives; past the wrap
  a handle that old may alias again, which is the standard generational-index
  trade and is stated here so ports reproduce it rather than discover it.
- **Allocation always takes the lowest free slot**, in both handle spaces. This
  is what keeps visit order (below) a function of what the world contains
  rather than of the order things were released in.

**Ordering, and why slot rather than handle.** Every ordering rule in this spec
is a pure function of the current world, and recycling must not break that.
Both the rasterizer's draw order and the query visit order (§Spatial queries)
are **ascending node slot** — formally, ties break on `(slot, generation)`,
and since at most one live node occupies a slot, slot order is already total.
Ordering on the *encoded* handle would sort every recycled node behind every
untouched one, which would make the answer depend on allocation history. It
does not.

**What this buys, observably.** `scene.stats().triangles.resident` is the one
number in the readout that can now go **down**: a streaming cartridge's
resident count **plateaus** across a long walk instead of climbing
monotonically. That plateau is the assertion a proving cartridge makes
(`glyph run --assert 'draw.triangles.resident <= …'`). `limits()` gains
nothing; the caps are unchanged.

### Resetting the scene — `scene.reset` **[ADDED in DevKit 2.39.0]**

```js
scene.reset();
```

`scene.reset()` empties the scene in one call so a game can leave one level and
build the next in the same session at the cost of the heaviest single level:

- **Every live node and every resource** (mesh, terrain, billboard, LOD chain)
  is released in both the CPU and GPU renderers, returning resident triangles,
  nodes and meshes to 0.
- **Lighting, fog, sky and camera** return to their starting defaults (the
  single-sun lighting rig, fog off, no sky, default camera). The selected
  luminance ramp (`scene.ramp`) is kept.
- **Bulk creation re-opens** until the next `scene.draw()`, so a fresh level
  may be built up to the full scene budgets without hitting the per-frame
  streaming construction meter (§Budgets).
- **Old handles stay dead.** Every released slot's generation advances before
  slots are recycled, so any handle held from before the reset throws the same
  `no such node` / `no such resource` error and never aliases a new allocation.
- **`scene.stats().resets`** increments by 1, resident and per-draw counters
  return to 0, and `frame` keeps counting draws across the session. Calling
  `scene.reset()` on an already empty scene is harmless.

A cartridge that never calls `scene.reset()` is unaffected, frame for frame.

## Shading (normative)

Flat Lambert per face, monochrome, **additive** across the rig. For a face
with camera-facing normal `n` and world centroid `c`:

```
lum = ambient
for each directional light L:                       // parallel
    lum += L.intensity · max(0, dot(n, −normalize(L.dir)))
for each point light P:                              // local, with falloff
    to   = P.pos − c
    d    = length(to)
    if 0 < d < P.range:
        x     = d / P.range
        atten = (1 − x²)²                            // smooth window, 1 at c, 0 at range
        lum  += P.intensity · atten · max(0, dot(n, normalize(to)))
lum = clamp01(exposure · lum)
```

The single-light v1 formula is the special case of this with one directional
light of intensity `1 − ambient` and `exposure = 1` — so
`scene.light(...)` and the pre-lighting default are unchanged bit-for-bit.
Point-light direction is evaluated **per face** (from the face centroid), which
is what makes a local light read as local under flat shading.

Cell output: the face's palette color as **fg**; glyph from the luminance
ramp:

```
ramp  = " .:*#%@▒▓█"            (10 glyphs, index 0 = space)
glyph = ramp[min(9, floor(lum · 10))]
```

The steps ascend by **measured ink coverage** in the console face, not by
ASCII convention. Two consequences are normative. The bright end is the block
elements `U+2592 ▒`, `U+2593 ▓`, `U+2588 █` — no punctuation glyph exceeds
0.32 coverage, so without them a fully lit face cannot read as solid and
brightness stays welded to visual density. And the dark half is *dense*
(`. : * # %`, 0.047…0.294) rather than sparse: with the bright end going
solid, a sparse low half reads as **holes** in a surface rather than as shadow
on it.

Step 6 is `@` (0.318) rather than `%` (0.294) or `*` (0.179): the seam that
reads as a change of *material* rather than of tone is the one where
punctuation hands off to the blocks, and `*`→`▒` made that seam a 1.98× jump
in coverage. `@`→`▒` is 1.11×.

Ramp **length** is fixed at ten: it is the quantization divisor, the outline
pass indexes it, and `MINIMUM_RAMP_STEP` names a step by number. Which glyph a
step draws is a glyph-channel refinement (§Conformance); how many steps exist
is not.

### Ramp selection **[ADDED — `scene.ramp`; DevKit version minted at release]**

The ramp above (`deep`) is the **default**, and the one every conformance
fixture is recorded against. It is also **console-selectable**: a console MAY
offer the catalogue below as a console-wide setting (the GlyphDeck deck does,
under DEV OPTIONS → RAMP), in which case the player's choice — not the shipping
default — is what an unset cartridge draws with, and what `scene.ramp(null)`
restores. The setting is invisible to a 2D cartridge, which never enters this
pass. A cartridge MAY select a ramp for itself:

```js
scene.ramp('classic');     // select by id
scene.ramp(null);          // (or no argument) restore the console's ramp
const c = scene.ramps();   // { active, variants: [{ id, label, glyphs }, …] }
```

Retained state, like `scene.sky`: one call replaces the selection, it may be
made any number of times while a scene runs, and the **next** `scene.draw()`
draws with it. Selection has no other effect — it never allocates, never
invalidates a resource, and never touches **fg** or **coverage**.

Resolution is **total**. An id no implementation of this spec is required to
know MUST fall back the same way `null` does rather than throw: a ramp is a
look, not a contract, and a cartridge authored against a newer devkit has to
keep running.
A non-string id is the one error case (`scene.ramp: id must be a string or
null`) — that is a programming mistake, not version skew.

`scene.ramps()` answers a frozen catalogue in menu order, so a cartridge can
build a ramp picker without hardcoding the list. `id` is stable forever;
`label` is display text and MAY be re-worded; `glyphs` is always exactly ten
characters.

The variants, dark → bright:

| id | label | glyphs | why it exists |
|---|---|---|---|
| `deep` | DEEP (DEFAULT) | `` .:*#%@▒▓█`` | the default: blocks at the bright end over a dense dark half, so low steps read as shadow rather than as holes |
| `classic` | CLASSIC (V1 ASCII) | `` .:-=+*#%@`` | the pre-block v1 ramp, kept as the baseline `deep` was judged against. Not monotonic in coverage — that is the bug the measured ordering fixed |

The catalogue was wider during the on-device A/B (`blocks`, `soft`, `solid`);
those ids were retired when `deep` was ruled. Retired ids resolve like any
other unknown id — to the console's ramp — so a cartridge that names one still
runs.

Every variant is **exactly ten steps**, so a selection re-letters the picture
without moving a single quantization boundary: the step a cell lands on is
independent of which variant is active.

`lum` is per **face** and clamped — it is what **fg** indexes, and that is
exact-match conformance. The **glyph** is chosen per *cell* from a richer
pipeline; see §Glyph selection below.

Depth-tested per cell: one sample at the cell center; depth is the
perspective-correct interpolated view distance (interpolate `1/w` linearly
in screen space, `w = −zView`; depth = `1/interp(1/w)`; smaller wins).
Coverage: the cell-center sample lies inside the screen-space triangle
(edge functions, winding normalized; fixtures avoid exact-edge samples).
Triangles crossing the near plane are clipped against it; triangles fully
behind it are discarded.

### In-hue shading **[NORMATIVE, opt-in]** · **[R2: ramps are generated]**

When the manifest declares `"colors": 32` **and** the rig sets
`shadeInHue: true`, the fg is not the face's authored index — it is the
**variant of that color chosen by luminance**. A face keeps its hue; the light
picks how far up that hue's ramp it sits:

```
ramp   = RENDERED_RAMP[faceColor]      // §Rendered palette
fg     = ramp[min(len−1, floor(lum · len))]
```

Those two conditions together are **rendered-palette mode**, and since R2 the
ramps they select are the *generated* ones — twelve steps for a hue, sixteen for
the grays — not the three authored dark/base/bright. That change is the whole of
R2's shading half; see §Rendered palette for the table, the generation function
and the gate.

The glyph is still `ramp[floor(lum·10)]` as above — so light reads in **both**
the color (ramp step) and the glyph. This stays inside the closed palette (fg is
always a palette index; premise #4 holds). It is **gated**: at 16 colors, or with
`shadeInHue` false/absent, fg is the authored index exactly as before — so
16-color cartridges and every fixture recorded before R2 are unaffected.

### Glyph selection (specified)

The formula above is the *tone* a cell starts from. What a covered cell
actually writes is chosen **per cell**, from four inputs. This is specified
behaviour — the reference rasterizer and the console implement it
identically, and the golden fixtures record it — but it stays inside the
**glyph** conformance channel, which is advisory (see §Conformance): it never
moves fg or coverage, and an implementation with different display metrics
may still deviate.

1. **Per-cell luminance.** With a rig that holds a **point** light, a face's
   three corners are shaded from the corner positions (same flat normal), and
   the cell's luminance is the perspective-correct interpolation of the three
   — so a local light falls off *across* a quad instead of flattening it to
   one value. Gated on face size: a face spanning fewer than
   `3` cells in **both** screen axes takes its centroid value at all three
   corners. Directional-only rigs skip the whole path (the value cannot vary).

2. **Tone curve.** Glyph selection uses the **unclamped** `exposure · Σ`,
   mapped through a rational shoulder rather than the hard clip, so an
   over-lit scene keeps its ordering:

   ```
   shoulder = 0.9
   toneCurve(raw) = raw <= shoulder ? max(0, raw)
                  : shoulder + h · (o / (1 + o))   where h = 1 − shoulder
                                                         o = (raw − shoulder) / h
   ```

   Pure arithmetic, no transcendental, so ports land on identical doubles.
   fg still indexes the **clamped** value — the curve is glyph-only.

3. **Ordered dither.** The quantization threshold is a 4×4 Bayer lookup
   instead of `floor`'s implicit `0.5`, which is what removes the contour
   bands ten ramp steps otherwise draw across every gradient:

   ```
   bayer = [ 0, 8, 2,10,   12, 4,14, 6,    3,11, 1, 9,   15, 7,13, 5]
   t(col,row) = (bayer[(row & 3)·4 + (col & 3)] + 0.5) / 16
   step       = clamp(0, 9, floor(toneCurve(raw)·10 + t(col,row) − 0.5))
   glyph      = ramp[step]
   ```

   Deterministic by construction — keyed on (column, row), no PRNG — so the
   same scene draws the same screen forever.

4. **Oriented edge glyphs.** A cell straddling a **feature edge** of the model
   takes `-` `/` `|` `\` instead of a tone glyph. Feature edges are computed
   once per mesh at creation from the geometry alone: an edge counts when it
   is a **boundary** (used by exactly one face, or by three or more) or a
   **crease** (its two faces' normals satisfy `dot < cos 50°` =
   `0.6427876096865393`). Positions are welded at `1e-6` first, so split
   vertices still find their adjacency. Interior diagonals of flat quads are
   silent — the tessellation is not the shape.

   At raster time the rasterizer's own signed edge functions give the exact
   perpendicular distance in cells (`e / |edge|`). A cell picks the **nearest**
   feature edge within its radius — `1.0` cells for a boundary, `0.5` for a
   crease (a crease draws from both of its faces, so a full cell would come
   out two thick). Edges shorter than `4.0` cells on screen are not drawn, and
   neither is an edge on a cell below ramp step `2` (an unlit mesh must not
   read as a glowing wireframe). The glyph is the 45° bucket of the edge's
   **visual** direction, with cells taken as 2:1 tall:

   ```
   vx = dx,  vy = dy · 2                        (dy grows downward)
   |vy| <= |vx|·tan22.5°  →  '-'
   |vx| <= |vy|·tan22.5°  →  '|'                (tan 22.5° = 0.41421356237309503)
   otherwise sign(vx) == sign(vy) ? '\' : '/'
   ```

5. **Depth-discontinuity outline.** After rasterizing, one full-grid pass marks
   the cells that stand in *front* of a break in the surface — the silhouettes
   feature edges cannot see, because they exist only in the frame. The test is
   a second difference on **inverse** depth (exactly linear across any planar
   surface, so a grazing floor never outlines; sky is inverse depth 0):

   ```
   curvature = max over the horizontal and vertical axes of
               1/d − (1/d[prev] + 1/d[next]) / 2      (interior cells only)
   outlines when curvature > 0.06 · (1/d)
   step  ->  step >= 4 ? max(1, step − 3) : min(9, step + 3)
   ```

   Pushing *away* from the cell's own tone, not always darker: a silhouette has
   to separate from whatever it is drawn against. Cells whose glyph already
   carries shape — edge glyphs, billboard art — are left alone.

**Permitted refinements (non-normative):** an implementation MAY use
half-blocks (`▀▄`) with fg+bg for higher effective resolution, and MAY use
fancier glyph selection (shape-vector matching à la
alexharri.com/blog/ascii-rendering) — so long as the conformance tolerances
below pass. Lighting must never introduce a color outside the closed palette.

## Rendered palette (normative)

The console has **32 authored anchors** and **128 generated rendered entries**.
The anchors are what a person paints with; the rendered entries are what the 3D
pass shades out of.

**Why there are two tables.** The 32 gave each hue exactly three steps — dark,
base, bright — while gray got eight. In-hue shading therefore quantized a red
surface's entire tonal range to three colors, so light read as three flat bands
on a red wall and as a gradient on a gray one. The obvious fix, "author more
colors", is not available: an art code is a *single character*, the code table is
full at 32, and there is no 33rd code. So the second table is generated instead
of authored, and generation is what makes it free — a per-game manifest palette
still declares 32 colors and gets all 128 reshaped to match.

### Layout

Rendered entries are palette indices **32…159**, immediately above the anchors.
The byte ceiling is 254 and index **255 remains the background sentinel**.

| indices | block | contents |
|---|---|---|
| 0…31 | **authored anchors** | unchanged; the only indices an art code, a manifest `palette`, `scene.mesh` `faceColors`, `recolor` or `scene.fog({color})` may name |
| 32…127 | 8 hues × 12 steps | `32 + hue·12 + step`, dark → bright |
| 128…143 | 16 grays | the authored 8-gray ramp, doubled |
| 144…159 | 16 atmosphere roles | what §Sky and §Fog anchor on |

Hue order is **red, orange, yellow, green, teal, blue, purple, pink** — the order
the pre-R2 hue ramps used. Each hue's three authored anchors are:

```
red    20 4 12    orange 21 5 28    yellow 22 6 14    green  23 7 13
teal   24 8 29    blue   25 9 15    purple 26 10 30   pink   27 11 31
gray   0 16 17 3 18 2 19 1     (black·ink·charcoal·dimGray·slate·gray·silver·white)
```

The atmosphere roles, in block order: `nightDeep`, `nightBase`, `nightHaze`,
`zenithDeep`, `zenith`, `mid`, `horizonHigh`, `horizon`, `groundHaze`,
`overcastLight`, `overcastMid`, `overcastDark`, `overcastDeep`, `sunCore`,
`sunHalo`, `moon`.

### The generation function

Deterministic, pure, and **bit-identical across implementations** — the table is
an fg table, and fg is the exact-match conformance channel. Input: the 32 anchors
as sRGB triples, whatever the screen is currently resolving them to. Output: 128
`(r, g, b)` byte triples.

**Color space.** OKLab, with two substitutions made *because* of the bit-identity
requirement:

- **Gamma 2.0, not the sRGB piecewise curve.** `linear = c·c`, `encode =
  sqrt(linear)`. `pow(x, 2.4)` is not required by IEEE-754 to be correctly
  rounded and no two libms agree on it. `sqrt` **is** one of the five operations
  IEEE-754 requires to be correctly rounded, so it is exact everywhere by
  definition.
- **A fixed-iteration cube root, not `cbrt`.** Neither `Math.cbrt` (ECMA-262:
  implementation-defined precision) nor libm's is bit-guaranteed. Instead:

  ```
  cbrtFixed(x):  x <= 0 -> 0
                 y = 1;  repeat 48 times:  y = (2·y + x/(y·y)) / 3
  ```

  Pure `+ − × ÷` from a constant seed for a constant count, so both ports perform
  the same rounding steps in the same order. Called ~200 times when a palette is
  installed, never per frame.
- **Interpolation is in OKLab, not polar OKLCH.** What OKLCH adds over OKLab is a
  perceptually uniform lightness axis — which is `L`, identical in both — and hue
  interpolation along an arc rather than a chord. Every ramp here interpolates
  between anchors of the *same hue family*, where arc and chord differ by less
  than a quantization step; and the two places chroma is deliberately scaled are
  uniform scalings of `(a, b)`, which is exactly "hold h, scale C". So the OKLCH
  intent survives without pinning `atan2`, `sin` and `cos`.

The OKLab matrices are Björn Ottosson's, transcribed verbatim, and **term order
is normative** (float addition is not associative). An implementation MUST NOT
contract `a·b + c` into a fused multiply-add.

**Hue ramps — five knots at steps 0 / 3 / 6 / 9 / 11:**

```
floor   = { L: min(0.06, dark.L),    chroma: dark.chroma   · 0.35 }
dark    = the authored dark anchor
base    = the authored base anchor
bright  = the authored bright anchor
ceiling = { L: max(0.97, bright.L),  chroma: bright.chroma · 0.25 }
```

Steps between knots are linear in OKLab. The three authored anchors land on exact
steps, so **a rendered ramp is the authored palette with the gaps filled in**,
not a re-interpretation of it. Spacing is even across the authored range; the
ceiling is a two-step highlight tail rather than a third of the ramp, because the
near-white end is where a glyph console has least to say (glyph step 9 is already
a full block) and the dark end is where it has most. Floor and ceiling are derived
per hue, so a red shadow stays a red shadow. The `min`/`max` keep the ends outside
the authored range even when an author pushes an anchor past them — a ramp that
doubles back reads as an artifact, not as a palette.

**The gray ramp** does not get the five-knot treatment: it already has eight
authored anchors and they are the most carefully tuned colors on the console.
Index `2k` is authored anchor `k`; index `2k+1` is the OKLab midpoint of anchors
`k` and `k+1`; index 15 is the ceiling `{ L: max(0.97, white.L), a: white.a, b:
white.b }`. Uneven spacing in the authored grays is inherited on purpose.

**The atmosphere block** is OKLab mixes of the two blocks above, where `blue`,
`teal`, `orange`, `yellow` name those hues' generated ramps and `gray[n]` the
generated gray ramp:

```
nightDeep     = mix(blue[1],  gray[0],  0.70)     overcastLight = mix(gray[12], blue[7], 0.12)
nightBase     = mix(blue[2],  gray[0],  0.55)     overcastMid   = mix(gray[10], blue[6], 0.12)
nightHaze     = mix(blue[3],  gray[2],  0.35)     overcastDark  = mix(gray[7],  blue[5], 0.12)
zenithDeep    = blue[4]                           overcastDeep  = mix(gray[5],  blue[4], 0.12)
zenith        = blue[6]                           sunCore       = yellow[11]
mid           = blue[8]                           sunHalo       = mix(orange[10], yellow[11], 0.35)
horizonHigh   = mix(teal[8],  blue[8],  0.30)     moon          = mix(gray[14], blue[9], 0.15)
horizon       = mix(blue[10], gray[13], 0.55)
groundHaze    = mix(horizon,  gray[8],  0.45)
```

`groundHaze` reads `horizon`, so the block is computed in the order listed.

**Encoding.** OKLab → linear sRGB, clamped per channel to [0,1], then `byte =
floor(sqrt(linear)·255 + 0.5)`. Per-channel clamping rather than chroma
compression: a step that leaves the gamut asked for more chroma than the display
has, and the honest 8-bit answer is the most saturated color in that direction —
while a gamut-boundary search would be an iteration whose *trip count* depends on
the value, which is exactly what cannot be kept bit-identical. The rounding is
written out because JS rounds halves toward +∞ and Swift rounds them away from
zero.

**Knot re-stamping.** After generating, the entries at the knot steps (3, 6, 9 of
each hue; the even indices of the gray ramp) are overwritten with the anchors'
**own** bytes. The round trip very nearly agrees already — `red` at (0.80, 0.25,
0.25) comes back as exactly `#cc4040` — but a channel that lands on a rounding
boundary does not: `slate` is 0.50, i.e. 127.5, and a last-ulp wobble in the cube
root flips two channels to 127 and turns a neutral gray faintly warm. Stamping
makes "the anchors are *in* the ramp" exact rather than nearly exact.

### The gate

Rendered indices are emitted only in **rendered-palette mode**: manifest
`"colors": 32` **and** `scene.lighting({ shadeInHue: true })`. In that mode the
whole 3D pass — face fg (§Shading, in-hue), the sky's palette roles (§Sky) and
the fog anchor (§Fog) — draws from the generated table. Outside it, nothing
changes: a classic-16 cartridge and a 32-color cartridge that has not opted in
both rasterize byte-for-byte as they did before R2, which is what keeps every
pre-R2 fixture valid.

`shadeInHue` is one flag doing two jobs, and that is deliberate. There is no
sensible configuration in which a scene wants twelve-step hue ramps but a
three-blue sky, or a generated atmosphere but flat authored face colors — they
are one look. A second flag would only be a way to ask for half of it.

### What is *not* rendered

The rendered indices are engine output, never author input. A cartridge cannot
name one: `faceColors`, art codes, `recolor` and `scene.fog({ color })` all
validate against the cartridge's `paletteSize` (16 or 32) exactly as before. This
is what keeps the authoring surface the size of the code table while the renderer
has as many shades as it needs.

## Emissive faces (normative)

A face that is *painted* as a light source becomes one.

```js
scene.mesh({ vertices, indices, faceColors, emissive: { 14: 0.9 } });
// "every face painted brightYellow emits at 0.9"
```

`emissive` is an optional **material map on the mesh**: palette index → strength,
keyed the same way `scene.node`'s `recolor` is. Absent, null, or a map whose every
entry is zero means "no emitters", and rasterizes byte-for-byte as it did before
R2.

**Keyed by color, not by face.** An imported mesh has thousands of faces and no
stable face numbering, but it does have a paint job — and the paint job is
already how the author says "this part is the sign". It also means the emitter's
color *is* its own color: there is no second color to declare, and no way for the
light and the surface to disagree about what the sign is made of.

- Validation throws: `emissive` not an object (or an array), a key that is not a
  palette index within the cartridge's palette, a value that is not a finite
  number ≥ 0.
- **At most 64 faces of one light-casting mesh may emit** (the same number a rig may declare),
  checked at creation with the message naming the cap. Because the map is keyed
  by color, a careless key turns a whole painted region into emitters; failing at
  creation is where the author can still do something about it.

**Two effects, independent of each other.**

1. **The face lights itself.** Its luminance is *floored* at the emissive
   strength: `lum = max(emissive, Σ lights)`. A floor rather than an addition —
   `emissive: 1` means "reads as a light source", not "one more unit on top of
   whatever else is shining on it". This is evaluated per face (and at the face's
   corners on the gradient path), and it sits **outside the light policy**: a sign
   that went dark because its own derived light lost a ranking would be an
   unacceptable failure mode.

2. **The face lights the room**, by contributing a **derived light** to the rig.
   Derived lights are appended *after* the authored rig and enter the same
   per-frame policy as an authored one (§Lighting) — unreachable point lights are
   culled exactly, and past `MAX_ACTIVE_LIGHTS` the weakest are dropped. Because
   they are appended, an author's own lights win every tie.

**`castLight: false` keeps the first effect and drops the second.** The painted
faces are as bright as ever and add no derived light, so they never compete for
`MAX_ACTIVE_LIGHTS`, and the 64-face limit does not apply. It is for the many
and the brief: tracers, sparks, muzzle flashes, windows on a far-off town. The
default is `true`; anything but a boolean throws.

For a face with world centroid `c`, geometric normal `n` (winding order, *not*
camera-flipped) and world area `A`:

```
radius = sqrt(A)
radius >= 8.0   ->  directional light, direction = n, intensity = emissive
otherwise       ->  point light at c + n·(radius/2),
                    intensity = emissive,  range = radius · 12
```

`direction` is the direction light *travels*, so it leaves the face on its front
side. The point light is pushed half a radius off the surface so the surface it
sits on is lit rather than grazed.

**Why a big flat face is directional.** A 40-unit glowing wall modelled as a point
light at its centre lights the middle of the room and leaves the corners black,
which is the opposite of what a large soft source does. A directional light is the
cheap stand-in for an area source that a flat-shaded renderer can afford: no
falloff, parallel rays. The threshold is **absolute world units**, not a ratio,
because "large" here means large relative to the room, and the room is measured
in world units.

**Determinism.** Derived lights are produced in draw order (node order) over each
mesh's ascending face list, so the derived rig is a pure function of the scene and
never of frame timing. Past `MAX_DECLARED_LIGHTS` in total the extras are simply
not created, cut by declaration order rather than by strength — so the set is
stable as the camera moves. Ranking by strength is the *policy's* job, one stage
later, and it is already specified to be a pure function of camera + rig.

## Sky-tinted ambient (normative)

Before R2, `scene.sky` and `scene.lighting` were two unrelated systems that
happened to be on screen at the same time. A cartridge could set a midnight sky
and a 0.4 ambient and get a world whose shadows were as open as noon. Nothing in
the pipeline knew that the sky *is* the ambient — that the reason shadowed
surfaces are not black outdoors is that the whole dome is a light.

So the ambient floor is a **hemisphere**, not a constant. An up-facing surface
receives the sky; a down-facing one receives the bounce off the ground; the two
magnitudes come from the sky mode:

```
tint = ground + (sky − ground) · (n.y · 0.5 + 0.5)
lum  = ambient · tint + Σ lights          // then exposure, exactly as before
```

| `scene.sky` | ground | sky |
|---|---|---|
| `'day'` | 0.75 | 1.35 |
| `'overcast'` | 0.90 | 1.15 |
| `'night'` | 0.55 | 1.05 |
| none | **1** | **1** |

`n.y` **is** the dot product with world up, so this costs no dot product the
renderer was not already holding — the "one dot product per face" budget is spent
before it is asked for.

The values are **multipliers**, so `scene.lighting({ ambient })` keeps meaning
what it meant: the author sets the overall fill level, the sky decides its
*shape*. Day has the widest spread because a clear dome is a strongly
directional source; overcast is nearly flat because under a deck the whole dome
*is* the source, which is exactly why overcast light has no modelling in it;
night is dim and top-lit because the ground gives almost nothing back.

The last row is normative and load-bearing: with no sky the tint is the literal
constant `1`, `ambient · 1` is exact in IEEE-754, and every fixture recorded
before R2 is arithmetically untouched.

**The tint is luminance, not color, and that is a division of labour rather than
a shortcut.** A glyph console carries a face's atmosphere in its *fg*, and there
is already a mechanism for walking fg toward an atmospheric anchor: fog (§Fog),
which dithers toward the sky's own palette role and resolves against the same sky
state. A second, competing color channel would put two ordered dithers on one
cell and turn a wash into a coarse checkerboard — the exact failure §Fog
documents for sharing a Bayer lattice. **Ambient decides where the light comes
from; fog decides what color the air is.** Together they are the one system the
sky and the rig were supposed to be.

## Sky (normative)

`scene.sky(config)` sets the skybox — the retained background of the 3D
world. Like `scene.lighting`, one call **replaces the whole sky state**;
`scene.sky(null)` (or calling with no argument) clears it. With no sky, the
uncovered-cells-show-2D behavior above is unchanged. With a sky, every
`scene.draw()` first paints **every cell of the grid** from the sky sampler
(so the 3D pass becomes full-screen and the 2D buffer beneath never shows
through — HUD drawn *after* `scene.draw()` still overlays), then rasterizes
nodes as usual; the sky sits at infinite depth, so geometry always wins.

```js
scene.sky({ mode: 'night', stars: true, moon: true, clouds: false });
scene.sky({ mode: 'day', clouds: true, drift: t * 0.02 });
scene.sky({ mode: 'day', clouds: true, twilight: 0.5 });   // sunset
scene.sky({ mode: 'overcast' });
scene.sky(null);
```

- `mode` — `'night'` (near-black sky; optional `stars`, `moon`, `clouds`),
  `'day'` (solid blue elevation gradient paling to a hazy horizon; the **sun
  disc is always drawn** at the anti-direction of the rig's **first
  directional light** — lighting and sky agree on where the sun is; no directional
  light → no disc; optional `clouds`), or `'overcast'` (solid gray cloud
  deck; the toggles are ignored — overcast IS clouds).
- `twilight` — finite number, default 0, clamped to 0…1, `'day'` only: how
  far the sun has gone down. See §Twilight.
- `stars` / `moon` / `clouds` — booleans, default `false`.
- `drift` — finite number, default 0; slides the cloud field horizontally
  (pass a slowly growing value to animate drifting clouds). Wrapped to
  ±1e9 internally.
- `starSize` / `moonSize` / `sunSize` / `cloudSize` — relative scales,
  finite numbers > 0, default 1 (the reference size). Disc sizes (moon,
  sun) scale the angular radius in `1−cosθ` space — `1 − t < base · size²`,
  pure multiplication, no trig, so ports stay bit-identical. `starSize`
  coarsens the star lattice (`26 / size`): a bigger star covers more
  cells. `cloudSize` scales the cloud-noise frequency (`1.4 / size`):
  bigger clouds, fewer of them (applies to overcast too).
- `starDensity` — finite number > 0, default 1; multiplies the
  star-per-lattice-cell odds independently of `starSize`, by shrinking the
  hit modulus: `h % max(1, round(19 / density)) === 0` (integer-only, so
  ports stay bit-identical; 1 is exactly the reference `h % 19`). The
  modulus quantizes: nearby density values can land on the same field.
- Validation throws: non-object/non-null config, unknown `mode`,
  non-finite `drift`, any size/density that is not a finite number > 0.

**Sampling is by direction and fully deterministic.** Each cell casts its
view ray through the cell center using the camera basis; the sampler maps
the ray's world direction to a glyph + fg. Stars and cloud noise come from
integer lattice hashes of the direction (never a PRNG), so a given camera
always sees the same sky, rotating the camera pans it like a real skybox,
and translation leaves it fixed (infinitely far). The moon is a disc at the
fixed world direction `normalize(0.45, 0.6, −0.66)`. Clouds layer **on
top** of the sun/moon/stars — thick cloud occludes them; the sun peeking
between clouds is intended behavior.

The exact sampling algorithm (hash, noise, band thresholds, glyph and
palette choices per mode) is defined by the reference implementation
and pinned by the `sky-night`, `sky-day`
and `sky-overcast` fixtures; ports must reproduce it bit-for-bit. Palette
use is gated like everything else, in **three tiers** since R2: at classic 16 a
sky gets the nearest classic color; at `"colors": 32` it uses the extended
indices (silver, navy, slate, charcoal, brightTeal); and in **rendered-palette
mode** (§Rendered palette) it draws from the generated **atmosphere block**
instead of borrowing authored slots. A sky never emits an index outside what its
tier allows.

That third tier is a real fix, not a re-labelling. Before it the day haze band
literally *was* `silver`, so the sky and the surfaces competed for the same 32
colors — a cartridge that wanted a warm silver got a warm sky — and the day
gradient had exactly three blues to spend on a whole dome. The roles below keep
their names and their relationships in every tier, so everything downstream
(including §Fog's anchor table) is written once.

**Solid fill, not texture (normative).** The sky is the background of the
3D world, so a region of it that carries no detail MUST be drawn as a
uniform field — never as a dither of ASCII punctuation. Concretely:

- A flat region is filled with **U+2588 FULL BLOCK** in the region's color.
  Where the region's color IS the console background (index 0 `black`), the
  fill is a **space** (U+0020) instead — a true empty cell rather than black
  ink on black.
- Elevation banding in `'day'` is a gradient of **color steps on solid
  cells**, with `bandDither` jittering the boundaries between adjacent color
  steps so they read as a blend. Ink density does not encode elevation. The
  bands, by dithered elevation `e`:

  | `e` | role | 32-color | classic 16 |
  |---|---|---|---|
  | > 0.62 | deep zenith | navy | blue |
  | > 0.5 | zenith | blue | blue |
  | > 0.22 | mid sky | brightBlue | brightBlue |
  | > 0.08 | upper horizon | brightTeal | teal |
  | > −0.06 | **horizon haze** | silver | gray |
  | raw elevation > −0.34 | ground haze | gray | dimGray |
  | otherwise | below horizon | background (empty cells) | |

- **`'day'` gets PALER and LESS SATURATED toward the horizon, never darker**
  (normative). More air is in the way at low elevation, so the sky scatters
  up to a bright haze there; a horizon that fades toward black is backwards.
  Luminance rises and saturation falls at every step down the table above.
  The haze band MUST be dimmer than the sun disc and its halo, so the sun
  still reads as the brightest thing in the sky.
- The horizon haze band **straddles the horizon line** rather than stopping
  at it, and it is the same palette role fog anchors on (§Fog). That is what
  makes distant terrain fading into fog visually continuous with the sky just
  above it: no seam at the horizon line.
- **Below the horizon line the sky is still atmosphere, not nothing.** A
  world is finite and a sightline is not, so past the far edge of the terrain
  the cells between the ridge and the horizon are sky; drawing them as
  background puts a black hole under the horizon exactly where the haze
  belongs. Only **steeply** down — below raw elevation −0.34, where the
  ground a player stands on always covers it — is the sky the background
  color, hence empty cells. That one cut reads the **raw** elevation, not the
  dithered one, so the boundary between a solid fill and empty cells stays
  clean instead of scattering loose blocks.
- **Twilight.** `scene.sky({ mode: 'day', twilight })` moves a day sky from
  plain day (0) through gold, orange and violet to nearly dark (1), in eight
  steps, by swapping the palette entries its roles use; the sampling is
  untouched, so 0 is exactly the plain day sky. Fog's default color follows the
  horizon, and its default luminance falls as `0.90 − 0.75·twilight`; ambient
  walks from day's row toward night's. The game moves the sun: lower the first
  directional light as `twilight` rises, take its intensity to 0 as it reaches
  the horizon, and change to `'night'` once `twilight` is 1. Run it backwards
  for a sunrise.
- `'overcast'` is four solid gray steps chosen by cloud-noise density; the
  deck's structure is tone, not texture. At and below dithered elevation 0.12
  the deck gives way to the same three-band structure: a solid band in the
  **overcast-mid** role down to −0.06 (the horizon is the *bright* edge of an
  overcast sky — light arrives under the cloud base — and holding it at the
  role §Fog anchors overcast on keeps that edge seamless too), the
  **overcast-dark** role below that, and background below raw elevation
  −0.34.
- The **sun disc is blocks, and steps by color while it is solid**: full
  block in the sun-core role out to `1 − t < 0.003·size²`, full block in the
  sun-halo role out to `0.0062·size²`, then one feathered ring of **U+2593
  DARK SHADE** in the sun-halo role out to `0.0105·size²`. Coverage is not
  used to dim the interior: a partly inked cell shows the console background
  through its gaps, not the sky behind it, so reducing coverage on a bright
  object mixes it toward black.
- Glyph texture is reserved for **genuine point detail**: stars (`*`, `+`,
  `.`), the moon (`@`, `%`), night's cloud streaks, and the **rim** of a day
  cloud — a cloud interior is a full block, and its edge feathers out
  through **U+2593 DARK SHADE** and **U+2592 MEDIUM SHADE** before reaching
  open sky.
- `'night'` is the same rule at its limit: its base color is the console
  background, so its fill is already an empty cell and only stars, the moon
  and cloud streaks put ink down.

The block elements U+2588/2593/2592 are present in the console face
(`IBMPlexMono-Bold`) and in the studio's web font; a renderer MUST be able
to draw them.

## Fog (normative)

`scene.fog(config)` turns on distance fog — aerial perspective, the thing that
makes a far ridge read as *far* rather than as dark. Retained-mode like
`scene.lighting` and `scene.sky`: one call **replaces the whole fog state**, and
`scene.fog(null)` (or calling with no argument) turns it off.

**Fog is OFF by default**, and off is exactly off: a cartridge that never calls
`scene.fog` rasterizes byte-for-byte as it did before fog existed.

```js
scene.fog({ start: 40, end: 520, density: 0.85 });   // anchors follow the sky
scene.fog({ end: 300, color: 29, luminance: 0.7 });  // anchors named outright
scene.fog(null);
```

- `start` — finite number ≥ 0, default 0. View distance where fog begins.
- `end` — finite number, **required**, and strictly greater than `start`. View
  distance where fog reaches `density`.
- `color` — palette index, default **the sky's own anchor** (below). The
  atmospheric color distant surfaces converge on.
- `luminance` — number, clamped to [0,1], default **the sky's own anchor**. The
  luminance-ramp position an infinitely distant surface takes.
- `density` — number, clamped to [0,1], default 1. The cap on the fog factor.
  Below 1, the farthest surface keeps some of its own color and tone, so the
  horizon still carries a silhouette instead of dissolving into flat sky.
- Validation throws: non-object/non-null config, any unknown key, `start` not a
  finite number ≥ 0, `end` not a finite number, `end` not greater than `start`,
  `color` not an integer palette index within the cartridge's palette,
  `luminance`/`density` not finite numbers.

**Anchors follow the sky.** When `color` or `luminance` is omitted it is
resolved **per `scene.draw()`** against whatever `scene.sky` state is set at
that moment — so a cartridge that cross-fades day into night gets atmosphere
that follows without re-authoring. The table is exactly:

| sky | `color` | `luminance` |
|---|---|---|
| `'day'` | the sky's horizon role | 0.75 |
| `'overcast'` | the sky's overcast-mid role | 0.45 |
| `'night'` | the sky's night-base role | 0.05 |
| none | 0 (black) | 0 |

The palette roles are the ones §Sky already defines, so fog never emits an index
outside the cartridge's palette, and "fog converges on the sky" is true by
construction rather than by the author copying an index across.

**The fog factor.** For a covered cell of perspective-correct view depth `d` —
distance along the camera's forward axis, the value the depth buffer already
holds, *not* radial distance:

```
d <= start  ->  f = 0
d >= end    ->  f = density
otherwise       t = (d − start) / (end − start)
                f = density · t·t·(3 − 2t)
```

Smoothstep, so neither end has a crease: a straight ramp puts a visible contour
exactly at `start`, where the derivative jumps, and a glyph grid draws that
contour as a hard line across the middle distance. Deliberately **not**
exponential — bounded fog makes the horizon an authored fact rather than an
asymptote, and the polynomial keeps ports bit-identical without a reproducible
`exp` (same discipline as the tone curve's rational shoulder, §Glyph selection).

**What `f` does, at the moment the cell wins the depth test.** Two channels,
because a glyph console carries brightness in two places:

1. **Tone.** The fog lerp sits between the tone curve and the dithered
   quantizer, so `toned` becomes `toned + f · (luminance − toned)` and the ramp
   step is taken from that. Under a bright day sky this moves distant surfaces
   *up* the ramp (they brighten into the haze); under a night sky, down toward
   empty cells. `f = 0` short-circuits, which is what makes an unfogged scene
   arithmetically untouched.
2. **Color (fg).** The cell's fg is walked toward `color` by a **4×4 ordered
   dither**: the cell takes `color` when `f > threshold(column + 2, row + 1)`,
   using the same Bayer matrix §Glyph selection defines. A closed palette has no
   in-between color, so the walk is spatial — at factor `f` about `f·16` cells
   in every sixteen land on the fog color and the eye integrates the mix. The
   lattice is read at an offset from the one the luminance ramp uses, so the two
   dithers do not lock together into one coarse checkerboard.

**Billboards fog in color only.** A billboard's glyphs are authored art, not a
tone, so there is no ramp to walk; its fg takes the same dither at the sprite's
single depth. Without this, a LOD chain's far-field impostor would be the one
thing on screen ignoring the atmosphere, which is exactly where it is most
visible.

**The sky is never fogged** — it *is* the fog target, and it sits at infinite
depth. Nor is the depth-outline post-pass fog-aware: outlines are carried in the
glyph and remain a pure function of the depth buffer.

Fog changes **fg**, the exact-match conformance channel, so it is normative in
the same way in-hue shading is: an implementation must reproduce the factor
curve and both dithers bit-for-bit. Because fog is opt-in and off by default,
every fixture that predates it is unaffected.

## Culling — invisible, with one normative constraint

An implementation SHOULD cull: nodes and sub-node **chunks** whose world
bounding volume lies entirely outside the view frustum draw nothing, so
skipping them is free. The reference does this, and it is what makes a world
larger than the visible working set affordable at all.

Culling is defined to be **invisible** — it may only ever remove work, never a
cell. Two constraints follow, and both are normative:

1. **A volume may only be dropped when it is entirely outside a plane.**
   Conservative, always; a sphere containing the camera is never dropped.
2. **Culling must not reorder faces.** The depth test is `<`, so at a tied
   depth the first face to reach a cell keeps it. An implementation that tiles
   a mesh spatially must therefore carry chunk membership *per face* and keep
   iterating faces in their authored order, skipping culled ones — a filter
   over the original order, never a permutation of it. (Reordering into
   contiguous per-tile ranges is the obvious implementation and it is the one
   that breaks this rule.)

The reference implementation offers `createScene(..., { culling: false })` so
the claim is directly testable: draw a scene both ways and the grids must be
byte-identical. A port is encouraged to have the same switch.

It is a harness hook and never reaches a cartridge — there is no verb for it.

## Budgets **[DERIVED in DevKit 2.14.0]**

Updated in DevKit 2.42.0: the caps are **derived from a provisional
scene-memory budget** (worker arrays, host mirror, GPU textures, and
construction scratch) divided by documented per-item costs:

```
SCENE_MEMORY_BUDGET = 48 MiB  (provisional until profiled on real iPhones)
bytes per triangle  = 96      (worker arrays, host mirror, GPU texture share)
bytes per node      = 512     (transform, bounds, recolor, chunk state)
bytes per mesh      = 4096    (resource record + chunk index)

triangles = floor(budget · 0.75 / 96) = 393,216
nodes     = 8,192   (within NODE_HANDLE_STRIDE = 65,536)
meshes    = 4,096   (within RESOURCE_HANDLE_STRIDE = 8,192)
```

- ≤ **393,216 triangles** resident across all meshes + terrains, AND total
  resident + staged + construction scratch bytes ≤ **48 MiB** (provisional)
- ≤ **8,192 nodes** live at once
- ≤ **4,096 meshes** (terrains, billboards, LOD chains, and active staged jobs
  each count against it)
- ≤ **65,536 synchronous construction work units** per frame after the first
  `scene.draw()` (`2·vertices + 4·triangles` with `edges: 'auto'`, or
  `vertices + 2·triangles` with `edges: 'none'`). Exceeding it throws an error
  naming `scene.stageMesh()`, which spreads feature-edge and chunk construction
  across frames in bounded slices (at most one slice per presented frame).
  For backward compatibility, existing Core 1.0 cartridges without `"compute"`
  or packaged binary data keep the original **1,000 triangles between draws**
  rule, replenished on each `scene.draw()`.
- ≤ **64 lights declared** in a rig, of which ≤ **8 shade any one frame**
  (§Lighting, the per-frame light policy)

Exceeding any budget throws at creation time with the budget named in the
message.

**The triangle and mesh caps count what is LIVE.** `scene.free` returns a
resource's triangles and its slot (§Resource lifecycle), so a cartridge that
evicts as it streams may create without limit over a session — it may just not
hold more than the caps at once.

**Derived, never measured — this is normative.** The budget is a constant, not
a reading of device free memory. A cap that varied with the phone would make a
cartridge load on one device and throw on another, and would leave the
reference rasterizer unable to arbitrate anything. Every implementation
computes these from the same constants and reaches the same numbers.
`scene.stats().memory` reports measured resident, staged, and scratch bytes
against `limitBytes` alongside an explicit note that worker JS heap and WebGL
driver internal allocations cannot be measured from JavaScript.

**Resident is not visible.** 393,216 is what the scene may *hold*; the console
is engineered to *draw* **40,000 triangles at up to 8 lights at 60 fps** on
A15/A16-class hardware (`batterySaver`'s 30 fps doubles that). Culling and LOD
decide which is which. Authoring tools should advise against the visible
number, and `glyph budget` does.

**Never hardcode a cap.** `scene.limits()` returns all of them (§Diagnostics);
they are derived quantities and derived quantities move.

## Spatial queries **[ADDED in DevKit 2.14.0]**

The engine already holds the world and (since the chunked culling work) a
spatial index over it. Asking it is both faster than and safer than the
alternative a cartridge has today, which is to re-import the geometry into
cartridge JS and keep a second copy of the renderer's rules in agreement with
the first by hand.

```js
const hit = scene.raycast(ox, oy, oz, dx, dy, dz, maxDistance, options);
const y   = scene.heightAt(x, z, options);
const can = scene.lineOfSight(ax, ay, az, bx, by, bz, options);
const near = scene.overlap(x, y, z, radius, options);
```

- **`raycast`** — `(dx,dy,dz)` need not be normalized (zero-length throws);
  `maxDistance` is optional (`null`/omitted = unbounded) and must be > 0.
  Returns `null`, or the **nearest** hit as
  `{ t, x, y, z, node, face, nx, ny, nz }`: `t` is the distance along the
  *normalized* direction, `node` the node handle, `face` the triangle index in
  that node's resource, and `(nx,ny,nz)` the world-space unit normal **flipped
  toward the incoming ray** (mirroring the renderer's camera-facing normal
  rule). Faces are double-sided, so a ray hits them from either side.
- **`heightAt`** — the ground height at world `(x, z)`: a downward ray against
  **terrain** resources only, started above every terrain in the scene. `null`
  when that column has no terrain over it. Defined as a ray rather than a
  heightfield lookup so it stays correct for a terrain node that has been
  moved, scaled or turned — and so one algorithm serves all four queries
  instead of a second sampler to keep in agreement with the first.
- **`lineOfSight`** — `true` when no live geometry lies strictly between the
  two points. Coincident points see each other.
- **`overlap`** — the handles of live nodes whose world bounding **sphere**
  meets the given sphere, ascending. A broad phase, deliberately: it answers
  "who is near" in one cheap call, and `raycast` answers precisely.
- **`options`** is `{ ignore: [handles] }` on every one of them — usually the
  asker's own node. An unknown option key throws.

One more query lives beside these but reads the *camera* rather than the world:
**`scene.project(x, y, z)`** maps a world point to a screen cell for HUD
markers and off-screen arrows. It is specified in `hud-format-v1.md`
(§scene.project), because its result contract — never null, clamped `x`/`y`,
an `edge` side for off-screen points, advisory `angle` — is shaped entirely by
what a HUD needs from it.

Normative details, so ports agree:

- Triangle intersection is **Möller–Trumbore**, double-sided, with the operand
  order given by the reference implementation.
- Queries answer against **live** nodes whether or not they are `visible`:
  visibility is a rendering word, and a game that hides a thing it still
  collides with is normal. `scene.remove` takes a node out of the query world;
  `ignore` is the per-call escape hatch.
- Queries answer against **level 0** of a LOD chain, always — never the level
  that happens to be drawing.
- Billboards are not hit-testable in v1 (they are screen-space art).
- Visit order is fixed so ties are: nodes ascending by **handle slot** (ties on
  `(slot, generation)`; §Resource lifecycle), chunks ascending by id, faces
  ascending by index, and an equal `t` goes to the first visited — the same
  "first writer wins" rule the depth test uses. Slot rather than encoded handle
  is deliberate: it keeps the order a pure function of the current world after
  a slot has been recycled.

## Diagnostics **[ADDED in DevKit 2.14.0]**

```js
const limits = scene.limits();   // the engine's caps — never hardcode one
const stats  = scene.stats();    // what the LAST scene.draw() actually did
```

`limits()` returns `{ triangles, nodes, meshes, frameCreationTriangles,
declaredLights, activeLights, targetVisibleTriangles, memoryBudget }` (§Budgets).

`stats()` returns a frozen report:

```js
{
  frame,                                        // draws since load
  resets,                                       // scene.reset() calls since load
  nodes:     { live, drawn, culled },
  chunks:    { total, drawn, culled },
  triangles: { resident, submitted, culled },
  cells:     { writes },                        // depth-test wins — overdraw
  lights:    { declared, active, unreachable, dropped },
  lod:       { levels: [count per level], impostors },
  budget:    { triangles, nodes, meshes, sinceDraw },
}
```

`triangles.submitted` counts triangles **drawn**, so it exceeds `resident`
whenever several nodes instance one mesh — which is the number you want, since
that is what the frame actually cost. `culled` counts the same way.
`cells.writes` counts depth-test wins, so `writes / covered cells` is the
overdraw.

Everything but `frame` describes the last draw alone. Nothing here is
time-derived — no milliseconds, no rolling averages — so a headless run can
assert on it and two consoles drawing the same frame report the same numbers.
This is what makes the engine's own decisions (which chunks it skipped, which
level it drew, which lights it dropped) legible from the cartridge and from
`glyph run`, which carries the reading in `--json` as `sceneStats` and exposes
it to `--assert` as `draw.<path>`:

```
glyph run --frames 400 --assert 'draw.triangles.submitted < 40000'
```

## Reserved, not implemented **[OPEN]**

Syntax reserved so v2 can add them without breaking v1 cartridges;
calling them in v1 throws "not implemented":

- `scene.draw(x, y, w, h)` — viewport-rect variant
- `scene.create()` / multiple scene objects
- `scene.pointLight(...)` — reserved for a future **dynamic** point light with
  a per-frame-mutable handle; point lights themselves ship now, declared
  statically through `scene.lighting({ lights: [{ type: 'point', ... }] })`.

## Conformance

Golden scenes live in `conformance/` (setup JS + expected 72×24 grids). The
lighting extension adds four: `point-light` (falloff + per-face point
direction), `multi-light` (mixed-rig luminance accumulation), `exposure`
(the global multiplier), and `in-hue-cube` (32-color in-hue shading; the scene
declares `// @paletteSize 32`, which the harness honors). The sky extension
adds three more: `sky-night` (stars + moon + geometry overdraw), `sky-day`
(gradient, clouds, sun disc riding the rig's directional light) and
`sky-overcast` (classic-16 palette fallbacks). Every renderer must
pass:

- **Exact-match core:** covered-cell set (which cells the 3D pass writes)
  and per-cell **fg palette index** must match the fixtures exactly.
- **Exact-match palette table (R2):** the 128 generated entries of §Rendered
  palette must match, byte per channel, for the console's default anchors.
  It belongs in the
  exact-match tier for the same reason fg does: in rendered-palette mode a
  cell's fg *is* an index into this table, so two ports that disagree about
  the table disagree about the picture even when every index matches.
- **Documented tolerance:** the **glyph** in a covered cell may differ
  only if the implementation documents a permitted refinement (half-block
  or glyph-matching). The **bg** channel may then be used, but only with
  palette colors, and only in covered cells. An implementation that takes
  §Glyph selection as written should nevertheless match the `chars` grids
  exactly — `--strict-chars` is how the reference and the console prove they
  still agree, and drift under it is a defect to diagnose, not taste.

See the root README for the fixture format.

## Version compatibility

The rules above are stated in the present tense and are what every current
implementation does. This appendix records what changed, for anyone reading an
older cartridge or an older console. **A cartridge written to any earlier
revision still loads and still renders correctly.**

| revision | change |
|---|---|
| v1.1 | **Node `recolor` added** (§Node semantics). Before it, the way to author ranks/variants/liveries was to build a second mesh with remapped `faceColors` — which charged a full geometry copy against the scene's triangle budget. One shipped cartridge spent 49% of its budget on those copies. `GK3` still falls back to that path when it detects a console predating the revision, so old consoles render the right colors; they just keep paying for them. |
| DevKit 2.11.0 | **Streaming contract** (§Resources). v1.0's hard rule — "creating any resource after the first `scene.draw()` throws" — is retired. It made streaming and procedural worlds *inexpressible*, not merely expensive. The 1,000-triangles-between-draws meter replaces it. A cartridge written to the v1.0 lock is unaffected, because it never creates late. |
| R2 | **Rendered palette, emissive faces, sky-tinted ambient** (§Rendered palette, §Emissive faces, §Sky-tinted ambient), alongside §Fog. The 32 authored anchors are unchanged and no authoring surface grew, so a cartridge written before R2 loads and renders identically — with one intended exception: a 32-color cartridge that had already opted into `shadeInHue` now shades along **twelve** generated steps per hue instead of three, and its sky and fog draw from the generated atmosphere block. That is the defect R2 exists to fix (three steps per hue against eight for gray read as banding on anything saturated), so it is a change such a cartridge wants; nothing about how it is authored moved. Everything not in rendered-palette mode is byte-for-byte unaffected. |
| DevKit 2.14.0 | **Budgets derived** (§Budgets). v1.0's caps were three round numbers that measured nothing (5,000 triangles / 128 nodes / 64 meshes), and they were the reason a world could not be large. They are now computed from a declared scene-memory budget, which raised every one of them. Nothing that fit before stops fitting. |
| DevKit 2.14.0 | **LOD chains + impostors** (§LOD), **spatial queries** (§Spatial queries), **batched transforms** `placeAll`/`visibleAll` (§Per-frame mutations), and **diagnostics** `limits()`/`stats()` (§Diagnostics) added. All additive; guard with `GK3.query.available` if you must run on a console predating them. |
| DevKit 2.16.0 | **`scene.project()`** (§Spatial queries) added for the declarative HUD format (`hud-format-v1.md`), alongside glyph-ramp selection (§Ramp selection). Additive. |
| DevKit 2.17.0 | **`scene.free()` + generational handles** (§Resource lifecycle) added. A handle from before the revision is a generation-0 handle and still resolves to the same slot; a cartridge that never frees never notices. Display classes (`manifest-v1.md` `display`) landed in the same mint — a scene3d cartridge now renders on a scaled grid unless it declares `"display": "fixed"`; `screen.*` reports the effective grid, so a cartridge that reads it (as the spec has always required) lays out correctly at every scale. |
| DevKit 2.18.0 | **`scene.updateTerrain()`** (§Editing a terrain in place) added — purely additive; the result is defined as the resource `scene.terrain` would have baked from the updated grid. The default glyph ramp changed from `classic` to `deep`, and the choice moved from the cartridge trial surface to a console-wide setting (§Ramp selection): every scene draws with denser darks unless the player chooses otherwise. `scene.ramp(null)` now restores the console's selection rather than a shipped constant. |
| DevKit 2.21.0 | **Authored LOD chains** (`asset-formats-v1.md` §Mesh LOD chains). Nothing in *this* spec moved — `scene.lod` is unchanged, and so is selection. What changed is who calls it: a `.mesh.json` may now carry an `lod` block, `GK3.mesh(name)` returns a chain instead of a bare mesh handle when it finds one, and `GKLevel.load(name)` therefore plants chained nodes. A cartridge packed before the mint has no `lod` blocks and is byte-for-byte unaffected; one packed after draws the levels its assets authored. `GK3.geometry(name)` is the door to the raw level-0 handle, for a cartridge assembling a chain by hand. |
| DevKit 2.39.0 | **`scene.reset()`** (§Resetting the scene) and `scene.stats().resets` added. Empties all nodes and resources across CPU and GPU renderers, returns lighting, fog, sky and camera to starting defaults, advances released slot generations, and re-opens unmetered bulk creation until the next `scene.draw()`. Purely additive: cartridges that never call `scene.reset()` are unaffected frame for frame; feature-detect `typeof scene.reset === 'function'` on consoles predating this mint. |

**Never hardcode a cap.** `scene.limits()` is the reason this table has not
broken a cartridge: derived quantities move, and a cartridge that reads them
moves with them.

Level assets and their whole environment are specified in `asset-formats-v1.md` §Level. `GKLevel.look` submits lighting, sky and fog using these primitives; its day tracks are game-owned and introduce no host clock.
