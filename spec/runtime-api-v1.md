# Core runtime API — cartridge spec 1.0

This document is the **Core** of cartridge spec 1.0: the normative
cartridge-visible JavaScript contract every conformant client implements,
whatever profiles it claims. Versioning, the optional profiles (Scene3D,
Audio, Multiplayer), the pinned JavaScript language level and the manifest's
`spec` / `profiles` declaration are in `cartridge-spec-v1.md`; the
machine-readable list of every name below is `api.json`. A conforming runtime
provides the globals, lifecycle, frame order, coercions, return values,
clipping, and fault behavior below. Glyph mode
is the only active display mode. The optional `scene` surface still renders into
glyph cells and is specified separately in `scene-api-v1.md`.

All API objects supplied by the prelude are frozen. Unless a function below
states another result, it returns `undefined`. An uncaught exception during
script evaluation, a lifecycle call, an argument coercion, or JSON processing
faults the cartridge and stops its frame loop. Host-only names beginning with
`__` are implementation details and are not part of this API.

## Execution context and global surface

The runtime creates a fresh JavaScript context on cartridge insertion. It
evaluates the prelude, every file in `manifest.scripts` in order, and the main
script in one shared global lexical scope. Browser and module facilities are
not available: cartridge scripts do not use `import`, `export`, `require`, DOM
APIs, network APIs, or timers.

The browser emulator removes these non-device globals before cartridge code
runs: `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `setTimeout`,
`setInterval`, `clearTimeout`, `clearInterval`, `queueMicrotask`,
`requestAnimationFrame`, `cancelAnimationFrame`, `importScripts`, `indexedDB`,
`caches`, `crypto`, `performance`, `navigator`, `location`, `atob`, `btoa`,
`postMessage`, `close`, `Worker`, `BroadcastChannel`, `MessageChannel`,
`OffscreenCanvas`, `createImageBitmap`, `structuredClone`, and `reportError`.
Their values are `undefined`; this removal is compatibility enforcement, not a
security sandbox.

The core prelude exposes these frozen values:

- `screen`
- `hud`
- `input`
- `sound`
- `music`
- `storage`
- `events`
- `haptics`
- `droidDisplay`
- `console`
- `multiplayer`
- `multiplayerMatch`, the same object as `multiplayer.match`
- `COLORS`

`scene` is installed only for a cartridge that declares the `"scene3d"`
capability. The helper namespaces `GK`, `GK3`, `GKAudio`, `GLYPH_FONTS`,
`GKGrid`, `GKHud`, `GKDroid`, and `GKPlay` are not installed by the prelude; each exists
only when its corresponding vendored GlyphKit script is listed in
`manifest.scripts`. The `glyphkitDroid.js` helper is optional. Other contracts live in `sprite-map-api-v1.md`,
`glyphkit-primitives-v1.md`, `hud-format-v1.md`, and `scene-api-v1.md`.

Every prelude name above, `COLORS`, and every host name beginning with `__` is
reserved. A cartridge script must not redeclare a reserved name with `const`,
`let`, `var`, `function`, or `class`; a redeclaration faults during loading.
Most public prelude values are shared lexical bindings. `hud` is different: the
prelude installs it as an own `globalThis` property for compatibility with the
hardware-layer retrofit, but the same reserved-name rule applies.

Cartridge scripts are ECMAScript 2022 classic scripts and must be valid
strict-mode code that behaves the same under strict and sloppy evaluation.
Studio's single evaluation applies the prelude's strict-mode directive to
cartridge code, so code that depends on sloppy-mode semantics faults there.
The full language rules are in `cartridge-spec-v1.md` §Language.

## Cartridge lifecycle and frame loop

The main script must define a global `cartridge` object with these three
functions:

```js
const cartridge = {
  reset() {},
  update(dt) {},
  render() {},
};
```

If the object is absent or null, loading faults with
`Script must define a global \`cartridge\` object.` If any required member is
not a function, loading faults with
`cartridge.<name> is missing — reset, update and render are required.` The
runtime checks the members in `reset`, `update`, `render` order, so the first
missing member supplies `<name>`.

After a successful load, the host calls `cartridge.reset()` once. Music reads
return `null` during that reset because no frame transport snapshot is installed
yet. Each frame runs in this order: install the input and transport snapshots →
call `cartridge.onMusicLooped(id)` when a loop edge is due → wipe the screen
buffers when `eachFrame` is `"clear"` → call `cartridge.update(dt)` → call `cartridge.render()`. All lifecycle calls use
`cartridge` as `this`. A throw stops the sequence immediately, so a fault in
`onMusicLooped` prevents both `update` and `render`, and a fault in `update`
prevents `render`.

Both screen buffers begin filled with spaces (UTF-16 code unit 32), foreground
index 1, and background sentinel 255. The screen API is write-only.

What happens to the buffers between frames is the manifest's `eachFrame` choice
[DevKit 2.40.0] (`manifest-v1.md` §Each frame). Under `"clear"` the host does
what `screen.clear()` and `hud.clear()` would, once per frame before the first
`update`; a frame split into several updates is wiped once, and a paused or
suspended frame is not wiped. Under `"keep"`, or when the field is absent or
unreadable, both persist until the cartridge draws over or clears them.

