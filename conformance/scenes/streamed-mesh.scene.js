// Golden scene: a world that arrives in two chunks — half before the first
// draw, half after it. Exercises the streaming contract (spec §Resources,
// DevKit 2.11.0): mesh + node creation AFTER a scene.draw(), which v1.0
// rejected outright, plus a second draw compositing both chunks.
//
// The two cubes are placed apart so the final grid proves the streamed one
// actually rendered — a regression to the old lock throws here instead.

function cube(color) {
  return scene.mesh({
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
    faceColors: [color, color, color, color, color, color, color, color, color, color, color, color],
  });
}

const loaded = cube(4);
const a = scene.node(loaded);
scene.place(a, -2.4, 0, 0, 0.35, 0, 0, 1);
scene.camera(0, 3, 9, 0, 0, 0, Math.PI / 3);
scene.light(-0.8, -1.2, -0.3, 0.15);
scene.draw();

// The streamed chunk: created after the first draw, within the 1,000-triangle
// per-frame creation budget (12 triangles).
const streamed = cube(9);
const b = scene.node(streamed);
scene.place(b, 2.4, 0, 0, -0.35, 0, 0, 1);
scene.draw();
