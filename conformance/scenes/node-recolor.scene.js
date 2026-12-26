// @paletteSize 32
// Golden scene: node-level recolor (spec §Node semantics). ONE cube resource
// and ONE billboard resource are each instanced twice — once wearing their
// authored colors, once through a per-node palette remap. Nothing here costs a
// second geometry copy, which is the whole point of the feature.
//
// It also pins the normative order of operations: shadeInHue is on, so the
// right-hand cube must ramp within the REMAPPED hue (a face authored green and
// remapped to red shades maroon→red→brightRed), not within green. A fixture
// that only checked "the color changed" would pass either order; this one
// can't.

const cube = scene.mesh({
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
  // green, teal, red, orange, blue, yellow — one hue per face pair.
  faceColors: [7, 7, 8, 8, 4, 4, 5, 5, 9, 9, 6, 6],
});

const flag = scene.billboard({
  art: ['|##|', '|##|'],
  colors: ['gggg', 'tttt'],
});

// Authored livery, left.
const plain = scene.node(cube);
scene.place(plain, -2.6, 0, 0, 0.6, 0, 0, 1);

// Same geometry, remapped livery, right. Green→red and teal→purple both move
// hue families; blue→blue is an identity entry (legal, and must be a no-op).
const recolored = scene.node(cube, { recolor: { 7: 4, 8: 10, 9: 9 } });
scene.place(recolored, 2.6, 0, 0, 0.6, 0, 0, 1);

// Billboards take the same table — a node property, not a geometry one.
const flagPlain = scene.node(flag);
scene.place(flagPlain, -2.6, 2.2, 0, 0, 0, 0, 1);

const flagRecolored = scene.node(flag, { recolor: { 7: 4, 8: 10 } });
scene.place(flagRecolored, 2.6, 2.2, 0, 0, 0, 0, 1);

scene.camera(0, 2.2, 8.5, 0, 0.4, 0, Math.PI / 3);
scene.lighting({
  ambient: 0.2,
  exposure: 1,
  shadeInHue: true,
  lights: [{ type: 'dir', dx: -0.8, dy: -1.0, dz: -0.35, intensity: 0.9 }],
});
scene.draw();
