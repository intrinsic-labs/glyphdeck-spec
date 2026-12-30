// Golden scene: a banked camera. The eye looks slightly down at the lit cube
// with an up direction rolled 40° clockwise, so the horizon of the night sky
// and every edge tilt together. Pins `scene.camera`'s optional up.

const ROLL = (40 * Math.PI) / 180;

const m = scene.mesh({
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
  faceColors: [4, 4, 5, 5, 6, 6, 7, 7, 9, 9, 8, 8],
});

const n = scene.node(m);
scene.place(n, 0, 0, 0, 0.4, 0, 0, 1);
scene.sky({ mode: 'night', stars: true, moon: false, clouds: false });
scene.camera(0, 1.5, 6, 0, 0, 0, Math.PI / 3, Math.sin(ROLL), Math.cos(ROLL), 0);
scene.light(-0.5, -1, -0.8, 0.2);
scene.draw();
