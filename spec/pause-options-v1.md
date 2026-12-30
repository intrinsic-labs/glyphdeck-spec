# Cartridge pause-menu options — v1 (normative)

**[ADDED — DevKit version deliberately unstamped; see §Versioning]**

The console's pause menu is console chrome. Before this, a cartridge's only
purchase on it was `gameMenuLabel`: one row, whose label the game chose, that
opened a screen the game drew itself. Anything a player might want to change
mid-run — a shading variant, an aim-assist level, an invert-Y flag — had to be
either a whole second menu or nothing.

This is the other half. A cartridge **declares** rows as data; the console
renders them in its own idiom and drives them with its own input, and calls
back the instant a value changes. A game's row is built from the same
label / value / tone / note the console's own EFFECTS row is built from, so it
does not read as a guest.

Two consequences worth stating up front:

- **You do not draw.** There is no cursor to move, no frame to paint, no
  layout to get right at two grid sizes. You describe; the console draws.
- **You own the value.** The console re-reads your whole declaration every time
  the menu opens, so the row always shows *your* current answer. The console
  never becomes a second, staler source of truth.

## Declaring

Add `pauseOptions` to the cartridge object — a function (called on every
pause) or a plain array (fixed for the life of the cartridge). Add
`onPauseOption` to hear about changes.

```js
const cartridge = {
  reset() { this.ramp = 1; },
  update(dt) {},
  render() {},

  pauseOptions() {
    return [
      { id: 'ramp', label: 'Glyph ramp', note: 'luminance ramp',
        choices: ['CLASSIC', 'SOFT', 'HARSH'], value: this.ramp },
    ];
  },

  onPauseOption(id, value) {
    if (id === 'ramp') {
      this.ramp = value;              // value is the new index
      scene.lighting({ ramp: RAMPS[value] });
    }
  },
};
```

That is the whole API. `pauseOptions` returning a function's worth of freshly
built objects on every pause is fine — it is called once per pause, not per
frame.

## The three kinds

| kind | declare | shows as | `value` in the callback |
|---|---|---|---|
| `choice` | `choices: [...]`, `value: index` | `[SOFT]` | the new index (number) |
| `toggle` | `value: true \| false` | `[ ON ]` / `[ OFF]` | the new flag (boolean) |
| `action` | neither | `[  A: GO  ]` | `null` |

`kind` may be given explicitly (`kind: 'choice' \| 'toggle' \| 'action'`) and
wins when present. Omitted, it is **inferred**: a `choices` array means a
choice, a boolean `value` means a toggle, anything else is an action. That is
what keeps the common declaration to one line.

### Fields

| field | required | what |
|---|---|---|
| `id` | yes | the token handed back to `onPauseOption`. Keep it stable — it is how you tell your rows apart. |
| `label` | yes | the row's name. The console uppercases it. |
| `note` | — | the dim aside to its right. |
| `choices` | choice | the labeled values, in order. |
| `value` | — | a choice's current index, or a toggle's current flag. |
| `group` | — | `'controls'` puts the row on the GAME CONTROLS page. Anything else is ignored. |

## GAME CONTROLS

Every running game has this row, whether or not it declares anything. Players
look for control settings in one place, so put yours there: mark every option
that changes how the game is steered (invert Y, sensitivity, a second handling
mode) with `group: 'controls'`. They are ordinary options in every other way,
and they count toward the same limit.

The page ends with BUTTONS, which lists what each control does. Name them with
`controlLabels`, a plain object on the cartridge, one entry per input you use:

```js
const cartridge = {
  controlLabels: { stick: 'Fly', b: 'Fire', leftPad: 'Roll', rightPad: 'Roll' },

  pauseOptions() {
    return [{ id: 'invertY', label: 'Invert Y', note: 'on: pull back to climb',
      value: this.invertY, group: 'controls' }];
  },
};
```