`dt` is elapsed wall time in seconds, capped at `0.05`. The host targets 60
frames per second, skips early display ticks on high-refresh displays, and does
not send a second frame while one is in flight. A host that lets the player cap the frame rate low enough that one frame would exceed the `0.05` ceiling may run several `update` calls before one `render`, splitting the elapsed time evenly so each `dt` stays within it and installing the frame's input snapshot with `pressed` edges only before the first.
For one second after sending or receiving a realtime payload, a slow frame can
also use up to four such updates to preserve elapsed multiplayer time. A longer
stall discards excess time beyond 200 ms. Reliable-only games keep their usual timing.
Pausing or powering off sends no
`update` or `render` calls; resuming continues without another `reset`. Press
edges made while paused are discarded. A button that remains down when play
resumes is `held` but not `pressed`. When a browser tab hides the game
surface, the frame loop continues on neutral axes and buttons until input is
enabled again.

**Host policy:** Studio applies a 3 s frame watchdog. If a frame does not
return, Studio terminates the worker and faults the cartridge. A cartridge that
has not finished loading after 15 s is treated the same way. This is not a
device runtime guarantee; a native host may have no watchdog and hang instead.

Optional cartridge members are:

| member | host behavior |
|---|---|
| `hint()` | Called on a hint request. A result with string `observation` is returned to the host, with string `advice` or `''`; any other result means no observation. A thrown exception faults the cartridge. |
| `context()` | Read about once per second between frames. Serialization and validation follow `state-export-v1.md`; absence, a thrown exception, or unusable output produces no reading and never faults the cartridge. |
| `gameMenuLabel` | Read once after loading. A string contributes the cartridge menu label for that run; later changes are not observed. Any other value behaves as absent. |
| `controlLabels` | Read once after loading. An object naming what each input does, for the GAME CONTROLS page (`pause-options-v1.md`). Unknown inputs and non-string names are ignored; a getter that throws behaves as absent. |
| `pauseOptions` | A function, array, null, or absent declaration as specified by `pause-options-v1.md`. It is re-read when the pause menu opens; getter and serialization failures drop the cartridge rows and do not fault. |
| `onPauseOption(id, value)` | Called with the host-provided string id and validated pause value. Absence is ignored; throwing faults. |
| `onGameMenu()` | Called when the cartridge menu row is chosen. Absence is ignored; throwing faults. |
| `onBackground()` | Called when the host backgrounds the cartridge. Absence is ignored; throwing faults. |
| `onQuitToTitle()` | Called for quit-to-title. If absent, `reset()` is called instead. Throwing faults. |
| `onMusicLooped(id)` | Called once when the frame transport reports a higher completed-loop count for the playing score id. Absence is ignored; throwing faults. |

## `COLORS`

`COLORS` is a frozen name-to-index table. With the default 16-color mode it
contains:

| name | index | name | index |
|---|---:|---|---:|
| `black` | 0 | `white` | 1 |
| `gray` | 2 | `dimGray` | 3 |
| `red` | 4 | `orange` | 5 |
| `yellow` | 6 | `green` | 7 |
| `teal` | 8 | `blue` | 9 |
| `purple` | 10 | `pink` | 11 |
| `brightRed` | 12 | `brightGreen` | 13 |
| `brightYellow` | 14 | `brightBlue` | 15 |

When `manifest.colors` is `32`, it also contains:

| name | index | name | index |
|---|---:|---|---:|
| `ink` | 16 | `charcoal` | 17 |
| `slate` | 18 | `silver` | 19 |
| `maroon` | 20 | `amber` | 21 |
| `olive` | 22 | `forest` | 23 |
| `deepTeal` | 24 | `navy` | 25 |
| `violet` | 26 | `wine` | 27 |
| `brightOrange` | 28 | `brightTeal` | 29 |
| `brightPurple` | 30 | `brightPink` | 31 |

The drawing APIs accept a color name only when it is an own property of this
table. Inherited names such as `toString` are unknown. An
omitted foreground is index 1 (`white`); any other foreground value that does
not resolve to a table entry is also index 1. An omitted or unknown background
is 255, the console-default background sentinel. Consequently, an extended
name used in 16-color mode is unknown: it becomes white as a foreground and the
default sentinel as a background.

A valid `manifest.palette` contains exactly 32 `#rrggbb` strings and replaces
the rendered colors at indices 0–31. It does not rename or renumber `COLORS`,
and it does not by itself enable the extended names; `manifest.colors` still
controls whether names 16–31 exist. A malformed custom palette falls back as a
whole to the console palette and is rejected by packaging.

## `screen`

`screen` is a frozen row-major cell grid. Each cell contains a UTF-16 code unit,
a foreground palette byte, and a background palette byte. `(0, 0)` is the
top-left cell.

### `screen.width` and `screen.height`

