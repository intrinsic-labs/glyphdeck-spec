// Retained heightfield: a broad valley floor between broken ridges.
// All geometry is shared by instances; camera motion allocates no resources.
function valleyHeight(x, z) {
  const wall = Math.max(0, Math.abs(x) - 11);
  return wall * 0.32 * (1.2 + 0.45 * Math.sin(z * 0.11 + x * 0.08))
    + 0.18 * Math.sin(x * 0.8 + z * 0.3) + 0.12 * Math.cos(z * 0.7);
}
function valleyResources() {
  const heights = [];
  for (let z = 0; z < 41; z++) for (let x = 0; x < 33; x++) {
    heights.push(valleyHeight(x * 4 - 64, z * 4 - 140));
  }
  const ground = scene.terrain({ cols: 33, rows: 41, cellSize: 4, heights,
    bands: [{ upTo: 0.08, color: 23 }, { upTo: 0.5, color: 22 },
      { upTo: 3, color: 23 }, { upTo: 7, color: 24 }, { upTo: 100, color: 25 }] });
  const stone = scene.mesh({
    vertices: [-0.8,0,-0.6, 0.9,0,-0.6, 0.7,0,0.7, -0.7,0,0.7,
      -0.5,4,-0.35, 0.3,4.4,-0.3, 0.45,3.9,0.4, -0.4,4.1,0.35],
    indices: [0,2,1, 0,3,2, 0,1,5, 0,5,4, 1,2,6, 1,6,5,
      2,3,7, 2,7,6, 3,0,4, 3,4,7, 4,5,6, 4,6,7],
    faceColors: [18,18, 18,18, 18,18, 18,18, 18,18, 19,19],
  });
  // Tiered, broad-based crowns remain trees even in the coarse phone grid.
  const vertices = [], indices = [], faceColors = [];
  for (let tier = 0; tier < 3; tier++) {
    const y = tier * 1.25, r = 1.8 - tier * 0.42, base = vertices.length / 3;
    vertices.push(-r,y,-r, r,y,-r, r,y,r, -r,y,r, 0,y+3,0);
    for (let side = 0; side < 4; side++) {
      indices.push(base+side, base+(side+1)%4, base+4); faceColors.push(23);
    }
  }
  const pine = scene.mesh({ vertices, indices, faceColors });
  // A warm dirt trail narrows in perspective, anchoring the eye at the horizon.
  const pathVertices = [], pathIndices = [];
  for (let i = 0; i <= 38; i++) {
    const z = 16 - i * 4, x = Math.sin(z * 0.035) * 2;
    for (const side of [-1,1]) pathVertices.push(x + side*1.6, valleyHeight(x + side*1.6,z)+0.32,z);
    if (i) { const b = i*2; pathIndices.push(b-2,b-1,b, b-1,b+1,b); }
  }
  const path = scene.mesh({vertices:pathVertices,indices:pathIndices,faceColors:Array(pathIndices.length/3).fill(21)});
  return { ground, stone, pine, path };
}
function populateValley(resources) {
  const nodes = [];
  function place(mesh, x, z, scale = 1, yaw = 0) {
    const node = scene.node(mesh);
    scene.place(node, x, valleyHeight(x,z), z, yaw, 0, 0, scale); nodes.push(node);
  }
  const ground = scene.node(resources.ground);
  scene.place(ground, -64, 0, -140); nodes.push(ground);
  const path = scene.node(resources.path); nodes.push(path);
  for (const [x,z,s] of [[-4,-3,1.1],[6,-17,1.25],[-5,-31,1],[4,-48,1.15],[-4,-57,0.9],[3,-82,1]]) {
    place(resources.stone,x,z,s,z*0.07);
  }
  for (const [x,z,s] of [[8,-8,1.3],[-8,-22,1.4],[10,-37,1.5],[-11,-52,1.5],[9,-68,1.4],[-12,-87,1.7],[15,-110,1.6]]) {
    place(resources.pine,x,z,s);
  }
  return nodes;
}
