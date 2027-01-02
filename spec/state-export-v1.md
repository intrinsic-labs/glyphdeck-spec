# The cartridge state export — v1 (normative)

Status: **normative spec.** One typed reading (`cartridge.context()`) and one
typed moment (`events.emit(name, payload)`) are how a cartridge describes
itself to everything outside it.

There is one reading, and it has three readers:

| Reader | Reads |
|---|---|
| The droid | `objective`, `progress`, `scene` |
| Headless assertions (`glyph run --assert`) | `state`, plus event payloads |
| Telemetry | `scene` buckets time, `progress` orders it, `state` plots it |

A **reading** says what is true right now. An **event** says what just
happened. Both are the game describing itself — never the game asking for
something.

```js
const cartridge = {
  context() {
    return {
      objective: 'Reach the flag',
      progress: score,
      scene: 'Level 1',
      state: { lives: 3, coinsLeft: 11 },
    };
  },
};

events.emit('playerDied', { x: 12, y: 4, cause: 'walker' });
```

## `context()`

Optional. Polled at about **1 Hz** while the cartridge runs — on device, in the
studio emulator, and once per *simulated* second in `glyph run`. Every field is
optional; `{}` is a legal reading. Keep it cheap: read it off state the game
already has. No bookkeeping, no delta protocol, no callbacks.

| Field | Type | Meaning |
|---|---|---|
| `objective` | string \| null | The goal in the player's words. Null on menus and title screens — the droid then keeps its opinions to itself. Truncated at 120 characters. |
| `progress` | number | A counter that climbs. **Read as a diff, never as a value.** An increase is "getting somewhere"; a flat line long enough is a stall; a *drop* reads as a fresh run, which is what keeps a death streak visible across retries. Truncated toward zero. |
| `scene` | string \| null | A coarse where/when label — "Title", "Mission 3". Truncated at 120 characters. |
| `state` | object | The game's own vocabulary. Nothing interprets a key; the console only carries it. Empty is the normal, correct answer for most cartridges. |

`storage` is where a game puts things it wants *kept*. This is a status line,
not a save file.

## `events.emit(name, payload)`

`started`, `scored`, `playerDied` and `won` mean something to the console;
for 1.0 cartridges, every other name is the game talking, and is shown verbatim in the companion
bar. The payload is any JSON value, is never shown to the player, and is
optional on every event including the known four.

```js
events.emit('started');
events.emit('scored', 25);                              // shorthand for { points: 25 }
events.emit('playerDied', { x: 12, y: 4, cause: 'walker' });
events.emit('boss-phase-2', { phase: 2 });
```

`emit('scored', 25)` is shorthand for `emit('scored', { points: 25 })`. The
shorthand predates payloads and stays supported.

A death count is a number; a death with `{ x, y }` on it is a map. Emit the
payload even when nothing reads it yet — that is what puts it on the record for
the run that will.

## Limits

| Bound | Value |
|---|---|
| `state` keys | 32 |
| Nesting depth | 5 |
| Entries per object/array | 64 |
| Characters per string | 256 |
| Label length (`objective`, `scene`) | 120, truncated |

Anything outside JSON is outside the export: functions, `undefined`, cycles,
`NaN` and infinities are all rejected. Serialization happens **in JavaScript**
(`JSON.stringify`), which is where they get caught, and the resulting string is
the same artifact a headless runner dumps — one shape and one set of rules
wherever it is read.

Two failure rules, and they are the load-bearing part of the design:

1. **Nothing about describing yourself faults the game.** A `context()` that
   throws, or returns something cyclic or non-JSON, is skipped with a log line
   — not a READ ERROR screen. Same contract as the audio paths.
2. **A bad part is dropped, never the whole reading.** State that breaks a
   limit is dropped and the objective survives, because a droid that goes quiet
   over one extra key is the wrong failure. Labels truncate instead of dropping
   (a shortened objective still means something; half a record does not). Each
   distinct problem is logged once, not once a second.

## What the droid does with it

The droid's behavior is **entirely derived**. The cartridge reports a state; the
console diffs it and decides whether any of it is worth saying. That split is
deliberate — game developers should expose functionality, not implement a
companion — but it has a consequence worth knowing while you author:

> A cartridge whose `objective` never changes and whose `progress` never climbs
> produces a silent droid. That is not a bug in the console.

Eight situations come out of the reading, on the constants below. The console in
Studio's Simulator tab runs the same situation engine, so the droid there reacts
to them while you build. Studio has no separate readout of the values; check
them with `glyph run --assert`.

| Situation | Fires when |
|---|---|
| `firstLaunch` / `returningLaunch` | First ever launch; or the 5th and beyond |
| `objectiveChanged` | `objective` changes — never on the one the game opens with |
| `stalledOnObjective` | 180s with no progress **and** input in the last 20s |
| `breakthrough` | Progress after a stall or a death streak |
| `deathStreak` | 3 deaths with no progress between them |
| `quickDeath` | A death within 10s of a run starting |
| `flowState` | Scoring, no deaths, 180s in |
| `longSession` | 45 and 90 minutes of *played* time |

Unsolicited lines (stall, flow, long session) are paced at least 45s apart;
reactions to events are exempt, because those are answers rather than
interruptions. Pausing shifts every span forward, so a lunch break in the pause
menu never comes back as a stall.

## Asserting on it

`glyph run --assert` reads the export directly. `context` is the last reading
the run produced, the same "last one wins" rule `screen` has.

```sh
glyph run --frames 600 \
  --assert 'objective is Reach the flag' \
  --assert 'progress > 40' \
  --assert 'state.lives is 3' \
  --assert 'state.boss.phase is 2' \
  --assert 'events.playerDied.count < 3' \
  --assert 'events.playerDied.last.cause is walker'
```

| Subject | Kind | Is |
|---|---|---|
| `objective`, `scene` | text | The last reading's labels (`''` when null) |
| `progress` | number | The last reading's counter |
| `state` | text | The whole state as sorted-key JSON |
| `state.<path>` | value | One key: `state.lives`, `state.boss.phase`, `state.crew.0.name` (a number indexes an array) |
| `events.<name>` | lines | One line per emission of that name — its payload as JSON |
| `events.<name>.count` | number | How many times that name was emitted |
| `events.<name>.last[.<path>]` | value | The most recent payload of that name |
| `draw.<path>` | value | `scene.stats()` after the last draw — `draw.triangles.submitted`, `draw.nodes.culled`, `draw.lights.dropped` (scene-api-v1.md §Diagnostics). Absent for a 2D cartridge |

A `value` subject is typed by whatever the cartridge put there: `is` compares
numerically for a number and textually otherwise, `contains`/`matches` bite on
the string form, and a numeric predicate on a non-number fails with what was
actually there. A path the cartridge **never reported** fails every predicate
except `empty` — deliberately distinct from a reported `null`, because
`state.boss is null` passing for a game that has never heard of a boss would
make these assertions worse than useless.

Two names collide with the older list subjects, and the older ones win:
`events` is still the list of emitted names and `events.count` is still how
many there were, so a cartridge that emits an event named `count` asserts on it
as `events.count.last`.

## Checklist

- `objective` is null on every menu and non-null in every playable scene.
- `progress` climbs during play, and resetting it on a retry is correct.
- `state` carries what a test would otherwise have to read off the screen.
- Events carry the detail that makes them a map instead of a number.
- `context()` allocates nothing and computes nothing — it reads.

Core 1.1 reserves `droid.done` and `droid.blocked` as structured control
events in `droid-api-v2.md`; clients MUST NOT display them as raw text.
The legacy behavior above remains unchanged for 1.0 cartridges.