For fixed cartridges these are integer dimensions resolved by the host at
insertion. For scalable and Core 1.1 device cartridges they are live: a player
can change the screen's shape while the game runs, so read them where you draw.
A scalable scene is finer than the authored grid, and wider or taller on a
screen that is; see [Display class](manifest-v1.md#display-class-display).

### `screen.clear(ch?, color?)`

Fills every cell. `ch` is converted with `String` when supplied; its first
UTF-16 code unit is used, and an omitted or empty string becomes a space
(`32`). `color` follows the foreground lookup above. Every background is reset
to 255 regardless of either argument.

### `screen.set(x, y, ch, color?, bg?)`

Converts `x` and `y` with JavaScript's signed 32-bit `| 0` operation. Fractional
values truncate toward zero; non-finite values become zero; values outside the
signed 32-bit range wrap. If the resulting cell is outside the grid, the call
does nothing after coordinate conversion and returns normally.

For an in-bounds cell, `ch` is converted with `String`; the first UTF-16 code
unit is stored, or a space for the empty string. `color` and `bg` use the color
rules above.

### `screen.write(x, y, text, color?, bg?)`

Converts `text` with `String` and writes its UTF-16 code units left-to-right on
one row. `x` and `y` use `| 0`. A row above or below the grid is ignored;
characters left or right of the grid are clipped individually, so the visible
part of a run is still written. Newline has no special meaning here.

### `screen.writeLines(x, y, text, color?, bg?)`

Converts `text` with `String`, splits it on LF (`\n`), and writes each part as a
separate run. `x` is converted by each run with `| 0`; the starting `y` is
converted with `| 0` and each following line increments it by one. Each row and
each character clips as described for `screen.write`.

### `screen.blit(x, y, width, height, charCodes, fg, bg?)`

Copies a `width × height` rectangle of glyphs into `screen` starting at `(x, y)`
from flat typed arrays or array-likes (`charCodes`, `fg`, optional `bg`).
Out-of-bounds cells clip silently. Entries with `charCodes[i] === 0` are skipped
as transparent. Palette indices in `fg` and `bg` are clamped/validated against
the active palette (`0..15` or `0..31`; invalid `fg` defaults to `1`, invalid or
omitted `bg` uses `255` = console default). Works on both CPU and GPU scene
surfaces.

## `hud`

`hud` is a frozen, transparent glyph overlay composited over `screen`.
For fixed cartridges its grid is 72×24. Its buffer follows `eachFrame`, like the
screen's.
For scalable cartridges it starts at 72×24, grows with the player's screen, and
is cleared when that changes [DevKit 2.36.0], so draw it every frame. Core 1.1
device cartridges use an independently resolved readable grid and clear on resize,
as specified in [Device display](device-display-v1.md).

- For fixed cartridges `hud.width` is `72` and `hud.height` is `24`; for scalable ones, at least that.
- `hud.clear()` fills spaces, foreground 1, and background 255.
- `hud.set(x, y, ch, color?, bg?)`
- `hud.write(x, y, text, color?, bg?)`
- `hud.writeLines(x, y, text, color?, bg?)`
- Device-only `hud.fromScreen(x, y)` maps a game cell center through glass into HUD cells.
- Device-only `hud.flash(color, thickness=0)` draws a full-glass fill or HUD-cell border for the current HUD frame. `hud.clear()` clears it. See [Device display](device-display-v1.md).

The shared drawing methods have the same string coercion, signed-32-bit coordinate
coercion, clipping, color lookup, and return values as their `screen`
counterparts. `hud.clear` takes no meaningful arguments.

## `input`

The host installs one input snapshot before `update` on each frame. All input
methods read that snapshot synchronously:

```js
input.stickX()     // number, -1..1
input.stickY()     // number, -1..1
input.leftPadX()   // number, -1..1
input.leftPadY()   // number, -1..1
input.rightPadX()  // number, -1..1
input.rightPadY()  // number, -1..1
input.mouseX()     // number, CSS px this frame, unbounded
input.mouseY()     // number, CSS px this frame, unbounded
input.mousePadX()  // number, -1..1
input.mousePadY()  // number, -1..1
input.mouseAim()   // boolean
input.pressed(button) // boolean
input.held(button)    // boolean
input.controls()      // 'touch' | 'gamepad' | 'keyboard'
```

Positive x is right and positive y is up. `stick` is the runtime's movement
axis: a non-zero D-pad/stick vector wins as a whole; otherwise the raw left-pad
vector is folded into `stick`. Digital diagonals are normalized to unit length.
The raw `leftPad` values remain available separately and must not be added to
`stick` a second time. When multiple host input sources are active, buttons are
ORed and the first source with a non-zero axis vector supplies that whole
vector. Standard-mapping gamepad axes use a per-axis dead zone of `0.1`; values
with absolute magnitude below it become zero.

The cartridge-visible buttons are `a`, `b`, `x`, `y`, `l1`, `l2`, `r1`, and
`r2`. `pressed(button)` converts `button` with `String` and is true for a
down-edge accumulated since the previous frame; the same edge is reported on
one frame only. `held(button)` performs the same conversion and is true while
the button remains down. Any other name returns false. Browser gamepads
are polled, so a press and release entirely between polls can be missed; event
sources such as the keyboard and touch controls latch their edges.

`input.mouseX()` and `input.mouseY()` **[ADDED in DevKit 2.32.0]** are how far a
captured mouse moved since the previous frame: a displacement, not a level, so
it must not be multiplied by `dt`. It is never dead-zoned, clamped or carried
over; one pixel reads as 1. Without a captured mouse both are 0. When a host
runs several updates for one rendered frame, the first sees the whole movement
and the rest see 0.

The host also restates that movement as a deflection, for a cartridge that
treats the view as a pad and integrates it over `dt`. `input.mousePadX()` and
`input.mousePadY()` **[ADDED in DevKit 2.32.0]** are in exact proportion: one
pixel in a frame is 1/24. Movement past full deflection carries over to later
frames, up to three frames' worth. `rightPadX/Y` carries the same movement for
cartridges that predate these, but a browser host holds it back until it is
worth 0.2, clear of their dead zone. `input.mouseAim()` is true when the frame's
right-pad vector is that restatement (or centred while the mouse moved); when a
stick or finger has the pad instead, it is false and `mousePadX/Y` are 0. Read
`mouseX/Y`, or `mousePadX/Y`, or the right pad: never two of them, and never a
mouse through a dead zone. Feature-detect all five, because an older host lacks
the methods. `GKInput.firstPerson` and `GKPlay.input.rightPad` do all of this.

`input.controls()` is a function, not a label object. It reports the connected
hardware as `gamepad` when a readable standard-mapping controller is connected,
`keyboard` when a browser player was last seen at a keyboard or mouse **[ADDED in
DevKit 2.35.0]**, and `touch` otherwise, including headless input. Treat a value
you don't know as `touch`. It is for labels
only and may change during a run.

## `sound`

### `sound.play(name, mix?)`

Converts `name` with `String`. The recognized names are `menuTick`, `confirm`,
`back`, `denied`, `jump`, `shoot`, `hit`, `explosion`, `pickup`, `powerUp`,
`fanfare`, and `gameOver`. A recognized sound is queued and the call returns
immediately. An unknown name does not fault or play; it logs
`[console] unknown sound '<name>'`.

`mix` **[ADDED in DevKit 2.32.0]** is `{ gain, pan }`: `gain` scales the volume,
0…1 (default 1), and `pan` places it, −1 left to 1 right (default 0). Values
outside the range are clamped, and one that is not finite takes its default. A
host that implements it reports `sound.play.length` greater than 1; an older one
ignores the argument and plays the sound flat. `GKAudio.playAt` is the helper.

### Recorded sound: `sound.start`, `set`, `stop`, `load` **[ADDED in DevKit 2.33.0]**

Plays the cartridge's own `.mp3` and `.wav` files (`asset-formats-v1.md`
§Recorded sound). Feature-detect with `typeof sound.start === 'function'`;
`GKAudio.start` and `GKAudio.sfx` do, and are how a game should call this.

