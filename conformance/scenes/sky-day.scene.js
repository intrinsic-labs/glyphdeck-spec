// @paletteSize 32
// Golden scene: the daytime sky with clouds, the sun disc riding the rig's
// first directional light, and a cube in front. Exercises
// scene.sky({ mode: 'day', clouds: true }) — the elevation gradient with
// dithered band edges, the sky-plane cloud noise, sun placement at the
// anti-direction of the light (so lighting and sky agree on where the sun
// is), and clouds occluding the sun disc where the noise crosses threshold.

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
  faceColors: [7, 7, 8, 8, 4, 4, 5, 5, 9, 9, 6, 6],
});

const n = scene.node(m);
scene.place(n, -2.2, 4.6, -4.6, 0.5, 0, 0, 1);
// Sunlight travels (0.5, -0.6, 0.6): the sun hangs up-left-behind at
// (-0.5, 0.6, -0.6); the camera tilts up toward it.
scene.camera(0, 1, 0, -3, 5, -4, Math.PI / 3);
scene.lighting({
  ambient: 0.25,
  exposure: 1,
  shadeInHue: true,
  lights: [{ type: 'dir', dx: 0.5, dy: -0.6, dz: 0.6, intensity: 0.8 }],
});
// Non-default sizes pin the size math: the sun disc's 1−cosθ threshold
// scaling and the cloud-noise frequency (1.4/size).
scene.sky({ mode: 'day', clouds: true, sunSize: 1.5, cloudSize: 1.4 });
scene.draw();
