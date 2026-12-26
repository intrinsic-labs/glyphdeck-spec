# Chip instruments and SFX variation — v1 (normative)

**[ADDED — DevKit version deliberately unstamped; see §Versioning]**

Until now the chip had one voice. Every note of every score — lead, bass,
counter-melody, in every game ever built for this console — was rendered by a
single hard-coded envelope: 4 ms attack, settle to 0.72, fade the last 15%.
The four *waves* were the only timbral choice anyone had, and since the
example maps them melody=pulse50, counter=pulse25, bass=triangle,
drums=noise, every four-track score in the corpus uses the same four sounds in
the same four roles. The sameness people hear in these games is not a failure
of composition. It is one envelope.

This spec adds **named instruments**: a voice library the console owns, that a
score channel asks for by name. It also documents the console's **SFX
variation sets**, which are the same idea applied to the twelve canned effects.

Two things to state up front:

- **You name; the console synthesizes.** Cartridges never ship synthesis data,
  the same way they never ship samples. An instrument is a name, exactly like
  a `ConsoleSound` or a palette color. This is what lets the console retune a
  voice — or add better ones — without re-baking a single cartridge.
- **Everything here is additive.** A score with no `instrument` renders the
  samples it always did, through the same code it always did. There is no
  migration, no format bump, and no re-bake.

## Naming an instrument

One optional field on a score channel:

```js
music.play({
  id: 'game-combat', tempo: 138,
  channels: [
    { wave: 'pulse50', instrument: 'lead',   volume: 0.9, notes: [['E5', 1], ['G5', 1]] },
    { wave: 'triangle', instrument: 'bass',  volume: 1.0, notes: [['E2', 2]] },
    { wave: 'noise',                          volume: 0.5, notes: [['k', 1], ['s', 1]] },
  ],
});
```

In an authored composition (`assets/music/<name>.music.json`), it is a track
field, and the bake carries it through:

```json
{
  "format": 1, "kind": "chip", "title": "Vault", "tempo": 84,
  "ticksPerBeat": 4, "lengthTicks": 16,
  "tracks": [
    { "id": "bells", "wave": "pulse50", "instrument": "bell", "volume": 0.7,
      "events": [ { "at": 0, "duration": 4, "note": "C5" },
                  { "at": 8, "duration": 4, "note": "G4" } ] },
    { "id": "pad", "wave": "pulse50", "instrument": "pad", "volume": 0.6,
      "events": [ { "at": 0, "duration": 16, "note": "C3" } ] },
    { "id": "bass", "wave": "triangle", "instrument": "bass", "volume": 1,
      "events": [ { "at": 0, "duration": 8, "note": "C2" },
                  { "at": 8, "duration": 8, "note": "G1" } ] }
  ]
}
```

which lowers to:

```json
{ "id": "vaultgame-vault", "tempo": 84, "channels": [
  { "wave": "pulse50", "instrument": "bell", "volume": 0.7,
    "notes": [["C5",1],[null,1],["G4",1],[null,1]] },
  { "wave": "pulse50", "instrument": "pad",  "volume": 0.6, "notes": [["C3",4]] },
  { "wave": "triangle","instrument": "bass", "volume": 1,
    "notes": [["C2",2],["G1",2]] } ] }
```

Three tracks, three unmistakably different sounds, no new asset and no new
runtime call. That is the whole surface.

**`wave` is still required and still means what it meant.** It selects the
melodic-versus-percussion role and remains the field older tooling reads. When
an instrument is named, the instrument's own oscillator supplies the timbre and
`wave` is ignored for melodic channels — write the wave you would have written
anyway.

## The library

Thirteen voices plus `classic`. Names are `camelCase`, like `ConsoleSound`.

