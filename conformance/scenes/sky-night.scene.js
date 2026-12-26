// @paletteSize 32
// Golden scene: the night sky with stars and the moon, behind a dark cube.
// Exercises scene.sky({ mode: 'night', stars, moon }) — the full-grid sky
// pass (every cell covered), the deterministic star lattice, the moon disc
// at the fixed world direction, and geometry overdrawing the sky. The camera
// looks straight down the moon direction so the disc sits dead center.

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
  faceColors: [17, 17, 16, 16, 18, 18, 17, 17, 16, 16, 18, 18],
});

const n = scene.node(m);
scene.place(n, 3.6, 3.2, -5.8, 0.4, 0, 0, 1);
// Forward is exactly the moon direction (0.45, 0.6, -0.66 before normalize).
scene.camera(0, 0, 0, 4.5, 6, -6.6, Math.PI / 3);
scene.lighting({ ambient: 0.2, exposure: 1, lights: [] });
// Non-default sizes pin the size math: the coarser star lattice (26/size),
// the density modulus (round(19/density)), and the moon disc's 1−cosθ
// threshold scaling.
scene.sky({
  mode: 'night', stars: true, moon: true,
  starSize: 1.6, starDensity: 1.5, moonSize: 1.3,
});
scene.draw();