- `sound.start(file, { gain, pan, rate, loop }?)` returns a voice: a positive
  integer, or 0 when nothing will sound. `file` is a path inside the cartridge,
  `assets/audio/<name>.mp3` or `.wav`; anything else logs once and returns 0.
- `sound.set(voice, { gain, pan, rate }, seconds?)` changes a voice. `gain` and
  `pan` move over `seconds`, `rate` at once.
- `sound.stop(voice, seconds?)` fades it out over `seconds`.
- `sound.load(file)` fetches and decodes ahead of the first play.

`gain` is 0…1 (default 1), `pan` −1…1 (0), `rate` 0.25…4 (1; it changes pitch as
well as speed) and `seconds` 0…30 (0). Values outside are clamped; one that is
not a finite number takes its default. A voice that has ended ignores `set` and
`stop`. None of these fault.

The host obeys these rules:

- A frame may give 64 orders, and more are dropped, except stops. Several
  changes to one voice in one frame count once.
- 24 voices sound at once. One more ends the oldest that is not a loop, or is
  itself dropped when all 24 loop.
- A sound asked for before it has loaded plays from its beginning when it is
  ready within a second. Later than that it joins where it would have been, or
  is dropped if it would have finished.
- Pausing the console holds every voice, and resuming continues it from there.
  While paused, a one-shot is dropped and a loop waits. Before the player's first
  press lets a browser make sound, both wait, and a one-shot then follows the
  rule above for a sound that is late.
- Recorded sound follows the player's effects volume and mute. Ejecting ends it.

There is no "finished" event. Length comes from the baked index, so a game
behaves the same for a player who cannot hear it.

### Generated sound: `sound.reserveClip`, `sound.createStream`

Generates PCM sound at runtime without putting cartridge JavaScript on the audio
thread:

- `sound.reserveClip(pcm, { sampleRate?, channels? }?)` transfers a `Float32Array`
  (or numeric array) of interleaved samples (`[-1, 1]`, non-finite values zeroed)
  to the host, charged against the sound budget, and returns a pollable handle
  `{ id, clipId, status, error, play(opts?), free() }`. When `status === 'ready'`,
  `handle.play()` starts a voice on the standard clip mixer; `handle.free()`
  removes the registration and cached copy immediately; playing/fading voices
  retain their buffers until finished. Generated clips pin decoded space and
  new registrations fail when pins plus active voices exhaust that budget.
- `sound.createStream({ sampleRate?, channels?, bufferMs? }?)` opens a continuous
  host-owned `AudioWorklet` ring buffer (falling back to double-buffered
  `AudioBufferSourceNode` scheduling when worklets are unavailable) and returns
  `{ id, sampleRate, channels, status, bufferedMs, underruns, error, write(pcm), attach(worker), setGain(gain), close() }`.
  Calling `stream.attach(worker)` connects a direct `MessagePort` from a compute
  worker to the audio ring buffer so streaming sound never stalls on the 60 fps
  game loop. The requested sample rate is a hint: after `status === 'open'`,
  `sampleRate` is the actual AudioContext rate, also provided to the attached
  producer. Synthesize at that negotiated rate. Non-PCM messages and byte
  buffers not aligned to complete Float32 samples are ignored without throwing
  on the page or audio thread. Until open, `write()` and
  `attach()` return false. `write()` returning true means the message was
  submitted; overflow drops newest samples/chunks on both backends, bounded by
  `bufferMs` capacity. Attached producers must honor refill credits. Pause
  preserves requested per-stream gain; resume restores it. Closing sends an
  explicit processor shutdown, closes its attached port, stops refill requests
  and ends processing. Custom title transitions invalidate generated resources.

