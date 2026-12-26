// Golden scene: one billboard over a ground quad. Exercises: 1:1 cell
// billboard placement (bottom-anchored, horizontally centered), space
// transparency, per-glyph colors, depth test against geometry.

const ground = scene.mesh({
  vertices: [-3, 0, -3, 3, 0, -3, 3, 0, 3, -3, 0, 3],
  indices: [0, 1, 2, 0, 2, 3],
  faceColors: [7, 7],
});

const flag = scene.billboard({
  art: [
    '/\\',
    '\\/',
  ],
  colors: [
    'rr',
    'rr',
  ],
});

const g = scene.node(ground);
scene.place(g, 0, -1, 0);

const b = scene.node(flag);
scene.place(b, 0, 0.5, 0);

scene.camera(0, 1.5, 6, 0, 0, 0, Math.PI / 3);
scene.light(0, -1, -1, 0.25);
scene.draw();
