// Golden scene: a cube under two directional lights of unequal intensity plus
// a point light. Exercises luminance ACCUMULATION across a mixed rig — the
// per-face diffuse terms sum before the ramp lookup — and a non-default
// ambient, all through scene.lighting(...).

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
scene.place(n, 0, 0, 0, 0.6, 0, 0, 1);
scene.camera(5, 3, 5, 0, 0, 0, Math.PI / 3);
scene.lighting({
  ambient: 0.08,
  exposure: 1,
  lights: [
    { type: 'dir', dx: -0.8, dy: -1.0, dz: -0.3, intensity: 0.55 },
    { type: 'dir', dx: 0.9, dy: -0.2, dz: 0.5, intensity: 0.3 },
    { type: 'point', x: -2.5, y: 1.5, z: 2, intensity: 1.6, range: 6 },
  ],
});
scene.draw();
