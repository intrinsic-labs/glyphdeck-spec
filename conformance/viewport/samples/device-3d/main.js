let elapsed = 0, resources = null, nodes = [];
let look = 0, walk = 0;
const hudPlate = '                           ';
let hudWidth = 0, hudHeight = 0, hudRevision = -1, hudLabel = '';
function valleyCamera() {
  // Eye height, fixed vertical lens, horizon one third down the glass.
  const x = Math.sin(elapsed * 0.06) * 0.6;
  const z = 12 + Math.sin(elapsed * 0.08) * 2 - walk;
  const yaw = Math.sin(elapsed * 0.045) * 0.045 + look;
  const eye = valleyHeight(x,z) + 2.6;
  scene.camera(x, eye, z, x + Math.sin(yaw)*40, eye-7.5, z-Math.cos(yaw)*40, Math.PI/3);
}
const cartridge = {
  reset() {
    elapsed = 0; look = 0; walk = 0;
    // Keep geometry across soft resets as well as resizes.
    if (!resources) resources = valleyResources();
    for (const node of nodes) scene.remove(node);
    nodes = populateValley(resources);
    // Classic retains textured highlights; deep turns these near tones into blocks.
    scene.ramp('classic');
    scene.lighting({ ambient: 0.10, exposure: 0.95, shadeInHue: true, lights: [
      { type: 'dir', dx: -0.85, dy: -1, dz: -0.7, intensity: 0.9 },
      { type: 'point', x: -3, y: 7, z: 10, intensity: 0.18, range: 35 },
    ] });
    scene.sky({ mode: 'night', stars: true, starDensity: 0.65 });
    scene.fog({ start: 8, end: 110, density: 0.88, color: 25, luminance: 0.18 });
    valleyCamera();
  },
  update(dt) {
    elapsed += dt;
    look = Math.max(-0.7, Math.min(0.7, look + input.stickX() * dt * 0.45));
    walk = Math.max(-4, Math.min(18, walk + input.stickY() * dt * 3));
    valleyCamera();
  },
  render() {
    screen.clear(); hud.clear(); scene.draw();
    const view = screen.viewport(), safe = view.hud.safeArea;
    // Opaque breathing room keeps world glyphs out of the corner HUD.
    for (let row = 0; row < 4; row++) hud.write(safe.left, safe.top + row, hudPlate, 'black', 'black');
    if (view.width !== hudWidth || view.height !== hudHeight || view.revision !== hudRevision) {
      hudWidth = view.width; hudHeight = view.height; hudRevision = view.revision;
      hudLabel = `G ${hudWidth}×${hudHeight} H ${hud.width}×${hud.height}`;
    }
    hud.write(safe.left + 1, safe.top + 1, 'STONE VALLEY', 'white', 'black');
    hud.write(safe.left + 1, safe.top + 2, hudLabel, 'gray', 'black');
  },
  context() { return { state: { elapsed } }; },
};
