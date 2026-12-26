// Golden scene: a cube lit by a single point light with distance falloff.
// Exercises scene.lighting({ lights: [{ type: 'point', ... }] }) — per-face
// light direction (light position − face centroid) and the windowed
// inverse-square attenuation that reaches zero at `range`.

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
  ambient: 0.1,
  exposure: 1,
  lights: [{ type: 'point', x: 2.2, y: 2.6, z: 2.2, intensity: 2.4, range: 7 }],
});
scene.draw();
