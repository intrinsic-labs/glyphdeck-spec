// Golden scene: a heightfield hill with three altitude bands
// (green slopes, dimGray rock, white cap). Exercises: terrain baking,
// band selection by average face altitude, many small triangles.

const heights = [];
for (let r = 0; r < 9; r++) {
  for (let c = 0; c < 9; c++) {
    heights.push(Math.max(0, 4 - Math.hypot(c - 4, r - 4)) * 1.2);
  }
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
scene.draw();