| name | oscillator | shape | for |
|---|---|---|---|
| `classic` | the channel's `wave` | the pre-instrument envelope, unchanged | anything written before this table, and anyone who wants exactly that |
| `lead` | pulse 25% | fast attack, short decay to 0.75, delayed vibrato | the thin cutting lead |
| `hollowLead` | pulse 50% | same gesture, hollower | a second lead that isn't the first one |
| `reed` | pulse 12½% | slower attack, high sustain, quick vibrato | nasal, woodwind-ish melody |
| `pluck` | saw | 2 ms attack, 160 ms decay to nothing | arpeggios, harps, staccato |
| `bell` | sine + FM 3.5:1 | bright strike, 900 ms decay to nothing | chimes, pickups, dread |
| `marimba` | sine + FM 4:1 | short bright strike | wooden, rhythmic melody |
| `glass` | sine + FM 2:1, vibrato | slow swell, quarter sustain, long release | ambience with a pitch |
| `organ` | pulse 50% + flat FM 2:1 | instant on, full sustain, instant off | held chords, churches, menus |
| `strings` | saw | 120 ms attack, 0.85 sustain, vibrato | the sustained bed |
| `pad` | pulse 50% | 200 ms attack, 250 ms release, slow vibrato | atmosphere, tension |
| `flute` | sine | soft attack, near-full sustain, early vibrato | pure, quiet melody |
| `bass` | triangle | tight attack, 0.7 sustain | the bass line |
| `growlBass` | saw + FM 1:1 | tight attack, decaying growl | a bass with teeth |

Percussion is unchanged *in v1*: on `wave: "noise"` the note is a drum letter
(`k`/`s`/`h`) and **`instrument` is ignored** — that channel *is* the kit. The
studio's bake rejected an instrument on a noise track rather than silently
dropping it.

> **Superseded by `spec/music-v2.md` §Drums.** That socket now names a drum
> KIT, and there are six more letters. Both changes are additive: `k`/`s`/`h`
> sound exactly as they do here, an unknown letter was always a rest, and a
> melodic instrument name on a noise track is an unknown kit and falls back to
> the classic one — which is what "ignored" amounted to.

## How a voice is built (normative)

Per note, over its sounding window. `SR` is 22050 Hz; the note's window is
`length` samples, from the score's beats at tempo.

1. **Gap.** `gap = min(length / 8, floor(gapSeconds * SR))` samples of silence
   are reserved at the END, so repeated pitches articulate.
   `sounding = length - gap`.
2. **Frequency.** `f = pitch × vibrato(t)`, where
   `vibrato(t) = 1 + depth · sin(2π · rate · (t − delay))` once `t > delay`,
   and `1` before it. `t` is seconds since the note started.
3. **Phase.** `phase += f / SR`; `p = phase mod 1`.
4. **FM** (when `index ≠ 0`). A sine modulator at `f × ratio` phase-modulates
   the carrier: `p = (p + I(t) · sin(2π · modPhase)) mod 1`, wrapped positive,
   with `I(t) = index · e^(−t / fmDecay)` (or a flat `index` when
   `fmDecay = 0`). **`index` is in turns, not radians** — the oscillators are
   phase-accumulator based, so a turn is the natural unit.
5. **Oscillator.** `p` → sample, naive and non-bandlimited (the aliasing is
   part of the sound):

   | osc | sample |
   |---|---|
   | `sine` | `sin(2πp)` |
   | `triangle` | `4p − 1` for `p < ½`, else `3 − 4p` |
   | `saw` | `2p − 1` |
   | `pulse12` | `+1` for `p < 0.125`, else `−1` |
   | `pulse25` | `+1` for `p < 0.25`, else `−1` |
   | `pulse50` | `+1` for `p < 0.5`, else `−1` |

6. **Envelope (ADSR).** With `A`, `D`, `R` in samples (`floor(seconds · SR)`,
   `R` clamped to `sounding`):

   ```
   i < A               →  i / A
   A ≤ i < A + D       →  1 + (sustain − 1) · (i − A) / D
   otherwise           →  sustain
   then, if i ≥ sounding − R  →  × (sounding − i) / R
   ```

   Release is **multiplied over the tail**, never re-timed. A note shorter
   than A+D+R therefore truncates — it opens quietly and closes quietly
   instead of clicking, and no note ever runs past its own window.
7. **Level.** `sample × envelope × instrument.gain × channel.volume`, summed
   with the other channels, then the mix's existing soft clip
   (`tanh(x · 1.2) · 0.9`).

