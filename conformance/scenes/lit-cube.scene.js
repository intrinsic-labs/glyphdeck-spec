// Golden scene: a single lit cube, slightly yawed, one directional light.
// Exercises: mesh creation, place with rotation, flat Lambert shading,
// the luminance ramp, depth within one convex object.

const m = scene.mesh({
  vertices: [
    -1, -1, -1,   1, -1, -1,   1, 1, -1,   -1, 1, -1,
    -1, -1,  1,   1, -1,  1,   1, 1,  1,   -1, 1,  1,
  ],
  indices: [
    0, 2, 1,  0, 3, 2,   // back  (z = -1)
    4, 5, 6,  4, 6, 7,   // front (z = +1)
    0, 4, 7,  0, 7, 3,   // left
    1, 2, 6,  1, 6, 5,   // right
    0, 1, 5,  0, 5, 4,   // bottom
    3, 7, 6,  3, 6, 2,   // top
  ],
  faceColors: [4, 4, 5, 5, 6, 6, 7, 7, 9, 9, 8, 8],
});

const n = scene.node(m);
scene.place(n, 0, 0, 0, 0.35, 0, 0, 1);
scene.camera(4, 3, 6, 0, 0, 0, Math.PI / 3);
scene.light(-0.8, -1.2, -0.3, 0.15);
scene.draw();
