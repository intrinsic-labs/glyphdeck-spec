// Golden scene: the lit cube, but with the whole scene pulled down by a global
// exposure of 0.5. Exercises the exposure multiplier applied to the summed
// luminance before the ramp — the same geometry/light as lit-cube, darker.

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
scene.place(n, 0, 0, 0, 0.35, 0, 0, 1);
scene.camera(4, 3, 6, 0, 0, 0, Math.PI / 3);
scene.lighting({
  ambient: 0.15,
  exposure: 0.5,
  lights: [{ type: 'dir', dx: -0.8, dy: -1.2, dz: -0.3, intensity: 0.85 }],
});
scene.draw();
