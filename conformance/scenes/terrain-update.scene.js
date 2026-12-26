// Golden scene: editing a terrain's heights in place (spec §Editing a terrain
// in place, `scene.updateTerrain`).
//
// The claim this pins is equivalence, and it is pinned the way `free-reclaim`
// pins slot reuse: **the expected grids are `terrain-bands`' grids, byte for
// byte.** The same hill is reached by a different route — baked with its
// middle 5×5 flattened, drawn, then sculpted back with one region update —
// and if the update is not exactly the bake `scene.terrain` would have
// produced, this fixture and `terrain-bands` stop agreeing.
//
// That covers every derived index at once, because each of them reaches the
// grid by a different door: the vertices and band colors decide coverage and
// fg, the feature-edge masks decide the oriented glyphs along the cap and the
// canyon lip (`--strict-chars` is what makes those exact), and the chunk index
// decides what culling admits. A partial update that refreshed only the cells
// it was handed — and not the ring around them, whose masks read a neighbour's
// normal — would show up here as glyph drift along the region's seam.
//
// The first draw is the pre-edit state: a hill with a flat plateau punched
// through its middle. It is deliberately not the pinned frame — the harness
// keeps the last one — but it is what makes the second draw an *edit* rather
// than a first bake, which is the whole thing under test.

const hill = (c, r) => Math.max(0, 4 - Math.hypot(c - 4, r - 4)) * 1.2;

// The region the stroke will sculpt: the summit, flattened to start with.
const region = { col: 2, row: 2, cols: 5, rows: 5 };
const inRegion = (c, r) =>
  c >= region.col && c < region.col + region.cols &&
  r >= region.row && r < region.row + region.rows;

const heights = [];
for (let r = 0; r < 9; r++) {
  for (let c = 0; c < 9; c++) heights.push(inRegion(c, r) ? 0 : hill(c, r));
}

const t = scene.terrain({
  cols: 9,
  rows: 9,
  cellSize: 1,
  heights,
  bands: [
    { upTo: 1.5, color: 7 },   // green
    { upTo: 3.2, color: 3 },   // dimGray
    { upTo: 1e9, color: 1 },   // white cap
  ],
});

const n = scene.node(t);
scene.place(n, -4, 0, -4);     // center the field on the origin
scene.camera(0, 7, 9, 0, 1, 0, Math.PI / 3);
scene.light(0, -1, -0.5, 0.3);
scene.draw();                  // the flattened summit

// --- the edit ----------------------------------------------------------------
// Row-major within the region, which is what `heights` means when `region` is
// given. No handle is minted and no triangle is created: the node placed above
// keeps drawing the same resource, now shaped differently.
const patch = [];
for (let r = 0; r < region.rows; r++) {
  for (let c = 0; c < region.cols; c++) patch.push(hill(region.col + c, region.row + r));
}
scene.updateTerrain(t, { heights: patch, region });
scene.draw();                  // …and this must be `terrain-bands`, exactly
