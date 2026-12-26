// @paletteSize 32
// Golden scene: a cube shaded IN-HUE under the 32-color palette. Each face
// keeps its hue; lighting picks the dark/base/bright variant (green faces ramp
// forest→green→brightGreen, etc.) instead of only the glyph. Exercises
// scene.lighting({ shadeInHue: true }) gated to paletteSize 32 — the fg channel
// must reflect the hue variant, not the authored base index.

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
  // Base hues: green, teal, red, orange, blue, yellow — one per face pair.
  faceColors: [7, 7, 8, 8, 4, 4, 5, 5, 9, 9, 6, 6],
});

const n = scene.node(m);
scene.place(n, 0, 0, 0, 0.6, 0, 0, 1);
scene.camera(5, 3.5, 5, 0, 0, 0, Math.PI / 3);
scene.lighting({
  ambient: 0.2,
  exposure: 1,
  shadeInHue: true,
  lights: [{ type: 'dir', dx: -0.8, dy: -1.0, dz: -0.35, intensity: 0.9 }],
});
scene.draw();
