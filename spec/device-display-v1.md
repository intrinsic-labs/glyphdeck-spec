# Device display — Core 1.1 (normative)

Core 1.1 includes this document and `droid-api-v2.md` in addition to Core 1.0.
Device display is opt-in through `display: "device"`, never a profile. Clients
claiming only 1.0 MUST refuse a 1.1 cartridge before evaluating scripts. Fixed
cartridges retain their 1.0 dimensions, HUD and lifecycle. A scalable cartridge
keeps its own cell size and grows to the glass's shape by the rule in
[Display class](manifest-v1.md#display-class-display), with this document's live
getters, resize lifecycle and retained scene, and zero safe insets.

## Manifest and bounds

```json
{
  "format": 1, "spec": "1.1", "display": "device", "eachFrame": "clear",
  "screen": { "width": 72, "height": 24, "cellWidth": 8,
    "minWidth": 48, "minHeight": 16,
    "maxWidth": 640, "maxHeight": 216, "maxCells": 138240 },
  "hud": { "cellWidth": 10 }
}
```

`device` requires spec 1.1 or a later supported 1.x minor. Manifest format
remains 1. `screen.cellWidth` is the game's target CSS cell width, a design
decision of the cartridge. It defaults to 8 and MUST be a finite number in
[6,12], including fractional values. Cells are twice as tall as they are wide.
`hud.cellWidth` defaults to the platform-readable target 10; an override MUST
be finite and in [9,12]. Invalid declarations MUST refuse the manifest before
script evaluation. A host MUST NOT offer a player density or text-size setting
for device cartridges.

Optional screen bounds default to the example above. Every bound MUST be a
positive integer. Minima MUST be at least 48×16; maxima MUST be at most 640×216
and 138240 cells. Minima MUST NOT exceed maxima or their cell budget. A
cartridge MAY narrow any bound. Reference width and height (default 72×24)
MUST be integers within these bounds and budget. They describe the default
headless game grid when no glass input is supplied, without constraining
a device-resolved aspect. Reference glass is width·cellWidth by
height·2·cellWidth, at DPR 3; the HUD resolves against that same glass. Without an explicit glass
input the game uses the declared integer reference grid exactly, bypassing glass
flooring (including binary64 roundoff for fractional targets).

The HUD has independent platform bounds: minimum **24×8**, maximum **640×216**,
maximum **138240 cells**. HUD bounds cannot be overridden by a cartridge.

## Resolver

The host lays out case, controls and companion first. The remaining rectangle
is the **glass**. Inputs are glass CSS width W and height H, DPR, the cartridge's
cell widths, platform and cartridge bounds, and safe insets in glass CSS px.
No ambient window state or performance timing enters resolution. Dimensions
and insets MUST be finite and nonnegative; DPR MUST be finite and positive.
Invalid inputs MUST be rejected, rather than treated as unavailable.

Resolve each grid independently. Try its declared target first. If below a
minimum, the reference host tries each strictly smaller whole CSS pixel target
in descending order, stopping at 6 for the game and **9 for the HUD**. For
example, game target 8.5 tries 8.5, 8, 7, 6; HUD target 10 tries 10, 9. Hosts MAY
use this fallback; conforming replay hosts MUST use it. No target may be
increased or changed for player preference. For each candidate:

1. Set d = max(candidate, 9/DPR). Cells MUST remain 2:1 tall and at least
   9×18 displayed device pixels. DPR changes resolution only when this floor binds.
2. Set C = floor(W/d), R = floor(H/(2d)). Skip a zero axis.
3. Intersect cartridge and platform bounds (larger minima, smaller maxima).
   Cap each axis exactly. Only if C·R > maxCells apply
   s = sqrt(maxCells/(C·R)), columns = floor(C·s), rows = floor(R·s).
   Otherwise columns = C, rows = R. Use binary64 arithmetic, with no epsilon
   correction or growth after truncation. Skip candidates below a minimum.
4. Choose the first remaining candidate. Report it as **cellWidth**, even if
   the DPR floor makes several candidates produce the same grid. The displayed
   CSS cell width is a = min(W/columns,H/(2·rows)), height 2a. Center the grid:
   x=(W-columns·a)/2, y=(H-rows·2a)/2. Set x exactly zero when
   W/columns <= H/(2·rows), otherwise set y exactly zero.

If either grid cannot fit, return **needs-more-room**. A cap deliberately
letterboxes; it never stretches cells or violates the raster floor. Each grid
has its own cell size and letterboxes on the same glass. The values `renderCellWidth` and `cellHeight`
are host layout measurements, distinct from the effective target `cellWidth`.

## Safe area

Insets describe cutouts, rounded corners or console-owned overlays. Controls
normally reduce glass instead. Convert independently for each grid: subtract
that side's letterbox, divide by that grid's displayed cell width or height,
subtract the tolerance 1e-9 cells, ceil and clamp to [0,axis length]. The tolerance
handles roundoff at integer boundaries only, never resolution. Clamp right
additionally to columns-left, then bottom to rows-top. Empty safe rectangles
are legal. Safe insets MUST NOT change either grid.

## Live API

For device cartridges, `screen.width`/`height` and `hud.width`/`height` MUST
be live integer getters on frozen objects. Layer 0 is the game's grid. Layer 1
is an independently resolved transparent HUD overlay on the same glass.
Drawing and clipping use the selected layer's cells; raw HUD drawing clips to
the full HUD grid. Both buffers MUST be composited in the same frame, HUD on top.
The canvas MUST cover full glass, including either layer's letterboxes.

`screen.viewport()` returns a cached frozen snapshot; both safe areas and the
nested HUD object are frozen. The same object is returned until publication:

```js
{ width, height, cellWidth, safeArea: { left, top, right, bottom },
  hud: { width, height, cellWidth, safeArea: { left, top, right, bottom } },
  revision }
```

Insets are in their respective grid's cells. Snapshots remain unchanged after
later resizes. Revision starts at 0. `screen.viewport()` is installed only for
device cartridges. Reference runs use declared cell widths and zero safe insets.

`hud.fromScreen(x,y)` converts a screen cell's center to a HUD cell, without
clamping. If game layout is (xg,yg,ag) and HUD layout is (xh,yh,ah), the result is
`{ x: floor((xg+(x+0.5)*ag-xh)/ah),
y: floor((yg+(y+0.5)*2*ag-yh)/(2*ah)) }`.
Inputs MUST be finite numbers in screen cells; output uses HUD cells. CSS-only layout changes update
this mapping immediately at the next frame boundary, without a revision.

`hud.flash(color, thickness=0)` paints a full-glass damage effect behind HUD
content for the current HUD frame: zero thickness fills the glass; positive
integer thickness draws a border that many HUD cells wide and tall. `hud.clear()`
clears it. This effect includes letterboxes and ignores safe insets.

## Resize lifecycle

The optional cartridge method is `onViewportChanged(viewport)`. At the next
frame boundary, before music-loop callbacks, simulation, droid decisions or
render, coalesce queued glass inputs to the latest and resolve both grids.
A change to **either** grid's dimensions, effective target or safe area is one
publication: allocate cleared screen and HUD buffers, resize the game rasterizer,
publish both grids and snapshot, increment revision once, and invoke the callback
once before update. CSS-only cell-size/letterbox changes do not notify. Scene
resources, handles, nodes, camera, lens, lights and cartridge state survive.
Old buffer contents do not. Callback exceptions fault normally and prevent
update/render that frame.

No callback precedes `reset()`. Queued valid inputs before the first reset are
installed at revision 0. Explicit reset consumes a pending valid input without
a callback and preserves revision; reset itself does not reallocate buffers.

If initial glass cannot fit, no scripts or lifecycle methods run until it can.
If running glass becomes unavailable, suspend simulation, render, droid clocks
and new assistance, preserve state and show host-owned NEEDS MORE ROOM UI.
This is neither a fault nor spec refusal. Host UI MAY offer rotation, fullscreen
or control layout only. Suspended time does not accumulate catch-up dt. On a
valid return, reallocate and send exactly one event before update, even at the
last valid dimensions. Revision advances once; intermediate unavailable sizes
do not advance it. Reset requested while suspended waits for valid glass and
runs without a resize callback.

## World, lens and HUD anchors

2D uses cells as world units: more cells reveal more world without scaling
actors. Visibility MAY cull drawing only. Simulation, spawns, activation,
collision and gameplay randomness MUST NOT depend on visibility. Scene3D
retains vertical FOV from the last `scene.camera` call. Physical aspect is
columns/(2·rows); horizontal FOV is 2·atan(tan(fovY/2)·aspect). Same-aspect
changes in sample count preserve the lens.

GKHud's HUD layer anchors resolve against the HUD grid and its safe area.
`safeArea: "device"` defaults to the selected layer's safe rectangle;
`"screen"` opts out of safe clipping, retaining the selected layer's full grid.
An element can override the overlay. For element size w×h in a rectangle,
left/top add inward offsets, right/bottom subtract size and inward offsets,
and center adds floor((rectangleSize-elementSize)/2) plus signed offset.
Margins add to offsets. Sizes, padding, plates and scale remain in selected
layer cells. Clip to that rectangle; do not shrink content to fit. Damage flash
always covers full glass. World markers use `hud.fromScreen` when targeting
HUD, then test visibility against the chosen HUD rectangle. Points inside an
inset show safe-edge arrows; offscreen points clamp to that rectangle's edge.

## Conformance and replay

`conformance/viewport/` owns glass/DPR/cellWidth tables, lifecycle traces,
HUD anchor frames and fixed-vertical-FOV frames. Golden names include each
resolved grid and safe insets. Core 1.0 and its legacy fixtures remain unchanged.
`glyph run --viewport WxH` supplies CSS glass at DPR 1; the cartridge sets
cell widths. Input steps may record a viewport string or
`{width,height,dpr,safeInsets}` at one `at` frame. Same-frame steps apply in
document order and coalesce. A suspended frame index is a host tick with no
game dt. Reports retain both grids, effective cell widths and revision per
captured frame. Reels require one grid and cannot record resize sequences.