The parameter values themselves are console data, not spec text.

> **Extended by `spec/music-v2.md` §The voice pipeline.** Steps 1–7 above are
> unchanged and remain normative; music-v2 adds four optional parameter groups
> (Karplus-Strong, unison, a lowpass with its own envelope, a noise transient),
> an optional `fm.feedback`, per-note velocity and stereo — every one of them
> absent by default, and absent means the branch is skipped rather than
> neutralized. The thirteen voices in the table above are frozen.

## Compatibility

| situation | behaviour |
|---|---|
| no `instrument` field | the classic voice, byte for byte |
| `instrument: "classic"` | identical to the above — the same render path |
| a name this console does not know | the classic voice, and the score still plays |
| an instrument on a noise channel | ignored at runtime; a bake error in the studio |
| `instrument` on an old console | ignored — an unknown key on a channel it already parses |

The runtime is deliberately **tolerant** and the bake deliberately **strict**.
A cartridge built against a newer instrument library must still play on an
older console (one voice poorer beats silence), but a typo in a composition
should never reach a player, so `glyph pack` rejects an unknown name where it
is still cheap to fix. Score-level validation only bounds the *shape*: a
non-empty string of at most 32 characters.

The classic voice is not expressible in the parameters above — its settle
curve and proportional release are older shapes — so it is a **separate render
path in both implementations**, deliberately untouched. That is what makes
"old scores still play" a structural fact rather than a hope.

## SFX variation

The twelve canned effect names are unchanged, and they remain the whole API:

```js
sound.play('jump');
```

What changed is what sits behind the name. Each is now a **variation set** of
one to four sibling recipes, and the console rotates through them:

- **variant 0 is the recipe the console has always shipped**, so the first
  `jump` of a session is bit-for-bit the `jump` players know;
- the rotation advances by one — or by two, a quarter of the time — so the
  same sample never lands twice in a row and the cycle has no audible period.
  Two skips never land back to back (with an even set that would walk only
  the even indices and quietly halve the library);
- state is per name and lives in the chip, not the cartridge: it models the
  player's ear, and does not reset when a scene does.

Counts are a craft judgement, not a formula. Effects a game fires hundreds of
times a session (`jump`, `shoot`, `hit`, `explosion`, `pickup`) have four; UI
clicks (`menuTick`, `confirm`, `back`) have three; `denied` and `powerUp` have
two; **`fanfare` and `gameOver` have exactly one**, because a victory that
sounds slightly different every time reads as a bug, not as life. The console's
own `bootChime` likewise has one, forever.

This is the ten-footsteps lesson, moved console-side: repeating one sample
reads as fake, rotating three or four with occasional skips reads as real, and
no game should have to implement that itself. Project-authored effects
(`assets/sfx/*.sfx.json`) are unaffected — one name is still one recipe there,
because the recipe is the author's.

## Conformance

Both implementations of the chip are checked against one fixture set:

```
conformance/audio/   cases.json + expected PCM (16-bit, ±2 LSB)
```

Every instrument, the three classic-compatibility cases, the envelope
truncation case, a summed mix, several sfx variants and the rotation sequence
are pinned there. The tolerance is ±2 LSB rather than exact (`sin`/`exp` are
not bit-identical across libms).

> Noise was deliberately excluded from the v1 fixtures because the two runtimes
> do not share a random generator. `spec/music-v2.md` §Conformance randomness
> resolves that with a **conformance-only** LCG both implementations carry and
> neither uses for shipping audio; the v1 fixtures still render with the
> constant `0.5` and have not moved.

## Versioning

This surface is **added, not versioned**: the DevKit manifest carries a single
version for the whole spec set, and stamping it was deferred to whoever cut the
next DevKit. That cut was **DevKit 2.16.0**: treat "the console has
instruments" as a fact about DevKits at or after it, and "the console has the
other twenty-five voices" (`music-v2.md` §The library) as a fact about **2.22.0**
or later. Do not feature-detect: a score naming an
instrument on a console that has never heard of one is simply a score played in
the classic voice, which is the same graceful nothing as naming none.