The inputs are `stick`, `a`, `b`, `x`, `y`, `l1`, `l2`, `r1`, `r2`, `leftPad`
and `rightPad`. Names are cut at 22 characters. The console adds the key, pad
button or trackpad for whatever the player is holding, so write what the input
does, never which key it is. It is read once, after your scripts load, so a
name must stay true when a setting changes. The droid uses the same names when
it tells a keyboard player the controls.

- A game that plays differently with a keyboard and mouse adds a second set,
  shown there instead: `keyboard: { rightPad: 'Aim', r1: 'Fire', stick: 'Move' }`.
  `rightPad` is the mouse, `r1` its left button and `l1` its right.
- A game with no control settings opens BUTTONS directly.
- A game with no `controlLabels` lists the console's own button names, which
  tell the player nothing. `glyph check` warns about it.
- Remember the player's choice with `storage.set` in `onPauseOption`, and apply
  it to play only: a menu cursor should move the same way in every mode.
- **INVERT Y on means pull back to look or climb up**, as in other games. A
  flying game normally starts with it on, a first-person game with it off.

## Driving

- **A** advances the selected row: a choice steps forward (wrapping), a toggle
  flips, an action fires.
- **←/→** step a choice either way — the same reservation Settings makes for
  its volume faders, and the reason a twelve-value list is not a
  twelve-press walk.

The console moves the row on screen **first**, then calls
`onPauseOption(id, value)`. That call is notification, not a request: there is
no way to refuse it, and the menu will never sit on a value the player did not
choose. Act on it immediately — your game is frozen, but the change is not a
promise for later.

An action row never moves; pressing A on it is the whole interaction, and it
is called with `null`.

## Where the rows land

Between your menu row and the rows every game has:

```
  RESUME            [ A: PLAY ]  back to the game
  MISSION SELECT    [ A: OPEN ]  the cartridge's own menu      ← gameMenuLabel
> GLYPH RAMP        [SOFT]       luminance ramp                ← yours
  RECENTER          [  A: GO  ]  put the player back           ← yours
  GAME CONTROLS     [ A: OPEN ]  how this game handles         ← every game
  QUIT TO MENU      [ A: QUIT ]  back to the game's menu       ← every game
  CONSOLE SETTINGS  [ A: OPEN ]  display, sound and feel
  LINK              [ A: OPEN ]  connect another console
  EJECT             [ A: EJECT ] save and back to the library
```

Seven rows show at once and a longer menu scrolls.

QUIT TO MENU is in every game's pause menu and needs no declaration. It calls
`onQuitToTitle()`, or `reset()` when a cartridge has none, so make sure one of
them ends at your title or main menu with the run saved or let go.

## Limits

| bound | value | over it |
|---|---|---|
| options per cartridge | 8 | the rest are dropped |
| `id` length | 32 | truncated |
| `label` length | 22 | truncated |
| `note` length | 28 | truncated |
| `choices` per option | 12 | that option is dropped |
| one choice label | 10 | truncated |

## Degrading

Declaring your menu badly is a menu with fewer rows — **never** a fault, and
never a corrupted menu. The rules, in order:

1. A declaration that isn't an array (or doesn't serialize, or throws) → no
   options at all. The console draws its own menu, unchanged.
2. A row missing a non-empty `id` or `label`, a row that isn't an object, an
   unknown `kind`, an empty or over-wide `choices` → **that row** is dropped;
   the others survive.
3. A duplicate `id` → the later row is dropped. The id is what comes back to
   you, so two rows cannot share one.
4. A `value` index outside `choices` → **clamped**, not dropped. The row still
   means something; it just opens at an end of its own list.
5. Over-long text → truncated to the panel.

The first reason anything was dropped is logged once — repeatedly on device
would mean a line per pause, which is a log nobody reads.

`onPauseOption` is called under the cartridge's own fault rules: throwing
inside it faults the cartridge, exactly as throwing inside `update` does.
Everything *else* on this page is fault-free by construction.

## Versioning

Write
`typeof cartridge.pauseOptions` nowhere — a cartridge that declares options on
a console that has never heard of them is simply a cartridge whose options
nobody reads, which is the same graceful nothing as declaring none.