## `music`

`music` is installed on every client. Synthesizing what it plays is the
**Audio** profile. A client without Audio accepts every call below, does the
same argument and JSON processing, and plays nothing. Its `music.position()`
and `music.playing()` return `null`, and it never calls
`cartridge.onMusicLooped` (`cartridge-spec-v1.md` §Core and profiles).

### `music.play(score)`

Validates `score` against `music-v2.md`. A valid score is JSON-cloned and queued
for playback. A malformed score is ignored and logs
`[console] music.play: malformed score (<problem>)`. Replaying an id restarts
that score. JSON processing or property access that throws faults the
cartridge.

### `music.stop()`

Stops the current score.

### `music.position()`

Reads the previous frame's host transport snapshot. It returns `null` during
`reset` and whenever that snapshot says nothing is playing. Otherwise it returns
a fresh JSON-decoded `{ id, seconds, loopSeconds, loop }` object. `seconds` is
position inside the loop; `loop` is the completed-wrap count.

### `music.playing()`

Reads the same previous-frame snapshot as `music.position()` and returns its
score id as a string, or `null`. It returns `null` during `reset`.

## `storage`

Storage is synchronous, persistent, and isolated by cartridge id. Keys are
converted with `String`. The storage namespace is encoded as
`glyphdeck.js.<cartridge-id>.<key>` without escaping the id. Ids follow the
[manifest rule](manifest-v1.md#fields), which has no dots, so one cartridge's
prefix cannot overlap another's.

### `storage.get(key)`

Returns `null` when the key is absent. Otherwise it returns `JSON.parse` of the
stored string, preserving the JSON value's shape. Invalid stored JSON faults.

### `storage.set(key, value)`

Stores `JSON.stringify(value)` in the in-memory snapshot immediately and queues
the same string for persistence. Cycles, `BigInt`, or another stringify failure
throw and fault the cartridge.

**Provisional:** a top-level `undefined`, function, or symbol stringifies to
`undefined`, not JSON. The call appears missing to `storage.get`
immediately but may persist the literal string `undefined`, which faults when
read after a reload. Do not store values that do not produce a JSON string.

### `storage.remove(key)`

Removes the key immediately and queues removal from persistent storage. Removing
an absent key succeeds.

## `saves`

Host-owned, quota-controlled, transactional binary save area for generated
worlds and larger binary state, separate from `storage` and isolated per
cartridge (and per guest scope). Writes stage into a pending transaction and
never overwrite the last good checkpoint until `saves.checkpoint()` commits
atomically. Prefer saving a world seed plus player changes when that can
recreate the world, and raw generated output when it cannot.

### `saves.stat()`

Returns a frozen `{ usedBytes, quotaBytes, checkpointId, keys, persistence }` snapshot of the
last committed checkpoint. `persistence` is `opening` until first use, then
`durable`, `unavailable`, or `error`. Storage opens lazily; `load()` always waits
for initialization. An opening snapshot's empty keys do not mean no save exists.

### `saves.list(prefix?)`

Returns a sorted array of committed binary save keys, optionally filtered by
`prefix`.

### `saves.load(key)`

Starts an asynchronous read of `key` (reading the staged write if present in the
current transaction, otherwise the last good checkpoint) and returns a pollable
handle `{ id, key, status, bytes, error, take(), cancel() }`.

### `saves.write(key, bytes)`

Stages an `ArrayBuffer` or typed array into the pending checkpoint transaction
and returns a pollable handle `{ id, key, status, bytes, error, cancel() }`.
Refuses cleanly with an error when the projected total exceeds `quotaBytes`.

### `saves.remove(key)`

Stages removal of `key` in the pending checkpoint transaction.

### `saves.checkpoint()`

Atomically commits all staged writes and removals as the next good checkpoint
and returns a pollable handle `{ id, status, checkpointId, error }`.

All operations for a store execute in request order. Provisional bounds are
512 committed/projected keys, 1,024 staged mutations per transaction, 128 KiB
per manifest slot, and three times the logical quota in physical blob bytes
(two recoverable generations plus staging). Queued input bytes are also
bounded by the logical quota. Empty keys consume key/file-count capacity even
when their byte cost is zero. `__proto__`, `constructor` and `prototype` are
ordinary own save keys and participate in the same quota and key count.
Initialization, discard and normal close sweep unreferenced blobs under the
writer lease while retaining every blob named by either readable manifest.
A runtime fault revokes publication and closes the store.

All operations for a store execute in request order. A `ready` checkpoint is
durable: reopening after a crash reads that generation or a later one. Hosts
alternate two validated, versioned manifests and use unique immutable blobs;
cleanup retains blobs referenced by either readable slot. Only one store per
scope may publish, under a lifetime ownership lease.

The Player gives all guest scopes one provisional 128 MiB accounted-file budget
on this device, including manifests, both retained generations and staged/orphan
blobs. Writes reserve capacity under a shared cross-tab storage lock before I/O.
The least recently played closed guests are evicted first, including their text
saves. Player Settings can explicitly clear a closed scope, removing text and
the entire binary directory; failed deletion is reported. These are local
runtime saves, separate from account/cloud data. The current guest, loaders (including local data verification), other tabs'
open games and outstanding binary writer leases are protected. If protected data
leaves no capacity, writing fails explicitly. Without safe cross-tab locks,
automatic eviction and durable binary writing are unavailable. The starting cap
allows a full staged world while keeping an origin's disk use bounded and leaves
space for first-party progress and offline data; it has not been phone-profiled.
 Save directory names use
one injective encoding for reads, writes, listing and deletion; guest scopes
containing colons cannot alias underscore or escape-like names. Losing ownership refuses
publication. Without durable storage or safe exclusive ownership, checkpoint
ends in `error`, never `ready`.

A load ends in `ready`, `missing` (only an absent key), `error` (unreadable
storage, corrupt checkpoints, unavailable persistence), or `cancelled`. Never
treat `error` as a new world. Writes and checkpoints end in `ready` or `error`;
write cancellation excludes that mutation from subsequent checkpoints. Reset
invalidates outstanding handles and discards that run's uncommitted transaction
in request order. Quit hooks run before that boundary; accepted checkpoints are
drained before eject or a saved acknowledgement. Storage I/O has a bounded
three-second timeout; the entire drain/close also has one three-second deadline,
including queued work; failure settles handles with an error. A timed-out writer
keeps its exclusive lease until actual I/O settles, preventing a late publisher
from racing a new owner.

## `events`

### `events.emit(name, payload?)`

Converts `name` with `String`. `payload` is serialized with `JSON.stringify`;
an omitted, null, or top-level non-JSON value becomes `null`. A cycle or other
stringify exception is caught, logged as
`events.emit('<name>'): not serializable (<error>) — dropped`, and replaced by
`null`, so the event still arrives and the cartridge does not fault.

The serialized payload is then checked against the JSON value limits in
`state-export-v1.md`. A payload outside those limits is replaced by `null` and
logs `[console] events.emit('<name>'): payload dropped`; the event still
arrives. The recognized semantic names are `started`, `scored`, `playerDied`,
and `won`; any other string is delivered as a custom event.

## `haptics`

### `haptics.rumble(intensity, duration?)`

Applies unary numeric conversion to both arguments. A falsy converted
`intensity` becomes `0`; a falsy converted `duration` becomes `0.1`, so an
explicit duration of zero takes the default. In Studio the bridge
accepts the call as a silent no-op and does not expose the converted values.
An exception during numeric conversion faults.

**Provisional:** because Studio has no haptic output, its bridge does not
observably clamp values or distinguish a requested zero duration from the
default. Cartridges should pass finite intensity and duration values in the
published 0–1 range and must not depend on out-of-range handling.

## `droidDisplay` **[ADDED in DevKit 2.34.0]**

The console's droid has a small display of two lines, always in view. A game
MAY put its instruments there, so the screen itself stays clear. The droid
goes on talking on the line the game leaves it, and its lights go on reacting
to `events.emit`.

Clients that predate this global don't have it. Test for it with
`typeof droidDisplay !== 'undefined'` and draw the same gauges on `hud` when it
is missing. `glyph run` has no droid, so gauges sent there are not in its frames.

### `droidDisplay.show(gauges, line?)`

`gauges` is an array of one or two `{label, value, text?, alarm?}`. `label` is
cut to 10 characters and `text` to 6. `value` is clamped to 0–1, rounded to
hundredths, and drawn as a bar. `alarm: true` draws that gauge in red. `text`
is a reading after the bar, shown only when a gauge has a line to itself.
A gauge without a label or a finite value is left out, and further gauges are
ignored. With nothing left to show, the call is the same as `clear()`.

`line` is the line the game takes:

| `line` | The game | The droid |
|---|---|---|
| `"bottom"` (default) | both gauges, side by side on the bottom line | talks on the top line |
| `"top"` | both gauges, side by side on the top line | talks on the bottom line |
| `"both"` | one gauge to a line | takes both lines while it speaks, then gives them back |

Tapping the droid's face, or a question it is asking the player, gives the
droid both lines until it has finished. The console decides that; the game
keeps calling `show`. Call it as often as every frame: only a change is sent.

### `droidDisplay.clear()`

Gives both lines back to the droid. Call it on menus and when a run ends.

## `console`

### `console.log(...args)`

Converts each argument with `String`, joins the results with one ASCII space,
and emits one host log line. With no arguments it logs an empty string. A
throwing string conversion faults. The cartridge console exposes no other
methods.

## `multiplayer`

`multiplayer` is always a frozen global, but every call is capability-gated.
A working transport is the **Multiplayer** profile. A client without it never
runs a cartridge declaring the capability, so on such a client every call
takes the undeclared path below. If
the manifest omits `"multiplayer"`, calling a method throws and faults. The
fault message contains:

```text
multiplayer.<method>: this cartridge did not declare the "multiplayer" capability in its manifest
```

For match methods, `<method>` is `match.start`, `match.status`, `match.take`, or
`match.cancel`. With the capability declared, Studio supplies the WebSocket
relay implementation described by `multiplayer-wire-v1.md`.

The read methods expose the worker mirror produced from the last multiplayer
frame snapshot. `poll()` and `match.take()` also drain their mirrored values,
so a second call before another frame returns an empty array or `null`.
`multiplayer.stop()`, `multiplayer.match.cancel()`, and an idle
`multiplayer.setName()` are the exceptions: they update their affected mirror
fields immediately as described below.

### `multiplayer.setName(name)`

Converts `name` with `String` and requests a local display-name change. The
local mirror changes only while idle. The transport sanitizes control
whitespace by replacing CR, LF, and TAB with spaces, trims, limits the result
to 24 characters, and retains the existing name when the result is empty. Other
control characters are not replaced by this sanitization step. While idle, the
local status mirror reflects the sanitized name immediately.

### `multiplayer.host()`

Stops any prior transport state and begins hosting a session.

### `multiplayer.browse(mode?)`

Pass `'nearby'` for a list first or `'code'` to capture ABXY immediately on a public connection.
While browsing, status includes `supportsCodes` and, during capture, `codeEntry`. Public hosts see `code`.

Stops any prior transport state and begins browsing sessions for the same
cartridge id.

### `multiplayer.join(sessionId)`

Converts `sessionId` with `String`. The transport trims it; an empty result
enters failed state with `Invalid session id`.

### `multiplayer.stop()`

Closes hosting, browsing, or a joined session and synchronously clears the
mirrored inbox, discovered sessions, peers, match-ready value, and match state.

### `multiplayer.status()`

The initial status is
`{ role: 'none', phase: 'idle', localID: '', localName: 'PLAYER', error: null }`.
All transport-driven changes arrive on a later frame.

Returns a fresh JSON-decoded object
`{ role, phase, localID, localName, error }`. Roles are `none`, `host`, and
`client`; phases are `idle`, `browsing`, `hosting`, `connecting`, `connected`,
and `failed`. Connection and protocol failures enter `failed` with a string
`error`; they do not fault the cartridge.

### `multiplayer.sessions()`

Returns a fresh JSON-decoded array of discovered `{ id, name }` sessions.

### `multiplayer.peers()`

Returns a fresh JSON-decoded array of connected `{ id, name, isLocal }` peers.

### `multiplayer.stats()`

Returns a frozen snapshot of connection counters, route and timing. See `multiplayer-wire-v1.md` for units.

### `multiplayer.broadcast(payload, options?)`

Same recipients and delivery options as send.

### `multiplayer.send(payload, options?)`

Delivery defaults to reliable and ordered. Use `{ realtime: true, stream: 'world' }` for replaceable state.

Serializes `payload` with `JSON.stringify`. A serialization exception faults.
A top-level value that stringifies to `undefined` is silently ignored. Valid
JSON is sent only while hosting or connected; size, structure, rate, and inbox
limits from `multiplayer-wire-v1.md` silently drop invalid or excess traffic.

### `multiplayer.poll()`

Returns a fresh JSON-decoded array of queued `{ from, payload }` messages and
drains them. With no messages it returns `[]`.

## `multiplayerMatch` and `multiplayer.match`

These names refer to the same frozen object.

### `multiplayer.match.start(config)`

Serializes `config` with `JSON.stringify` and asks the host to synchronize it to
the connected roster. It is host-only at the transport layer: a non-host call
does not throw, but sets match status to `failed` with
`Only the host can start a match`. A serialization exception faults; a
top-level value that stringifies to `undefined` is silently ignored.

### `multiplayer.match.status()`

Returns a fresh JSON-decoded
`{ phase, acknowledged, total, error }`. Match phases are `idle`, `preparing`,
`committing`, `ready`, and `failed`. The initial match status is
`{ phase: 'idle', acknowledged: 0, total: 0, error: null }`; later reads use the
last multiplayer frame snapshot except for the immediate cancel reset described
above. Initially `sessions()` and `peers()` return `[]`, `poll()` returns `[]`,
and `take()` returns `null`.

### `multiplayer.match.take()`

Returns the synchronized JSON-decoded config once on each device, then clears
it and returns `null` until another config becomes ready.

### `multiplayer.match.cancel()`

Cancels the active launch without closing the multiplayer session and resets
the mirrored match state to idle.

**Provisional:** the top-level `multiplayerMatch` alias is reachable because the
prelude's shared lexical scope exposes the object used to build
`multiplayer.match`. Cartridge code should use `multiplayer.match`; runtimes
must retain the alias for v1 conformance until a later spec explicitly removes
it.

## `files`

Packaged binary data files placed under `assets/data/` (excluding `*.data.json`,
which bakes into `assets.gen.js`). Binary data stays out of evaluated script
code and can be read whole or by byte slice on demand. Local bundles must
store these entries uncompressed (`glyph pack` already does); compressed data
is refused at opening, so slice memory cannot exceed the resolved window
because of hidden inflation. Before local guest code or save-scope selection,
the loader verifies every data entry in bounded 64 KiB chunks against its ZIP
CRC and computes actual-content SHA-256 chunk digests. Data-bearing large
bundles use a v3 content identity; unverified directory checksums cannot name
their save scope. Legacy and sound-only v2 identities remain unchanged. Duplicate names in
`manifest.scripts` (including `main`) or `manifest.workers` are refused before
code fetching/extraction; a file may serve each role once.

Catalog binary reads use immutable release-keyed OPFS slices when available.
Completed reads populate those slices; offline reads can compose overlapping
cached ranges from the same release. A release is offline-ready only when its
scripts, workers and every declared data file are fully covered. Uncached data
fails explicitly offline. Ranged network responses undergo the same deployment
release check as scripts. Hosts inspect status/headers before buffering, require
the exact resolved window and known total size, and bound streamed bodies to the
requested length. A server ignoring Range is refused (`range-required`) unless
the request covers the entire file; a small read never materializes a large
full-file response.

### `files.stat(path)`

Returns a frozen `{ bytes }` object when `path` is a packaged binary data file,
or `null` when it is absent.

### `files.list(prefix?)`

Returns a sorted array of packaged binary data paths, optionally filtered by
`prefix`.

### `files.request(path, options?)`

Starts an asynchronous read of `path` (optional `{ offset, length }` byte slice)
and returns a pollable handle `{ id, path, status, bytes, error, take(), cancel() }`.
`status` starts as `'pending'` and moves to `'ready'`, `'error'`, or
`'cancelled'`. Calling `take()` once returns the `ArrayBuffer` and transfers
ownership to the cartridge; subsequent calls return `null`.

## `compute`

Long-running WebGPU compute and CPU + WebAssembly (+ SIMD) work off the 60 fps
game thread, without tripping the frame hang watchdog. `compute` is always a
frozen global, gated by the **Compute** profile (`"capabilities": ["compute"]`).
Calling `compute.spawn()` without declaring `"compute"` throws and faults.

Direct WebGPU access (`gpu`) is provided **only inside `compute.spawn()`
workers**, never in the cartridge's main frame worker. The main worker runs
synchronous 60 fps `update(dt)` / `render()` ticks under a 3-second hang
watchdog; keeping async WebGPU pipelines, submissions, and readbacks in
background compute workers ensures rendering and input stay deterministic and
responsive.

### `compute.capabilities()`

Returns a frozen capability descriptor
`{ workers, wasm, wasmSimd, webgpu, backends, memoryBudgetBytes }`. When
`"compute"` is not declared, `workers` is `0`, `webgpu` is `false`, and
`backends` is `[]`. `webgpu` reports whether the browser exposes `navigator.gpu`
(note: an adapter may still be unavailable on a device until
`gpu.requestAdapter()` resolves).

### `compute.budget()`

Returns a read-only runtime memory snapshot `{ provisional, measured, declared }`
that keeps host-measured memory (`measured`: weights, scratch, scene, sound,
staging, workers) strictly separate from cartridge-declared GPU compute buffers
(`declared.gpuCompute`, set by `game.declareGpuMemory(bytes)`). Because browsers
do not expose external GPU buffer usage, declared GPU bytes are never mixed into
measured totals.

### `compute.spawn(script)`

Spawns a sandboxed background worker running a script listed in
`manifest.workers` and returns a handle
`{ id, script, status, backend, error, errorKind, queueDepth, submit(payload, transferables?), cancel(jobId), poll(maxItems?), terminate() }`.

Inside a compute worker, `files.stat()`, `files.list()`, `files.read()`,
`game.onJob()`, `game.reply()`, `game.progress()`, `game.error()`,
`game.pace()`, `game.pacing()`, `game.declareGpuMemory(bytes)`, `game.gpu`,
`audio.onAttach()`, `console.log()`, and `gpu` (the browser's own `GPU` object,
captured before non-device globals are removed, or `null` when unavailable) are
provided. Network, storage, nested worker, and DOM globals remain stripped.

`game.pacing()` returns `{ pace, headroomMs, lastFrameMs, targetFrameMs, missedRecent }`
so a worker can yield or shrink work when recent frames left little headroom.
`game.gpu` offers optional helpers alongside raw `gpu`:
`submitSmall(device, commandBuffers, opts?)` (submits small batches with yields
and reports submission duration to the console's performance record),
`trackWork(promise, opts?)` (arms the host GPU watchdog),
`watchDevice(device, onLost?)` (reports `gpu-device-lost`, `gpu-out-of-memory`,
and `gpu-validation-error` cleanly), and `reportError(kind, message, jobId?)`.

If a tracked GPU submission does not finish within its watchdog window, the host
terminates only that compute worker, keeps the game running and console drawing
intact, and delivers `errorKind: 'gpu-timeout'` to the cartridge.

## `scene`

`scene` is not a prelude object, and it is not Core: it is the **Scene3D**
profile. The runtime installs it only when `manifest.capabilities` contains
`"scene3d"`; otherwise `scene` is undefined.
Its complete glyph-rasterized API, argument rules, budgets, return values, and
fault behavior are normative in `scene-api-v1.md`.

## `cartridge.droid` (Core 1.1)

Core 1.1 adds the cartridge-owned `droid` member, specified completely in
`droid-api-v2.md`. It declares assets, regions, puzzles, tools, `read()` and
core effect adapters. The separate frozen global `droid` exposes `assist` and `ask`. Core 1.0 lifecycle and
state-export behavior remain unchanged. A runtime MUST NOT claim Core 1.1
until it implements the Droid API, including text-only actions and timing.

## Device viewport (Core 1.1)

For `display: "device"`, `screen.viewport()` returns a frozen snapshot,
`screen` and `hud` dimensions are live getters, and
`cartridge.onViewportChanged(viewport)` runs before update after a resize.
[Device display](device-display-v1.md) specifies safe cells, revision,
coalescing, retained scenes, suspension and reset ordering. On a console that
fills the screen, scalable cartridges get the same live dimensions, `viewport()`
and callback [DevKit 2.36.0]; feature-detect `screen.viewport`. Fixed cartridges
retain the 1.0 behavior described above.
