// Golden scene: resource reclamation (spec §Resource lifecycle, `scene.free`).
//
// Two claims are pinned here, and the fixture fails loudly if either breaks.
//
// 1. **The mesh cap counts LIVE resources.** The scene first fills the resource
//    table to the 512-mesh wall, then frees every one of them. If `free` did
//    not return the slots, the cubes below would throw at creation and the
//    fixture would produce no grid at all.
// 2. **A freed slot is reused without reordering the world.** The left cube's
//    node and mesh are both evicted after the first draw and rebuilt; the
//    rebuilt pair takes the lowest free slots, so it draws in the same position
//    in the visit order the original did. The final grid is exactly the grid a
//    scene that never freed anything would produce — which is the point.
//
// Streaming applies as usual: the rebuild costs 12 triangles, under the
// 1,000-triangle per-frame creation budget.
//
// The expected grids are byte-identical to `streamed-mesh`'s, and that is the
// assertion: the same two cubes, one of them built twice out of recycled slots
// after 512 resources came and went, must land on exactly the same cells.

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

// --- claim 1: fill the mesh table to the wall, then give it all back ---------
const scratch = [];
for (let i = 0; i < scene.limits().meshes; i++) {
  scratch.push(scene.mesh({
    vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0],
    indices: [0, 1, 2],
    faceColors: [1],
  }));
}
for (const handle of scratch) scene.free(handle);

// --- the world ---------------------------------------------------------------
const left = cube(4);
const right = cube(9);
const a = scene.node(left);
const b = scene.node(right);
scene.place(a, -2.4, 0, 0, 0.35, 0, 0, 1);
scene.place(b, 2.4, 0, 0, -0.35, 0, 0, 1);
scene.camera(0, 3, 9, 0, 0, 0, Math.PI / 3);
scene.light(-0.8, -1.2, -0.3, 0.15);
scene.draw();

// --- claim 2: evict the left cube entirely, then rebuild it in place ---------
scene.remove(a);      // the node slot comes back
scene.free(left);     // …and only then may the mesh be freed
const rebuilt = cube(4);
const c = scene.node(rebuilt);
scene.place(c, -2.4, 0, 0, 0.35, 0, 0, 1);
scene.draw();
