// Golden scene: camera orbit, fixed angle 0 of 3 (k·2π/3 around +Y at
// radius 6, height 3). Same cube as lit-cube; exercises view-matrix
// construction at off-axis angles.

const ANGLE = 0; // k = 0 of 3 (the others use k · 2π/3)

const m = scene.mesh({
  vertices: [
    -1, -1, -1,   1, -1, -1,   1, 1, -1,   -1, 1, -1,
    -1, -1,  1,   1, -1,  1,   1, 1,  1,   -1, 1,  1,
  ],
  indices: [
    0, 2, 1,  0, 3, 2,
    4, 5, 6,  4, 6, 7,
    0, 4, 7,  0, 7, 3,
    1, 2, 6,  1, 6, 5,
    0, 1, 5,  0, 5, 4,
    3, 7, 6,  3, 6, 2,
  ],
  faceColors: [4, 4, 5, 5, 6, 6, 7, 7, 9, 9, 8, 8],
});

const n = scene.node(m);
scene.place(n, 0, 0, 0);
scene.camera(6 * Math.sin(ANGLE), 3, 6 * Math.cos(ANGLE), 0, 0, 0, Math.PI / 3);
scene.light(-0.5, -1, -0.8, 0.2);
scene.draw();
