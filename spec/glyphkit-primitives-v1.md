# GlyphKit primitives — v1 (normative)

The gameplay half of GlyphKit: the arithmetic and per-frame idioms every
cartridge was otherwise writing for itself. Each script is vendored into a
project by `glyph new` and refreshed by `glyph devkit update`:

| script | global | what it holds |
|---|---|---|
| `glyphkitPlay.js` | `GKPlay` | steering math, timers, meters, input, plates, damage flash |
| `glyphkitGrid.js` | `GKGrid` | flow fields, line of sight, vision cones, tile movement |
| `glyphkitFonts.js` | `GLYPH_FONTS` | the four core display faces for `GK.bigText` (data only) |

plus the gameplay half of `glyphkit3d.js` (`GK3.pool`, `GK3.moveSlide`,
`GK3.colliders`, `GK3.camera`, `GK3.worldStick`, `GK3.forward`, `GK3.yawTo`,
`GK3.screenRight`, `GK3.orientation`), and the nine scripts of
[the first-person and combat primitives](#first-person-and-combat-primitives-added-2320).

One more script is *generated* rather than vendored: `fonts.gen.js`
(`GLYPH_FONT_PACK`), the display faces a project opted into from the studio's
catalog — see [the display-font catalog](#the-display-font-catalog--313-more-faces).

**None of this is a console API.** Every primitive is plain cartridge JS over
the existing `screen` / `input` / `scene` bridges, so a cartridge built on them
runs on any console that runs GlyphKit — there is no version of the firmware
that has them and no version that doesn't. That is deliberate: a primitive
that needed a console change would be a primitive nobody could ship against.

## Loading

List the scripts you use in the manifest, before `main`. Nothing in the table
above has a load-order dependency on anything else, and nothing runs at load. The
first-person scripts do build on each other; list them in the order of their own
table, after `glyphkit3d.js` and `glyphkitHud.js`:

```json
{ "scripts": ["glyphkit.js", "glyphkitPlay.js", "glyphkitGrid.js",
              "glyphkitFonts.js", "glyphkit3d.js", "assets.gen.js",
              "fonts.gen.js"] }
```

Omit what you don't use — an unlisted script costs nothing, and a 2D cartridge
has no reason to carry `glyphkit3d.js`.

---

## GKPlay — steering math

```js
GKPlay.clamp(v, lo, hi);
GKPlay.lerp(a, b, t);
GKPlay.lerpTo(current, target, rate, dt);   // exponential damping, per SECOND
GKPlay.approach(current, target, step);      // linear, never overshoots
GKPlay.wrapAngle(a);                         // fold into (−π, π]
GKPlay.angleDelta(from, to);                 // shortest signed turn
GKPlay.turnToward(current, target, maxStep); // swing along the short arc, capped
```

`lerpTo` is the one to read twice. The idiom it replaces —
`x += (target − x) * 0.1` — is a *different spring at every frame rate*, because
the 0.1 is per frame. Here the remaining distance decays by `e^(−rate·dt)`, so
one 1-second step and sixty 1/60-second steps land on the same number.

```js
// A turret that eases onto its target and turns no faster than 2 rad/s.
turret.yaw = GKPlay.turnToward(turret.yaw, GKPlay.wrapAngle(desired), 2 * dt);
turret.pitch = GKPlay.lerpTo(turret.pitch, wantPitch, 8, dt);
```

## GKPlay — countdown timers

```js
const cooldown = GKPlay.countdown(0.4);
cooldown.set(0.4);            // (re)arm
cooldown.tick(dt);            // true EXACTLY ONCE, on the frame it hits zero
cooldown.remaining;           // seconds left
cooldown.done; cooldown.running;
cooldown.fraction(0.4);       // 1 → 0, for a bar
```

```js
if (cooldown.tick(dt)) sound.play('confirm');   // the reload finished
if (cooldown.done && GKPlay.input.buffered('a', 0.15)) { fire(); cooldown.set(0.4); }
```

## GKPlay — the hysteresis meter

A bounded value with a delayed regen and a two-threshold on/off flag. One
threshold makes a value hovering on it chatter every frame; two make the state
legible.

```js
const shield = GKPlay.meter({
  max: 70, value: 70,
  regen: 25,      // units per second, once the delay has passed
  delay: 3.5,     // seconds since the last drain
  onAt: 70,       // `on` becomes true only here …
  offAt: 0,       // … and false only here
});

shield.drain(20);        // takes damage and restarts the delay
shield.fill(10);         // a pickup: no delay change
shield.tick(dt);
shield.value; shield.fraction; shield.on; shield.recharging;
```

## GKPlay — input

One deadzone rule and one press buffer for every cartridge. Call `update(dt)`
once at the top of your frame, before any read.

```js
GKPlay.input.update(dt);

GKPlay.input.deadzone;              // 0.15 by default
GKPlay.input.setDeadzone(0.2);
GKPlay.input.stick();               // { x, y, magnitude, angle }, +y is UP —
                                    // the movement axis: the D-pad, else the
                                    // left-trackpad drag
GKPlay.input.leftPad(); GKPlay.input.rightPad();  // the raw trackpads
GKPlay.input.held(b); GKPlay.input.pressed(b);
GKPlay.input.trigger(b);            // shoulders/triggers — see the note below
GKPlay.input.buffered(b, window);   // "pressed within the last `window` seconds?"
GKPlay.input.flush();               // drop buffered presses on a scene change
```

**The deadzone is radial and re-ramps.** `if (Math.abs(x) < dz) x = 0` per axis
makes the dead region a *square* (a diagonal at the deadzone radius leaks
through) and makes the output jump from 0 to 0.15 at the edge. `stick()` does
neither: magnitude is `(m − dz) / (1 − dz)`, clamped, so it starts at zero and
reaches 1 at full deflection.

**`buffered` is the fix for the input that arrived a few frames early** — a jump
tapped just before landing, an attack queued during a recovery. Without it the
press is discarded and the player is told they didn't press it, which is the
most common way a game feels unresponsive. A read inside the window consumes
the press, so it fires once; pass `{ consume: false }` to peek.

```js
GKPlay.input.update(dt);
if (grounded && GKPlay.input.buffered('a', 0.12)) jump();
```

**`trigger()` and the device defect.** Use `GKPlay.input.trigger('r1')` rather
than `input.held('r1')` for `l1`, `l2`, `r1`, `r2`. The console's trackpad
click currently emits button-down and button-up back to back on release, so a
*sustained* click only ever arrives as `pressed`, never as `held`; a gamepad
reports the hold correctly. `trigger()` is `held || pressed`, which is right on
both, and full-autos instead of stalling on the edge. **It exists to be
deleted** — when the console reports the hold, its body becomes `held(button)`
and every call site stays correct. Do not spread the union through game code.

## GKPlay — background plates

A full-screen 3D pass covers every cell, so HUD text lands on a busy field of
`%` and `#`. Every write wants a plate behind it; these build the run strings
once and reuse them, because per-frame string building is wasted time and
garbage on a slow phone.

```js
GKPlay.fill(x, y, w, h, ch, color, bg);        // ch defaults to a space
GKPlay.plate(x, y, text, color, bg, pad);      // one line on a padded plate
GKPlay.plateLines(x, y, lines, color, bg, pad);// a block, sized to the widest line
GKPlay.center(y, text, color, bg, pad);        // centered; returns the x used
```

```js
scene.draw();
GKPlay.plate(2, 1, 'AMMO ' + ammo, 'white', 'ink');
GKPlay.center(22, 'PRESS A TO CONTINUE', 'brightYellow', 'ink');
```

## GKPlay — damage flash, vignette, shake

```js
const hurt = GKPlay.flash({ duration: 0.35, depth: 3, color: 'red' });
hurt.hit(1);            // on damage; repeated hits take the strongest
hurt.tick(dt);
hurt.draw();            // after the world, before the HUD
GKPlay.vignette(2, 'red');   // the raw ring, if you want to drive it yourself

const rumble = GKPlay.shake({ decay: 4, frequency: 22, seed: 3 });
rumble.kick(0.4);
rumble.tick(dt);
rumble.x; rumble.y;     // offsets: cells for a 2D camera, world units for a 3D rig
```

`shake` is **deterministic** — an integer hash of the elapsed step, never
`Math.random` — so a recorded input script replays to the same shake, frame for
frame, and a headless run stays comparable.

---

## GKGrid — flow fields

One breadth-first pass gives the step distance to the nearest source from
*every* cell, so N pursuers cost one search rather than N. Rebuild when the
target moves a whole cell, not every frame.

```js
const field = GKGrid.flowField({
  width, height,
  sources: [{ x: px, y: py }],       // one or many; multi-source is still one pass
  blocked: (x, y) => level.isSolid(x, y),
  diagonal: false,                   // 8-neighbour is opt-in
});

field.distance(x, y);      // steps to the nearest source; Infinity if unreachable
field.stepFrom(x, y);      // the neighbour one step closer, or null
field.dirAt(x, y);         // { dx, dy }
field.path(x, y, limit);   // the whole descent, bounded
field.reached;             // how many cells the sources can see — a level sanity check
field.width; field.height; // the extent it was built over
```

Ties resolve in a stable neighbour order, so two pursuers on the same cell take
the same route on purpose. `field.reached` is worth an assertion in a test: a
level where the player cannot reach the goal shows up as a number, not as a
playtest.

## GKGrid — line of sight

```js
GKGrid.ray(x0, y0, x1, y1, blocked, opts);  // { hit, x, y, steps, cells }
GKGrid.los(x0, y0, x1, y1, blocked);        // boolean
```

The origin cell is never tested — standing inside a wall still lets you see
out, which is what every caller wants. `cells` is collected only with
`{ collect: true }`; a per-enemy LOS check should not pay for an array.

## GKGrid — vision cones

```js
const sight = GKGrid.cone({
  x, y, facing,               // radians; +x is 0, +y is up
  halfAngle: Math.PI / 4,     // the arc either side of `facing`
  radius: 8,
  blocked,
});
sight.has(px, py);   // is the player visible?
sight.cells;         // [{ x, y, distance }] — draw it, or pick a patrol target
sight.count;         // how many cells it sees, without walking the array
```

Occlusion is per-cell LOS, so cost grows with the cube of the radius. Recompute
per observer a few times a second, not every frame.

## GKGrid — the grid mover

Tile-to-tile movement with a smooth drawn position. The logical cell changes
exactly once per move, at the moment the move *commits*, so collision, pickups
and turn order never see a body halfway between two cells.

```js
const walker = GKGrid.gridMover({ x: 4, y: 7, speed: 6, blocked });
walker.step(1, 0);        // begin a move; false if blocked or already moving
walker.tick(dt);          // true on the frame it arrives
walker.x; walker.y;       // the committed cell
walker.px; walker.py;     // the fractional position — draw with these
walker.moving;            // is a move in flight?
walker.progress;          // 0 → 1 across the current move; 1 at rest
walker.setSpeed(cells);   // cells per second, changeable mid-move
walker.place(x, y);       // teleport
```

Diagonals take the same wall-clock time as cardinals: a grid game that lets a
diagonal cover 1.41 cells per step is a grid game with a dominant strategy.

`setSpeed` is where a cost goes: carrying something heavy, wading, a limp, a
sprint that drains. It takes effect on the *current* move too, since `tick`
reads it every frame — so the step you are already committed to slows down the
instant you pick the thing up. `progress` is what draws the cost: a footstep
sound at the crossing, a wind-up that eases, a load that visibly drags.

---

`GK3` caches scene handles for `GK3.mesh`, `GK3.geometry` and `GK3.actor` so
repeated instances share one resource. Those caches stay current automatically
across `scene.reset()` — after a reset, the next call rebuilds fresh resources
without the cartridge having to clear anything.

## GK3 — headings

```js
GK3.forward(yaw);       // { x, z } — yaw 0 looks down +Z, increasing toward +X
GK3.yawTo(dx, dz);      // the yaw facing along (dx, dz)
GK3.screenRight(yaw);   // { x, z } — one step right of the SCREEN, for that heading
```

This matches `scene.place`'s rotation about Y. The sign of that mapping is the
single easiest error to make in a 3D cartridge, and getting it wrong makes the
model, the camera and the stick all subtly wrong together — so read it from
here rather than deriving it again.

## GK3 — pools

Scene resources must exist before the first `scene.draw()`, so a pool that
grows cannot exist on this console. `GK3.pool` creates its nodes up front and
parks the dead ones far below the world; spawning is then never an allocation
and never a scene call.

```js
const sparks = GK3.pool({
  size: 48,
  mesh: 'spark',          // an asset name or a scene handle; or actor: 'name'; omit for a pool with no nodes
  life: 1.2,              // seconds
  gravity: 18,            // world units/s², pulling −y
  drag: 0.8,              // per-second exponential velocity decay
  terrain: ground,        // anything with heightAt(x, z)
  groundOffset: 0.05,
  onGround: (e, y) => false,   // return true to survive the contact (a bounce)
  onUpdate: (e, dt) => {},
  onExpire: (e) => {},
});

const e = sparks.spawn({ x, y, z, vx, vy, vz, yaw, life: 0.6, data: { damage: 10 } });
sparks.update(dt);        // drag, gravity, motion, ageing, ground, then place
sparks.each((e) => {});
sparks.alive; sparks.full;
sparks.kill(e); sparks.clear();
```

An entry is a reused plain object (`alive x y z vx vy vz yaw pitch age life
scale node data`). `data` is **not** cleared between lives, so set every field
you read in the spawn call.

**Exhaustion policy (normative).** When the pool is full, `spawn` recycles the
**oldest live entry**. Never the newest, and never the spawn itself. Dropping
the spawn makes a weapon silently stop firing under load — the failure a player
blames on the controller. Recycling the newest makes the shot they just fired
the one that vanishes. Recycling the oldest degrades gracefully: the thing
furthest through its life, and least likely to still be looked at, is the thing
that goes. `onExpire` fires for the recycled entry, so counters stay honest.

## GK3 — colliders and sliding movement

```js
const solids = GK3.colliders();
const tree = solids.add({ x, z, r, tag: 'tree' });   // the object is the handle
solids.remove(tree); solids.clear();
solids.query(x, z, r);    // everything overlapping a circle
solids.nearest(x, z);
solids.count; solids.each(fn);
```

```js
const move = GK3.moveSlide({
  x: body.x, z: body.z,
  dx: vx * dt, dz: vz * dt,
  radius: 0.5,
  colliders: solids,        // a registry, or a plain array of { x, z, r }
  terrain: ground,
  slopeLimit: 1.0,          // rise/run above which ground is a wall
  stepHeight: 0.35,         // rise always allowed regardless of slope
  bounds: { minX: 0, maxX: ground.sizeX, minZ: 0, maxZ: ground.sizeZ },
});
body.x = move.x; body.z = move.z; body.y = move.y;
// move.hitCollider, move.hitSlope, move.hitBounds
```

**Depenetration, not axis-reject.** Trying X, reverting if blocked, then trying
Z *snags*: pushing diagonally into a corner stops you dead, and a player reads
that as the game being broken. Moving first and then pushing out of each
overlap along the surface normal slides you around the obstacle instead, so
moving in roughly the right direction always makes progress. Two passes, so a
body pinched between two obstacles resolves against both; a hard guard on a
zero-length normal, so standing exactly on a collider's centre cannot produce
`NaN` and lose the body for the rest of the session.

**Slope as a wall.** A rise steeper than `slopeLimit` (and taller than
`stepHeight`) stops the body where the climb begins rather than sliding it along
the hillside. Steep ground then reads as a wall and terrain funnels movement
along the intended route — level design with no invisible colliders. The rise is
judged over at least the run a slope at the limit needs to gain `stepHeight`, so
a cliff cannot be climbed one tiny legal step at a time, and the answer is the
same at every speed and frame rate. **[CHANGED 2.32.0]** Before that, a slow or
high-frame-rate body could creep up any slope.

**Long moves are walked, not jumped. [CHANGED 2.32.0]** A move is split into
substeps no longer than half the smallest obstacle still within reach, so a
dash, a knockback or one slow frame meets the rock it used to land on the far
side of, even one it only reaches by sliding off another.
An ordinary step is still one pass.

## GK3 — the camera rig

```js
const cam = GK3.camera({
  mode: 'chase',        // or 'fixed'
  distance: 6, height: 3, lookHeight: 1,
  rate: 6,              // damping, per second
  fov: Math.PI / 3,
  heading: 0,           // fixed mode's world heading
  terrain: ground, clearance: 0.5,
});

cam.update(player, dt, player.yaw, { x: rumble.x, y: rumble.y });
cam.reset();            // re-arm the snap after a teleport or a scene change
```

`mode: 'chase'` orbits behind the target's own heading — the third-person
default. `mode: 'fixed'` keeps a constant world heading no matter where the
target faces, which is what makes "up on the stick is up the screen" true
forever. Turning the *character* is legible; turning the *camera* is not, so
choose `fixed` deliberately rather than discovering it.

**The first-frame snap is the detail.** A rig that lerps toward the target
opens every session with a swoop in from the origin. This one places directly
on its first `update` and after any `reset()`, then lerps. Call `reset()`
whenever the target teleports.

The eye is **ground-sampled under itself** when a `terrain` is supplied: the
height is read at the eye's own (x, z), not the target's, and `clearance` keeps
it above. A camera that samples the *player's* ground sinks into the hill
behind them.

## GK3.orientation — anything that can loop and roll **[ADDED 2.33.0]**

Yaw and pitch run out straight up: past it the world turns over. A craft that
flies needs its own up, and so does the camera that rides it.

```js
const ship = GK3.orientation();                       // level, facing +Z
const cam = { x: 0, y: 0, z: 0, fov: Math.PI / 3 };
GKAudio.listener(cam);

ship.turn({ up: pitch * dt, right: yaw * dt, clockwise: roll * dt }); // radians, as the pilot sees them
x += ship.forward.x * speed * dt;                     // and y, z
scene.place(model, x, y, z, ship.yaw, ship.pitch, ship.roll);         // nose at +Z

// Chase it: behind along its nose, above along its own up.
cam.x = x - ship.forward.x * 9 + ship.up.x * 3;       // and y, z
ship.look(cam);                                       // from the cockpit, cam at x, y, z
```

`forward`, `up` and `right` are live unit vectors. `yaw`, `pitch` and `roll` are
the angles `scene.place` takes. `turn` applies turns about the craft's own axes;
`face(x, y, z)` points the nose along a direction and rolls no more than that
needs; `set(yaw, pitch, roll)` starts from angles. For a softer chase, keep a
second orientation for the camera and turn it part of the way each frame. On a
console from before 2.33.0 `look` keeps the horizon level.

## GK3 — the world-space stick

```js
const drive = GK3.worldStick(GKPlay.input.stick(), {
  heading: cam.heading,   // the camera's world heading — the screen's "up"
  yaw: body.yaw,          // where the character faces now
  speed: 6, dt,
  turnRate: 8,            // radians/second; omit to snap instantly
});
body.yaw = drive.yaw;
const move = GK3.moveSlide({ x: body.x, z: body.z, dx: drive.dx, dz: drive.dz, … });
// drive.targetYaw, drive.magnitude, drive.moving
```

**Up on the stick is up the screen, forever** — whichever way the character
happens to be facing. The stick chooses a *direction in the world*; the
character then turns toward it along the shortest arc at `turnRate`, so turning
is legible without being something the player has to steer. Pair it with
`GK3.camera({ mode: 'fixed' })`, which trails the player's position and never
their heading. This is technique 1 of the young-audience design language (see
`manifest-v1.md` §`audience`) and it is the reason that profile can exist: a
player who has never held a controller cannot be asked to also drive a camera.

`dx`/`dz` are the **whole frame's displacement** — `speed × dt` is already
applied, which is what `moveSlide` wants. A centred stick returns
`moving: false`, moves nothing, and leaves `yaw` alone: releasing the stick
must never spin the character back to a default facing.

**The sign, written down once.** The rasterizer builds its camera basis as
`right = cross(forward, +Y)`, so with `forward(h) = (sin h, cos h)`:

```
screenRight(h) = (−cos h, sin h)        // GK3.screenRight(h)
```

At heading 0 the camera looks down **+Z** and screen-right is **−X**, not +X.
That flip is what a right-handed world with +Y up costs, it is invisible in
every test that only checks the helper against itself, and it is the single
easiest error in a 3D cartridge — so read the mapping from here rather than
deriving it again.

---

## GK3 — the engine's spatial queries **[ADDED 2.14.0]**

```js
GK3.query.available                                   // false on an older console
GK3.query.heightAt(x, z, options?)                    // ground height, world space
GK3.query.raycast(ox,oy,oz, dx,dy,dz, maxDistance?, options?)
GK3.query.lineOfSight(ax,ay,az, bx,by,bz, options?)
GK3.query.overlap(x, y, z, radius, options?)          // node handles, ascending
GK3.query.stats()                                     // what the last draw did
GK3.query.limits()                                    // the engine's caps
```

A thin delegation to `scene.*` (scene-api-v1.md §Spatial queries, §Diagnostics)
— deliberately not a second implementation. `options` is `{ ignore: [handles] }`
on every query, usually the asker's own node.

**Which height function to use.** `level.heightAt(x,z)` samples its own land
in world coordinates, even with `{land:false}`, and returns null without land.
GK3 camera, pool and sliding helpers treat a null ground sample as empty space.
`GK3.query.heightAt` asks the engine about loaded geometry, including built
pieces and transformed terrain nodes. Use the sampler matching what the game
needs to stand on.

**Degrade loudly, not quietly.** On a console older than 2.14.0
`GK3.query.available` is false and the methods throw with the version named.
That is deliberate: "there is no ground here" and "this console cannot tell
you" must not look like the same answer. Guard with `available` and keep a
cartridge-side fallback if you need to run on both.

## First-person and combat primitives **[ADDED 2.32.0]**

Nine scripts that together are the engine half of a 3D shooter. Each owns one
concern and is useful without the others; `glyph new --template fps` is all of
them in one small game, and `skills/glyphdeck-fps/SKILL.md` is the workflow.

| script | global | what it owns | needs |
|---|---|---|---|
| `glyphkitSim.js` | `GKSim` | fixed-step clock, seeded random streams | — |
| `glyphkitInput.js` | `GKInput` | mouse, stick and touch as one view and named actions | — |
| `glyphkitWorld.js` | `GKWorld` | solid shapes: rays, sweeps, overlaps, hitboxes | — |
| `glyphkitCharacter.js` | `GKCharacter` | installs `GK3.character`, the walking capsule | `glyphkit3d.js`, `glyphkitWorld.js` |
| `glyphkitLevel.js` | `GKLevel` | one level file → meshes, collision, spawns, pickups | `glyphkitWorld.js` for solid pieces |
| `glyphkitCombat.js` | `GKCombat` | hitscan, projectiles, splash, weapons | `glyphkitWorld.js` for solid pieces |
| `glyphkitModel.js` | `GKModel` | parts, sockets and clips | — |
| `glyphkitView.js` | `GKView` | the gun in your hands | `glyphkitModel.js` |
| `glyphkitFPS.js` | `GKFPS` | installs `GK3.firstPerson`; the crosshair, hit and damage marks | `glyphkit3d.js`; `glyphkitHud.js` for the marks |

Conventions shared by all of them: metres, seconds and radians; +y up; yaw 0
faces +Z and grows toward +X (`GK3.forward`); positive pitch looks **up**. The
one exception is a level *file*, which is written by hand and uses degrees. A
position is where a thing stands (its underside), except a sphere's, which is
its centre.

## GKSim

```js
const clock = GKSim.clock({ rate: 60, maxSteps: 5 });
clock.step(dt, (step, tick) => { drones.step(step); });   // returns steps run
clock.stepSeconds; clock.ticks; clock.time;
clock.alpha;      // 0…1 into the next step: draw between the last two states
clock.dropped;    // seconds thrown away by maxSteps
clock.reset();

const dice = GKSim.rng(0x5eed);
dice.next(); dice.range(lo, hi); dice.int(lo, hi); dice.chance(p); dice.pick(list);
dice.fork('rifle');     // an independent stream
dice.state;             // readable and writable: save it, restore it
```

Run anything that must agree at 30 and 120 frames a second on the clock. A
frame that took too long runs at most `maxSteps` steps and drops the rest of the
debt, so the game slows for a moment instead of spiralling. `rng(seed)` is the
same sequence as `GKPlay.rng(seed)`. Fork a stream per concern, so that adding a
spark never changes where the next shot goes.

**The player belongs on the frame's `dt`, not the clock.** Mouse motion arrives
once per frame, and stepping the view at 60 Hz on a 144 Hz display is visible
judder. `GK3.character` and `GKCombat.weapon` are written to give the same
answer at any frame rate for exactly this reason.

## GKInput

```js
const controls = GKInput.firstPerson({
  sensitivity: 1, radiansPerPixel: 0.0022,        // mouse
  stickTurnSpeed: 2.8, stickPitchScale: 0.7,      // stick and touch, rad/s
  deadzone: 0.12, stickCurve: 1.6,
  invertY: false, pitchLimit: 85,                 // degrees
  yaw: 0, pitch: 0,
  actions: { melee: ['b'], use: null },           // merged over the defaults
});
const intent = controls.read(dt, { lookScale: 1 });  // once, first thing in update
intent.moveX; intent.moveY;        // −1…1, right and forward
intent.yaw; intent.pitch;          // the accumulated view
intent.lookX; intent.lookY;        // radians turned this frame
intent.source;                     // 'mouse' | 'stick' | 'none'
intent.fire.pressed; intent.fire.held; intent.fire.released;
controls.face(yaw, pitch); controls.reset();
controls.settings.sensitivity = 1.4;   // also stickTurnSpeed, invertY: bind to pause options
```

Default actions: `fire` r1/r2, `aim` l1, `jump` a, `reload` x, `swap` l2/y,
`use` b. On a keyboard those are U, Q, Space, C, E and X, plus the captured
mouse's left (`fire`) and right (`aim`) buttons, so a legend that says
"reload: X" is wrong for half its players. `GKInput.actions(map)` is the action half alone, for any game.

**A mouse is a displacement; a stick is a rate.** Mouse pixels are applied
whole, on the frame they happened, with no dead zone and no `dt`: one pixel
always turns the view by `radiansPerPixel × sensitivity`. A stick gets a radial
dead zone, a response curve and `dt`. The host also restates a captured mouse as
a right-pad deflection, for cartridges that only know the pad; when
`input.mouseAim()` says so, `GKInput` ignores that copy, and
`GKPlay.input.rightPad()` reads `input.mousePadX/Y` instead, with no dead zone,
so a single pixel reaches a game that only knows the pad.

Declare `"controls": { "pointerLock": true }` in the manifest
(`manifest-v1.md` §controls) or a browser will not capture the mouse. On a host
without the mouse readings, everything falls back to the right pad.

## GKWorld

```js
const world = GKWorld.create();
world.box({ x, y, z, width, height, depth, yaw, layer: 'world', entity, tag });
world.ramp({ …same });                     // climbs toward its +z
world.stairs({ …same, steps });            // an array of boxes
world.capsule({ x, y, z, radius, height }); world.sphere({ x, y, z, radius });
world.hitbox(drone, [{ name: 'head', y: 1.5, radius: 0.2, damage: 2 },
                     { name: 'body', radius: 0.4, height: 1.4 }], { layer: 'enemy' });
world.node(handle, { layer, entity });     // rays only: a scene node's triangles
world.move(shape, x, y, z, yaw); world.clear();
world.remove(shape);                       // or a list, a hitbox, a node handle
world.shapes;

world.raycast(from, dir, { mask, ignore, range });      // nearest hit or null
world.raycastAll(from, dir, opts);                      // nearest first
world.lineOfSight(a, b, opts);                          // mask defaults to 'world'
world.sweepSphere(from, radius, delta, opts);
world.sweepCapsule(feet, radius, height, delta, opts);
world.overlapShape({ x, y, z, radius, height }, opts);  // deepest first
```

`mask` is a layer name or a list of them; without one every layer counts.
`ignore` is an entity, a shape, or a list, and is usually whoever is asking. An
entity with `hidden: true` or `alive: false` is skipped, so a dead drone stops
blocking shots the moment it dies. Hitboxes follow their entity (`x y z yaw`,
feet at `y`) and re-pose themselves before each query.

A hit is `{ t, x, y, z, nx, ny, nz, surfaceY, shape, entity, layer, part,
damage, node, inside }`: `t` is the distance travelled, the normal faces the
caster, `damage` is the hit part's multiplier, and `surfaceY` is how upright the
surface itself is where a capsule rests on a corner. An overlap is
`{ shape, entity, layer, part, damage, depth, nx, ny, nz }`, its normal pointing
the way out.

**Sweeps are continuous.** A bolt covering three metres in one step still meets
a ten-centimetre wall, whatever the frame rate. Never move something by adding
velocity and then testing where it landed.

Use `world.move` to move a shape; writing a shape's coordinates directly is not
seen by queries. Change the world between queries, not from inside one (an
entity's `hidden` getter, say): it is safe, but which query first sees the change
is not defined.

## GK3.character

```js
const player = GK3.character({
  world, x, y, z, yaw,
  radius: 0.35, height: 1.8, eyeHeight: 1.62,
  speed: 6, acceleration: 60, friction: 50, airControl: 0.3,
  gravity: 20, jumpHeight: 1.1,
  stepHeight: 0.4, slopeLimit: 1,          // rise over run
  coyoteTime: 0.08, jumpBuffer: 0.1,
  mask: 'world', ignore,
});
player.update(dt, intent, speedScale);     // from GKInput.firstPerson
player.move(dt, wishX, wishZ, jump, speedScale);   // world-space, for anything on legs
player.teleport(x, y, z, yaw);
player.recover();                          // push out of whatever it is inside
```

Live fields: `x y z` (feet), `yaw`, `vx vy vz`, `grounded`, `nx ny nz` (the
ground), `radius height eyeHeight tuning`; and true or non-zero for one update
only: `jumped`, `landed` (touchdown speed), `hitWall`, `hitCeiling`, `stepped`
(a stair's sudden rise, for the camera to smooth).

It slides along walls without catching on seams, climbs anything up to
`stepHeight` that it also has headroom for, follows ramps down instead of
hopping, and treats ground steeper than `slopeLimit` as a wall at any speed. A
jump reaches `jumpHeight` at every frame rate. A position, `dt`, intent or
`speedScale` that is not a finite number throws and leaves the body as it was.
For a 2.5D game on a heightfield,
`GK3.moveSlide` is still the cheaper tool.

## GK3.firstPerson

```js
const camera = {};
const rig = GK3.firstPerson(camera, {
  fov: 1.15, aimFov: 0.8, stepSmoothing: 14,
  landing: { depth: 0.02, max: 0.22, recovery: 9 },
});
rig.update(dt, player, intent, view.aim);  // places the scene camera
rig.kick(shot.recoil);                     // { pitch, yaw, recovery }
rig.aim(view.muzzle());                    // { eye, dir, muzzle } for a weapon
rig.reset();                               // on respawn
```

The rig writes `x y z yaw pitch fov` into `camera` every frame. Hand that same
object to `GKView` and `GKAudio.listener`, and all three always agree. `fov` is
vertical, in radians. Recoil disturbs the picture and recovers; it never edits
the player's own `intent.yaw`.

## GKLevel

Load `glyphkitLevel.js` after baked assets and `glyphkit3d.js` (and
`glyphkitModel.js` for model objects). `glyphkitWorld.js` is needed only for
solid built pieces. Source schema: `asset-formats-v1.md` §Level.

```js
const level = GKLevel.load('country', { world, at: [-1270, 0, -1270] });
level.heightAt(x, z); // world coordinates, null without land
level.objects;       // {mesh,x,y,z,yaw,pitch,roll,scale,node}; radians
level.look(hour, seconds); // complete environment; game owns the clock
level.look();             // opening hour
level.sampleLook(hour, seconds); // plain authored data, safe to mutate
level.unload();
```

`load(source, opts)` accepts an asset name or format 2 object. `at` translates
pieces, colliders, land, objects, spawns, pickups, triggers, bounds and point
lights exactly once. `{objects:false}` or `{land:false}` resolves the data
without drawing that section. `{mesh:false}` skips all rendering.
Objects keep their own mesh/model pivot and use the authored rotation,
alignment and rest rules from the asset format. Authoring previews and runtime
placement use the same rotation, ground alignment and vertex-resting rules.

Returned members also include `def`, `world` (null without solid pieces or a
supplied world), `nodes`, `meshes` (owned resources), `shapes`, `triangles`
(owned land/piece geometry), `sizeX`, `sizeZ`, `bounds`, `spawns`, `pickups`,
`triggers`, `spawnsFor(team)`, `spawnFor(team,avoid)`, `triggersAt(x,y,z)`,
`watch(body,onEnter,onLeave)`, `updatePickups(dt,body,take,reach?)`, and
`reset()` (restore pickups). Spawn selection chooses the point furthest from
its nearest avoid target; missing teams throw. Trigger watchers report only
enter/leave transitions. Returning false from take leaves a pickup available.

`unload` is idempotent, frees owned nodes, land/piece meshes and colliders and
tolerates resources already removed or a scene reset. Object resources remain
shared in GK3's scene cache. `look` compiles tracks once, reuses private sample
buffers, and does no new work when the sampled environment is unchanged.
Resetting the scene or replacing its environment invalidates submission caches.

`GKLevel.validate(def,{body,paletteSize,meshDefs})` returns `{errors,warnings}`;
`meshDefs` maps names to rest-pose geometry for tooling without baked assets.
`GKLevel.TYPES`, `asset(name)`, `meshOf(def,piece)`,
`trianglesOf(def,piece)` and `rigOf(def)` expose piece generation and the
base look's console rig. Loading refuses malformed data before drawing.

## GKCombat

```js
const rifle = GKCombat.weapon({
  name: 'rifle', world, rng: dice.fork('rifle'), owner: 'p1',
  mask: ['world', 'enemy'], ignore: player,
  fireMode: 'auto',                // 'semi' | 'auto' | 'burst' (with burst: 3)
  roundsPerMinute: 540, pellets: 1, triggerBuffer: 0.12,
  magazine: 30, reserve: 120, reloadSeconds: 1.5, autoReload: true,
  equipSeconds: 0.35, holsterSeconds: 0.2,
  delivery: 'hitscan',             // or a GKCombat.projectile pool
  damage: 14, range: 80, falloff: { start: 18, end: 45, min: 0.5 },
  spread: { idle, moving, airborne, perShot, max, recovery, aimed },  // radians
  recoil: { pitch, yaw, recovery },
  onShot(shot) {}, onImpact(result, shot) {}, onDamage(entity, damage, hit, shot) {},
  onEmpty() {}, onReload(stage) {}, onEquip() {},
});
const guns = GKCombat.loadout([rifle, launcher]);
guns.update(dt, { fire: intent.fire, reload: intent.reload.pressed,
                  aim: view.aim, moving, airborne }, rig.aim(view.muzzle()));
guns.swap(); guns.swap(1); guns.current; guns.index; guns.weapons; guns.reset();
rifle.ammo; rifle.reserve; rifle.state; rifle.progress; rifle.spread;
rifle.reload(); rifle.addAmmo(30, cap); rifle.equip(); rifle.holster(); rifle.reset();
```

`state` is `ready`, `reloading`, `equipping`, `holstering` or `holstered`, and
`progress` runs 0…1 through it. `rng` is required, so that shots replay. A shot
is `{ id, weapon, seq, damage, recoil, results }`, where `id` is unique per
owner and weapon so a networked game can count it once.

```js
GKCombat.hitscan({ world, eye, dir, muzzle, range, mask, ignore, damage, falloff });
// → { hit, entity, part, damage, distance, from, to, aim, blocked }
const plasma = GKCombat.projectile({
  world, speed: 30, radius: 0.16, gravity: 2.5, life: 4, damage: 45, capacity: 6,
  mask, splash: { radius: 3.2, damage: 45, min: 0.2 }, mesh: handle, scale: 1,
  onHit(hit, p) {}, onDamage(entity, damage, hit, p) {}, onExpire(p) {},
});
plasma.fire({ eye, dir, muzzle, ignore, shot }); plasma.update(step);
plasma.live; plasma.slots; plasma.clear();
GKCombat.blast({ world, x, y, z, radius, damage, min, mask, ignore, cover: 'world' });
GKCombat.scatter(dir, radians, rng);
```

**Every shot is resolved twice.** The eye decides *what* is aimed at; the muzzle
decides whether the shot can get there. Aim from the muzzle alone and shots miss
the crosshair; aim from the eye alone and they pass through the cover the gun is
pressed against. `blocked` says cover beside the gun took the shot, even cover
standing just in front of the target. A gun poked through a wall fires from the
eye's side of it.

A projectile sweeps everything it crossed in the step, so speed never lets it
skip a wall. A full pool recycles its oldest shot, the same policy as
`GK3.pool`. In `onDamage`, `hit` is null for splash. `blast` counts each entity
once and is stopped by `cover`.

## GKModel

```js
const drone = GKModel.create('drone', { look: 'elite', recolor: { 18: 20 } });
drone.play('spin', 1); drone.hold('reload', weapon.progress); drone.stop('spin');
drone.isPlaying('spin');
drone.update(dt); drone.place(x, y, z, yaw, pitch, roll, scale);
drone.socket('gun');               // { x, y, z, yaw, pitch } as last placed
drone.visible(false); drone.visible(true, 'rotor'); drone.nodes;

GKModel.flatten('drone');          // its rest pose as one scene.mesh payload: read-only
GKModel.merge([{ model: 'pine', x, y, z, yaw, scale: [1, 1.4, 1], look: 'teal' }]);
                                   // many still copies in one payload, for one node
GKModel.geometry([{ box: [0.1, 0.1, 0.1], color: 14 }]);   // a loose shape: a spark, a tracer
```

`'drone'` is `assets/models/drone.model.json` (`asset-formats-v1.md` §Model),
which is where its parts, solids, looks, sockets and clips are written. That
file is what the studio shows the maker. `create` and the others also take the
same definition as an object, with **angles in radians**; the studio cannot show
one of those, and `glyph check` warns about it.

+Z is the front, +Y is up and +X is the model's own **left**. Clip values are
**offsets** from the rest pose, so clips layer: idle under recoil under reload.
`recolor` applies on top of the look. Instances of one model share geometry and
cost only nodes; cached part meshes stay current automatically after
`scene.reset()`. Create them before the first `scene.draw()` (or after
`scene.reset()`). For a thing that never moves its parts,
`scene.node(GK3.mesh('drone'))` is one node instead of one a part.

`scene.place` angles apply here: positive pitch tips the nose **down**.

## GKView

```js
const view = GKView.create({
  model, hold: [0.24, -0.22, 0.62], aimed: [0, -0.12, 0.5],   // right, up, forward
  scale: 1, depthScale: 0.4, muzzle: 'muzzle', aimSeconds: 0.14,
  bob: { x, y, stride }, sway: { amount, max, rate }, recoil: { back, up, recovery },
});
view.update(dt, { camera, lookX, lookY, speed, grounded, aiming, lowered });
view.kick(1); view.aim; view.muzzle(); view.model; view.reset();
```

Call `update` after the rig has moved the camera. It is all theatre: nothing
here changes where a shot goes. The console has one depth-tested world and no
viewmodel pass, so a gun at arm's length would poke through any wall you stand
against. `depthScale` draws it at 40% of the distance and 40% of the size, which
covers the same cells. `muzzle()` undoes that, so tracers leave from where the
gun appears to be.

## GKFPS

```js
const marks = GKFPS.hud({ camera, health: () => hp, maxHealth: 100, weapon: () => guns.current });
const HUD = GKHud.create({ layer: 'hud', elements: [...marks.elements, ...yours] });
marks.hit(killed); marks.hurt(from, strength); marks.update(dt); marks.reset();
marks.state;
GKFPS.direction(yaw, pitch);       // the unit vector a view faces
```

`marks.elements` is the standard set: a crosshair that opens with the weapon's
real spread, a hit marker, damage arcs that keep pointing at whoever hurt you as
you turn, and health, ammunition and reload readouts. The three aiming marks are
HUD element types of their own; see `hud-format-v1.md` §The aiming marks.
`GKFPS.firstPerson` is the same function as `GK3.firstPerson`.

## GKAudio — sounds in the world **[ADDED 2.32.0]**

```js
GKAudio.listener(camera);              // kept, not copied: once is enough
GKAudio.playAt('explosion', { x, y, z }, { referenceDistance: 4, maxDistance: 40, gain: 1 });
GKAudio.locate(position, opts);        // { gain, pan }, without playing
```

Full volume inside `referenceDistance`, falling as 1/distance, and exactly
nothing at `maxDistance`. `playAt` returns false when the sound was too far away
to play. It works for project effects and canned names alike. On a console
without the mix (`runtime-api-v1.md` §`sound.play`) a project effect still fades
with distance and a canned one plays flat.

### Recorded sound **[ADDED 2.33.0]**

A file in `assets/audio` is a name like any other: `GKAudio.sfx('door')` and
`GKAudio.playAt('door', position)` play it, ahead of a project effect or canned
sound of that name. For a sound you need to keep hold of:

```js
GKAudio.load('engine', 'line-01');                 // so the first play is on time
const engine = GKAudio.start('engine', { loop: true, gain: 0.3 });
engine.set({ gain: 0.3 + throttle * 0.7, rate: 0.8 + throttle * 0.6 });
const siren = GKAudio.start('siren', { loop: true, at: police, maxDistance: 80 });
siren.at(police);                                  // each frame, as anyone moves
engine.stop(0.5);                                  // fade over half a second
GKAudio.seconds('line-01');                        // its length, known at once
```

`start` takes `gain`, `pan`, `rate`, `loop`, and for a placed sound `at`,
`referenceDistance` and `maxDistance`. It always returns a voice, and one that
cannot be heard is silent, so a game never needs to ask. Time subtitles and
scenes by `seconds` and your own `dt`, never by listening for the end.

## GK.bigText — display type

Faces come from two tables, both read lazily. A cartridge that never draws a
big title carries neither and pays nothing.

| script | global | what it holds |
|---|---|---|
| `glyphkitFonts.js` | `GLYPH_FONTS` | the four **core faces**, vendored like any runtime |
| `fonts.gen.js` | `GLYPH_FONT_PACK` | the **catalog faces** this project declared, generated at bake |

```js
GK.fonts();                              // every face name, core + declared
GK.bigText(font, text, opts);            // → an array of equal-length lines
GK.bigTextWidth(font, text, opts);       // the width without rendering
```

| core face | what it looks like |
|---|---|
| `block` | 5×5 solid capitals — the workhorse |
| `wide` | `block` with every column doubled: a marquee |
| `shadow` | `block` plus a drop shadow, so type reads as raised |
| `banner` | each letter drawn out of copies of itself |

`opts`: `spacing` (cells between letters), `fill` (the ink character, or
`'letter'`), `shadow` (`{ dx, dy, ch }`). A character is looked up as written
and then upper-cased, so a capitals-only face still draws lowercase text and a
face with real lowercase keeps it; an unknown character leaves a gap rather
than throwing.

```js
// Build display type ONCE at load — this allocates.
const TITLE = GK.bigText('shadow', 'READY');

function render() {
  GKPlay.plateLines(6, 4, TITLE, 'brightYellow', 'ink');
}
```

To get a name of unknown length onto a screen, use `GKHud.fitTitle(text,
{ width, height })` (`hud-format-v1.md` §Titles that fit) rather than choosing
a face by hand: it measures ANSI Shadow, wraps between words, and falls back to
narrower faces without cutting anything off.

## The display-font catalog — 313 more faces

The studio ships a catalog of FIGfonts converted from the collection
distributed with [figlet.js](https://github.com/patorjk/figlet.js) (MIT).
**None of it is in your cartridge until you ask for it.** A project declares
the faces it wants and the bake writes exactly those into `fonts.gen.js` —
the same shape as `assets.gen.js`, for the same reason (the console has no
runtime file IO, so anything a cartridge reads has to already be script).

### Finding a face

```
glyph font list  [--tag blocky --size large --fits 72 --chars 6]
glyph font search fire --sample "GO"
glyph font show  ansi-shadow          # metrics, a sample, the licence notice
glyph font tags                       # the vocabulary, with counts
```

Every entry carries measured numbers so a face can be chosen without opening
it: `height` in rows, `advance` (cells per character, *with* fitting and
smushing applied), `fitsAt72` and `fitsAt144` (how many characters fit at the
default screen width and at the console maximum), `density`, `layout`,
`charset` and its author, licence and verbatim notice.

**Tag vocabulary.** Measured tags come from the rendered glyphs; named tags
come from the font's own name (a font called "Bloody" is tagged `horror`
because its designer said so — honest, not exhaustive).

| group | tags | meaning |
|---|---|---|
| size (measured) | `mini` `standard` `large` `huge` | ≤4 rows · 5–8 · 9–14 · >14 |
| fit (measured) | `too-big-for-display` `wide` `condensed` | huge, or fewer than 4 characters at 72 columns · ≥12 cells per character · ≤5 |
| ink (measured) | `blocky` `dense` `thin` `line-art` | drawn from solid blocks · a lot of ink · very little · mostly rule characters |
| charset (measured) | `ascii` `extended` | printable ASCII only · also box-drawing/block elements |
| coverage (measured) | `letters-only` | no digits; bigText substitutes a blank |
| style (named) | `script` `digital` `3d` `horror` `retro` `slanted` `banner` `outline` `decorative` | from the font's name |

`too-big-for-display` is a warning, not an exclusion: the screen is at most
144×48 cells, and a 20-row face that fits three characters across is still the
right answer for one word on a title card. The bake says so out loud when you
declare one.

### Opting in

```
glyph font add ansi-shadow small-slant
```

writes the names into manifest `fonts`, adds `fonts.gen.js` to `scripts`, and
bakes. `glyph font remove` undoes it, deleting `fonts.gen.js` when nothing is
left. `glyph bake` / `glyph dev` / `glyph pack` / `glyph run` all keep it
current, and `glyph pack` adds a credit line per declared face to manifest
`credits`.

```json
{ "fonts": ["ansi-shadow", "small-slant"],
  "scripts": ["glyphkit.js", "fonts.gen.js", "assets.gen.js"] }
```

```js
const TITLE = GK.bigText('ansi-shadow', 'GO');
```

A catalog face whose name collides with a core face (`shadow`, `banner`) wins
in that project; `glyph font add` warns when it happens.

### What is not in the catalog

Every font in the upstream collection that did not make it is listed in
`fonts/catalog.json` under `excluded`, with a reason:

| reason | why |
|---|---|
| `license` | the font's own notice restricts use or redistribution beyond the umbrella MIT licence |
| `charset` | the art needs characters the console's display face cannot draw (Braille, enclosed alphanumerics, geometric shapes) |
| `rtl` | the font prints right-to-left; `bigText` lays out left-to-right |
| `broken` | the file does not parse, or has no ink for some letters |

### Licensing

The collection is redistributed under figlet.js's MIT licence, and each
`.flf`'s own comment block — author, provenance, any grant — is kept verbatim
and reproduced in the header of `fonts.gen.js`, so the notice ships inside
every cartridge that draws with the face. `glyph font show` prints it.

**Adding a face by hand.** A face is authored (`{ height, spacing, glyphs: {
CHAR: [row, …] } }`, rows being a `#`/space mask) or derived (`{ from, scaleX,
fill, shadow }`). Add a key to `GLYPH_FONTS` and nothing else in the runtime
changes. The four core faces are original artwork under the DevKit's own
license; if you add one from elsewhere, put its license text in the file
header — `glyph pack` copies the file verbatim, so the notice travels.

### Fitting and smushing

A face declares how its letters pack together, and `bigText` obeys it:

| `layout` | what it does |
|---|---|
| `fixed` | butt the glyphs together, `spacing` blanks between (what the core faces do) |
| `kern` | slide the next glyph left until the two touch |
| `smush` | slide one column further and merge the touching sub-characters by the FIGfont rules in `smush` |

`hardblank` names the character a face uses for a blank that layout may not
close up; it prints as a space. `spacing` still applies in every mode — it is
the extra blank columns you asked for on top of the fit.

**No `.flf` parser ships.** The runtime carries only the layout.

---

## Fidelity

Nothing here reaches the renderer, so nothing here can change a frame the Scene
API conformance fixtures cover. The primitives are pure JS over the published
bridges.
