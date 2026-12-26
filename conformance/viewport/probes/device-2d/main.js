// Simulation is independent of what the glass reveals. No drawing caches survive resize.
let elapsed = 0;
const cartridge = {
  reset() { elapsed = 0; },
  update(dt) { elapsed += dt; },
  render() {
    screen.clear(); hud.clear();
    const left = Math.floor(80 + elapsed * 4 - screen.width / 2);
    const top = Math.floor(40 - screen.height / 2);
    for (let y = 0; y < screen.height; y++) {
      for (let x = 0; x < screen.width; x++) {
        if ((x + left) % 10 === 0 || (y + top) % 5 === 0) screen.set(x, y, '.', 'dimGray');
      }
    }
    screen.set(Math.floor(screen.width / 2), Math.floor(screen.height / 2), '@', 'brightYellow');
    const safe = screen.viewport().hud.safeArea;
    hud.write(safe.left, safe.top, 'CELL WORLD', 'white', 'black');
  },
  context() { return { state: { elapsed } }; },
};
