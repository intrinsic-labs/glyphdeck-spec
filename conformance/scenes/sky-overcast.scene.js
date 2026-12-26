// Golden scene: the overcast sky on the CLASSIC 16-color palette — gray
// cloud texture with two-octave variation, plus the below-horizon haze band.
// Exercises scene.sky({ mode: 'overcast' }) and the classic-palette color
// fallbacks (no extended index may appear in the fg grid), with drift
// sliding the cloud field off its default position.

const m = scene.mesh({
  vertices: [
    -4, 0, -4,   4, 0, -4,   4, 0, 4,   -4, 0, 4,
  ],
  indices: [0, 1, 2,  0, 2, 3],
  faceColors: [7, 7],
});

const n = scene.node(m);
scene.place(n, 0, -2, -6);
scene.camera(0, 0, 2, 0, 1.2, -8, Math.PI / 3);
scene.sky({ mode: 'overcast', drift: 12.5 });
scene.draw();
