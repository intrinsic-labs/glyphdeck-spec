// Golden scene: one LOD chain, four nodes, four different answers.
//
// Exercises §LOD (DevKit 2.14.0): selection by projected cell error, plus the
// billboard impostor at the far end. The levels are deliberately the SAME
// geometry in DIFFERENT colors — this fixture pins *which level was selected*,
// not what a decimator produces, and the fg channel is exact-match, so a port
// that picks a different level fails on color rather than on a glyph.
//
// The four nodes sit at increasing view depth and each one is the first depth
// at which the next level becomes admissible:
//
//   near  (depth ~3)    level 0 — green   the 0.1 error still exceeds a cell
//   mid   (depth ~6)     level 1 — blue    0.1 fits in a cell, 0.25 does not
//   far   (depth ~20)    level 2 — red     0.25 fits too
//   away  (depth ~100)   impostor — the node itself now fits in 2 cells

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

const fine = cube(7);    // green
const mid = cube(9);     // blue
const coarse = cube(4);  // red
const impostor = scene.billboard({ art: ['/\\', '\\/'], colors: ['yy', 'yy'] });

const chain = scene.lod({
  levels: [{ mesh: fine }, { mesh: mid, error: 0.1 }, { mesh: coarse, error: 0.25 }],
  impostor,
  impostorCells: 2,
});

const near = scene.node(chain);
const middle = scene.node(chain);
const far = scene.node(chain);
const away = scene.node(chain);
// The x offsets are chosen so the four nodes land side by side on the grid
// rather than in front of one another — at these depths the frustum is four
// times wider at the back than at the front, so equal spacing on screen means
// very unequal spacing in the world.
scene.place(near, -1.6, 0, 9.2);
scene.place(middle, -0.3, 0, 6.2);
scene.place(far, 6.7, 0, -7.8);
scene.place(away, 62.5, 0, -88);

scene.camera(0, 2, 12, 0, 0, -10, Math.PI / 3);
scene.light(-0.7, -1, -0.4, 0.2);
scene.draw();
