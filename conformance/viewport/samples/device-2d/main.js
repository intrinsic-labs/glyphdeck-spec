let playerX = 0, playerY = 0;
const cartridge = {
  reset() { playerX = 0; playerY = 0; },
  update(dt) {
    const x = input.stickX(), y = input.stickY();
    const length = Math.max(1, Math.hypot(x, y));
    playerX += x / length * 14 * dt;
    playerY -= y / length * 7 * dt;
  },
  render() {
    screen.clear(); hud.clear();
    drawWorld(Math.round(playerX), Math.round(playerY));
    screen.set(Math.floor(screen.width / 2), Math.floor(screen.height / 2), '@', 'brightYellow', 'black');
    const view = screen.viewport(), safe = view.hud.safeArea;
    // Opaque breathing room keeps world glyphs out of the corner HUD.
    for (let row = 0; row < 4; row++) hud.write(safe.left, safe.top + row, ' '.repeat(25), 'black', 'black');
    hud.write(safe.left + 1, safe.top + 1, 'CELL WORLD', 'white', 'black');
    hud.write(safe.left + 1, safe.top + 2, `G ${view.width}×${view.height} H ${hud.width}×${hud.height}`, 'gray', 'black');
  },
  context() { return { state: { playerX, playerY } }; },
};
