// Golden scene: two parallel quads facing the camera; the near green quad
// must hide the center of the far red quad. Exercises: the per-cell depth
// buffer across separate nodes.

const far = scene.mesh({
  vertices: [-3, -2, 0, 3, -2, 0, 3, 2, 0, -3, 2, 0],
  indices: [0, 1, 2, 0, 2, 3],
  faceColors: [4, 4], // red
});
const near = scene.mesh({
  vertices: [-1.2, -0.8, 0, 1.2, -0.8, 0, 1.2, 0.8, 0, -1.2, 0.8, 0],
  indices: [0, 1, 2, 0, 2, 3],
  faceColors: [7, 7], // green
});

const f = scene.node(far);
scene.place(f, 0, 0, -2);
const n = scene.node(near);
scene.place(n, 0, 0, 2);

scene.camera(0, 0, 8, 0, 0, 0, Math.PI / 3);
scene.light(0, 0, -1, 0.3);
scene.draw();
