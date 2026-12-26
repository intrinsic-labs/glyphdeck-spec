// One world cell is always one screen cell. The camera only crops this place.
const landmarks = [
  { x: -20, y: -8, name: 'ORCHARD', art: ['  ^   ^   ^', ' /|\\ /|\\ /|\\', '  |   |   |'] , color: 'green' },
  { x: -14, y: 5, name: 'HOME', art: ['   /\\', '  /__\\', '  |[]|', '  |__|'], color: 'white' },
  { x: 31, y: -8, name: 'BEACON', art: ['   *', '  /#\\', '  | |', '  |#|', ' _|_|_'], color: 'brightYellow' },
  { x: 48, y: 8, name: 'ISLET', art: ['   ^', '  /|\\', ' __|__', '(_____)'], color: 'green' },
  { x: -48, y: 13, name: 'RUINS', art: [' |   |', ' |___|', ' |   |', '_|_ _|_'], color: 'gray' },
];
function shore(y) { return Math.floor(26 + 5 * Math.sin(y / 9)); }
function landCell(x, y) {
  const coast = shore(y);
  const path = Math.round(3 * Math.sin(x / 12));
  if (x === coast) return [':', 'yellow'];
  if (x > coast) return [(x * 3 + y * 7) % 19 === 0 ? '~' : ' ', 'blue'];
  if (Math.abs(y - path) <= 1) return [(x + y) % 3 === 0 ? '·' : ' ', 'yellow'];
  // Sparse groves leave generous black space around the winding footpath.
  const grove = Math.sin(x / 13) + Math.cos(y / 7) > 0.4;
  if (grove && ((x * 13 + y * 7) % 43 + 43) % 43 === 0) return ['♠', 'green'];
  if (((x * 7 + y * 11) % 127 + 127) % 127 === 0) return ['.', 'dimGray'];
  return [' ', 'black'];
}
function drawWorld(cx, cy) {
  const left = cx - Math.floor(screen.width / 2);
  const top = cy - Math.floor(screen.height / 2);
  for (let y = 0; y < screen.height; y++) {
    for (let x = 0; x < screen.width; x++) {
      const cell = landCell(left + x, top + y);
      if (cell[0] !== ' ') screen.set(x, y, cell[0], cell[1]);
    }
  }
  for (const place of landmarks) {
    place.art.forEach((line, row) => screen.write(place.x - left, place.y - top + row, line, place.color));
    screen.write(place.x - left, place.y - top + place.art.length + 1, place.name, 'gray');
  }
  // A little footbridge makes the shore's scale unmistakable.
  screen.write(shore(0) - left - 3, -top, '===+======', 'yellow');
}
