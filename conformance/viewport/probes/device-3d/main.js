// Camera and nodes are built once. Resizes must retain them without reset.
let elapsed = 0, meshHandle = null;
let nodes = [];
const cartridge = {
  reset() {
    elapsed = 0;
    for (const node of nodes) scene.remove(node);
    if (meshHandle !== null) scene.free(meshHandle);
    nodes = [];
    const mesh = scene.mesh({ vertices: [-1,-1,0, 1,-1,0, 0,1,0], indices: [0,1,2], faceColors: [14] });
    meshHandle = mesh;
    for (const x of [-6, -3, 0, 3, 6]) {
      const node = scene.node(mesh);
      scene.place(node, x, 0, 0);
      nodes.push(node);
    }
    scene.camera(0, 0, 8, 0, 0, 0, Math.PI / 3);
  },
  update(dt) { elapsed += dt; },
  render() { screen.clear(); hud.clear(); scene.draw(); },
  context() { return { state: { elapsed } }; },
};
