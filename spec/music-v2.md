# Chip music v2 — stereo, expression and the expanded library (normative)

**[ADDED — DevKit version deliberately unstamped; see §Versioning]**

`spec/instruments-v1.md` gave the chip thirteen voices and ended the era of
one envelope. It left everything else where it was: four channels, two
minutes, one master output, one dynamic level per channel, one tempo, and a
grid that could not spell a triplet. A composer could pick a timbre and
nothing else.

This spec is the rest of it. Twelve channels, five minutes, stereo with
per-track pan, per-note velocity, swing, tempo maps, three console send
effects, four drum kits over nine drum letters, an optional 44.1 kHz render
rate, and twenty-five more voices across plucked strings, keyboards, the
orchestra and modern synthesis — enough that a GlyphDeck cartridge can sound
like a lofi record or a string section and not only like a chiptune.

Three things hold, exactly as they did in v1:

- **You name; the console synthesizes.** Cartridges never ship synthesis data.
  A kit, an effect and an instrument are all names, like a `ConsoleSound` or a
  palette color. That is what lets the console retune a voice — or add better
  ones — without re-baking a single cartridge.
- **Everything here is additive.** `format: 1` stays. Every field is optional.
  A score that uses none of them renders the samples it always did, through
  the same code it always did, on both sides of the stereo pair.
- **The runtime is tolerant and the bake is strict.** An unknown name renders
  the nearest thing the console knows; `glyph pack` rejects it.

## Contents

1. [Limits](#limits)
2. [Authoring](#authoring)
3. [The compatibility invariant](#compatibility)
4. [Velocity](#velocity)
5. [Stereo and pan](#pan)
6. [Swing](#swing)
7. [Tempo map](#tempo-map)
8. [Send effects](#effects)
9. [Drums: letters and kits](#drums)
10. [Inferring the wave](#inferring-noise)
11. [Pattern repeat](#pattern)
12. [Sample rate](#sample-rate)
13. [The voice pipeline](#voice-pipeline)
14. [The library](#library)
15. [Transport](#transport)
16. [Conformance](#conformance)
17. [Versioning](#versioning)

---

<a id="limits"></a>
## Limits

Score limits apply as follows.

| limit | v1 | v2 |
|---|---|---|
| `maxMusicChannels` | 4 | **12** |
| `maximumTrackDuration` | 120 s | **300 s** |
| `ticksPerBeat` choices | 1 2 4 8 16 32 | **1 2 3 4 6 8 12 16 24 32** |
| `maximumTempoPoints` | — | **64** |
| `maximumSwing` | — | **0.6** |

Unchanged: tempo 30–300 BPM, 4096 notes per channel, 64 beats per note, 128
characters of id, 32 characters of instrument/kit/effect name.

The duration cap is **wall clock**, so a score with a `tempoMap` is integrated
(§Tempo map) before the cap is applied. 400 beats at 120 BPM is 200 s and
legal; the same 400 beats with the second half at 40 BPM is 400 s and is not.

<a id="authoring"></a>
## Authoring

Everything new is optional, on all three levels of
`assets/music/<name>.music.json`:

```json
{
  "format": 1, "kind": "chip", "title": "Last Call",
  "tempo": 84, "ticksPerBeat": 12, "lengthTicks": 96,
  "swing": 0.28, "swingUnit": "eighth",
  "effect": "tape",
  "sampleRate": 44100,
  "tempoMap": [
    { "atTick": 0,  "tempo": 84 },
    { "atTick": 48, "tempo": 84, "ramp": true },
    { "atTick": 96, "tempo": 72 }
  ],
  "tracks": [
    { "id": "gtr", "instrument": "nylonGuitar", "volume": 0.7, "pan": -0.4, "send": 0.35,
      "events": [ { "at": 0, "duration": 12, "note": "E4", "velocity": 0.8 } ] },
    { "id": "keys", "instrument": "ePiano", "volume": 0.6, "pan": 0.35,
      "events": [ { "at": 0, "duration": 24, "note": "C3" } ] },
    { "id": "kit", "instrument": "brush", "patternTicks": 24,
      "events": [ { "at": 0, "duration": 6, "note": "k" },
                  { "at": 12, "duration": 6, "note": "s", "velocity": 0.6 } ] }
  ]
}
```

Which lowers to a runtime score with the same names on it:

```json
{ "id": "lastcall-lastcall", "tempo": 84, "sampleRate": 44100,
  "swing": 0.28, "effect": "tape",
  "tempoMap": [ { "atBeat": 0, "tempo": 84 },
                { "atBeat": 4, "tempo": 84, "ramp": true },
                { "atBeat": 8, "tempo": 72 } ],
  "channels": [
    { "instrument": "nylonGuitar", "volume": 0.7, "pan": -0.4, "send": 0.35,
      "notes": [["E4", 1, 0.8], [null, 7]] },
    { "instrument": "ePiano", "volume": 0.6, "pan": 0.35, "notes": [["C3", 2], [null, 6]] },
    { "instrument": "brush",
      "notes": [["k",0.5],[null,0.5],["s",0.5,0.6],[null,0.5],
                ["k",0.5],[null,0.5],["s",0.5,0.6],[null,0.5],
                ["k",0.5],[null,0.5],["s",0.5,0.6],[null,0.5],
                ["k",0.5],[null,0.5],["s",0.5,0.6],[null,0.5]]} ] }
```

**A v2 field is emitted only when it says something.** `pan: 0`, `send: 0`,
`velocity: 1`, `swing: 0`, `sampleRate: 22050` and an `instrument` naming the
default voice or kit all lower to *nothing at all*, so a composition that never
touches them re-bakes to a zero-byte diff.

Authoring rejects (bake-strict) what the runtime tolerates:

| field | bake |
|---|---|
| `instrument` on a melodic track | must be a library name |
| `instrument` on a drum track | must be a kit name |
| `effect` | must be `room`, `tape` or `hall` |
| `swingUnit` | must be `eighth` or `sixteenth` |
| `swing` | 0…0.6 |
| `sampleRate` | 22050 or 44100 |
| `pan` | −1…1 |
| `send`, `velocity` | 0…1 |
| `tempoMap[].atTick` | integer ticks ≥ 0, strictly ascending |
| `patternTicks` | a positive integer dividing `lengthTicks` |
| `wave` | required unless the track names an `instrument` |

<a id="compatibility"></a>
## The compatibility invariant

> A score that uses none of these fields renders `left[i] === right[i] ===` the
> exact double the mono chip produced, for every `i`.

This is **structural**, not a hope pinned by a test. Each mechanism has an
explicit identity path:

| field absent (or at its default) | why the arithmetic is identical |
|---|---|
| `pan` / `send` | a center, non-sending channel accumulates **directly** into the output pair — no scratch buffer, no gain multiply |
| `velocity` | folds into `level = volume × velocity`; `volume × 1.0` is exactly `volume` in IEEE 754, and the multiply order in the sample product is unchanged |
| `swing` | `swing: 0` returns **no warp function at all**, so no beat position is recomputed |
| `tempoMap` | absent (or a single point at the score tempo) short-circuits `secondsAtBeat` to `beats × (60 / tempo)` — the exact expression, in the exact order, the mono chip used |
| `effect` | with every send at 0 the wet path is never rendered and never summed |
| `sampleRate` | 22050 is the default and every `/ sampleRate` is the same divide |
| `instrument` absent / `classic` | still a **separate render path**, deliberately untouched |
| a new instrument parameter absent | `unison`, `filter`, `transient` and `ks` are `null`, and their branches are skipped, not neutralized |

Two constants exist purely to protect it. The pan law answers **center** from
`{ 1, 1 }` rather than computing `√2 · cos(π/4)`, which is
`1.0000000000000002`; and it answers the two **extremes** from constants
because `cos(π/2)` is `6.1 × 10⁻¹⁷` and "hard right" must mean the left side is
silent, not 300 dB down.

<a id="velocity"></a>
## Velocity

A runtime note grows an optional third element:

```
[pitch, beats]  →  [pitch, beats, velocity]      velocity ∈ [0, 1], default 1
```

Normative: velocity multiplies the channel volume to form the **level** that
every render path applies last.

```
level = channel.volume × velocity
```

It applies to the classic path, the instrument path and to **drums** — per-hit
dynamics, which the chip has never had. It is amplitude only: it does not open
a filter or lengthen a note. (A velocity-to-brightness map is a legitimate
future addition and would not be compatible with these fixtures, so it would be
a new optional instrument parameter, not a change to this rule.)

<a id="pan"></a>
## Stereo and pan

`renderScore` returns `{ left, right, sampleRate }`. A channel carries an
optional `pan`, −1 (hard left) … 0 (center) … 1 (hard right), default 0.

**Equal power, normalized so center is unity:**

```
pan = 0          →  gainL = 1,   gainR = 1
pan = −1         →  gainL = √2,  gainR = 0
pan = +1         →  gainL = 0,   gainR = √2
otherwise, θ = (pan + 1) · π/4
                 →  gainL = √2 · cos θ,  gainR = √2 · sin θ
```

`gainL² + gainR² = 2` everywhere, so a source keeps its power as it moves
across the field. Hard panning therefore reads +3 dB on the side it lands on;
that is the honest consequence of holding center at unity (which is what old
scores require), and the master soft clip is what catches it.

Summation order is normative:

1. Each channel renders into the output pair, or — when it is panned or sending
   — into a scratch pair which is then folded in as
   `left[i] += scratchL[i] × gainL`, `right[i] += scratchR[i] × gainR`.
2. The wet return of the send effect is added (§Effects).
3. **Then** the master soft clip, per side:
   `out = tanh(out × 1.2) × 0.9`.

A voice may itself be stereo (unison spread, §The voice pipeline); that is why
the scratch is a pair rather than a mono buffer, and why the send bus takes the
**mean of the two pre-pan sides**:

```
sendBus[i] += (scratchL[i] + scratchR[i]) × 0.5 × channel.send
```

<a id="swing"></a>
## Swing

Optional score fields: `swing` (0…0.6, default 0) and `swingUnit`
(`'eighth'` default, `'sixteenth'`). Unknown units swing eighths.

Swing does not move notes; it warps **beat positions** on the way to seconds,
before the tempo map converts them. The authored grid stays square, which is
the point: an author edits straight eighths, hears a shuffle, and gets the
square version back exactly by turning it off.

Let `U` be the subdivision in beats (`eighth` → 0.5, `sixteenth` → 0.25), the
cell `C = 2U`, and the split point `S = U · (1 + swing)`. For a beat position
`b > 0`, with `k = ⌊b / C⌋`, `base = k · C` and `u = b − base`:

```
u < U   →  base + u · (1 + swing)
u ≥ U   →  base + S + (u − U) · (1 − swing)
b ≤ 0   →  b
```

Piecewise linear, monotone for `swing < 1`, and **fixed at both cell ends** —
so downbeats never move, notes never reorder, and no drift accumulates over a
five-minute loop. The first subdivision stretches, the second compresses; a
note that spans the split is lengthened, which is the long-short feel.

`swing: 0` is defined as the identity, and implementations **must** skip the
warp entirely rather than evaluate it with `swing = 0`.

Both the note start and the note end are warped independently; the loop length
is `secondsAtBeat(warp(totalBeats))`, which equals the unswung length whenever
the loop is a whole number of cells (it normally is).

<a id="tempo-map"></a>
## Tempo map

Optional score field `tempoMap`: `[{ atBeat, tempo, ramp? }]`, strictly
ascending by `atBeat`. `tempo` remains the value at beat 0 and the whole story
when the map is absent.

**Normalization.** An implicit `{ atBeat: 0, tempo: score.tempo, ramp: false }`
leads the list unless the author already placed a point at beat 0. `ramp` is a
property of the point the ramp *starts* at, and is dropped on the last point
(there is nothing to ramp to). A map that says nothing the plain tempo doesn't
already say — one point, at beat 0, at the score's tempo — normalizes to
**null**, which is the byte-identical path.

**The tempo function.** Over a segment from `(b₀, T₀)` to `(b₁, T₁)`:

```
ramp = false  →  T(b) = T₀
ramp = true   →  T(b) = T₀ + (T₁ − T₀) · (b − b₀) / (b₁ − b₀)
after the last point  →  T(b) = T_last
```

**The integral.** Seconds are `∫ 60 / T(b) db`, which for a segment of length
`L = b₁ − b₀` is:

```
T₁ = T₀   →   60 · L / T₀
otherwise →   60 · L · ln(T₁ / T₀) / (T₁ − T₀)
```

A ramp is **linear in beats, not in time**, which is what a musician means by
"speed up over four bars" — and it is why the integral is a logarithm and not a
straight line. `secondsAtBeat(b)` sums whole segments up to the segment
containing `b`, then adds the partial one, interpolating `T` at `b` first when
that segment ramps.

With no map, `secondsAtBeat(b) = b × (60 / tempo)` — written exactly that way,
in that association. `b × 60 / tempo` is a different double and would move
every fixture by an LSB.

A note's start and end are converted independently, so a note that straddles a
tempo change is stretched correctly without anyone tracking a cursor in
seconds. Timbre is unaffected: the envelopes inside a note are in absolute
seconds, so a ramp changes *when* notes happen, not what they sound like.

<a id="effects"></a>
## Send effects

Optional score field `effect`: `'room' | 'tape' | 'hall'`. Optional per-channel
`send`: 0…1, default 0. Console-owned recipes; no cartridge ships a
coefficient. Unknown effect names render dry.

All three are built from feedback combs and a stereo tap set — the two cheapest
structures there are — because the console renders a whole loop offline on a
phone and two implementations must agree on every sample. No convolution, no
allpass chain, no algorithm anyone has to reverse-engineer.

**Structure**, per effect: `combs[{ delay, feedback, damp }]`,
`taps[{ delay, left, right }]`, optional `wobble { depth, rate }`, `mix`,
`tail`. Values are console data, like the instrument tables.

**Algorithm** (normative). `send[]` is the loop-length mono bus; `N` is the
loop length in samples; `SR` the render rate.

1. Render `total = N + ⌈tail · SR⌉` samples, feeding `send[n]` for `n < N` and
   silence after.
2. Each comb `k` holds a circular line. Its read offset is
   `D_k(n) = clamp(round((delay_k + depth · sin(2π · rate · n / SR)) · SR), 1, len_k − 1)`
   — the constant `round(delay_k · SR)` when the effect has no wobble. Then
   `lp_k += (1 − damp_k) · (line_k[read] − lp_k)`,
   `v_k = send[n] + feedback_k · lp_k`, written back at index `n mod len_k`.
3. `y[n] = (Σ_k v_k) / K`, pushed into a tap line of length `maxTapDelay + 1`.
4. `wetL[n] = Σ_t left_t · y[n − round(delay_t · SR)]` (a tap that reaches
   before the start contributes nothing), `wetR[n]` likewise, both scaled by
   `mix`.
5. **Fold**: `outL[n mod N] += wetL[n]`, and the same on the right.

### The tail wrap

Step 5 is the one genuinely unusual rule, and it is normative.

The console loops ONE rendered buffer forever, so an echo that runs past the
loop end has nowhere to go. Truncating it puts a click at every wrap; fading it
puts a hole where the reverb should be. Folding it back — the tail of bar eight
arriving under bar one — is what a tape splice does, and it is the only choice
that keeps a loop seamless. The modulo handles a tail longer than the loop
itself (a 3 s hall on a 1 s loop folds three times), which is why it is stated
as `n mod N` rather than as a single copy.

`conformance/audio/expected/effect-tail-wrap.pcm16.txt` exists to pin sample 0
of exactly this case.

<a id="drums"></a>
## Drums: letters and kits

On a noise channel the note is a **letter**, and the letter names a drum.

| letter | drum | | letter | drum |
|---|---|---|---|---|
| `k` | kick | | `r` | ride |
| `s` | snare | | `m` | rim |
| `h` | closed hat | | `x` | shaker |
| `o` | open hat | | | |
| `t` | tom | | | |
| `c` | clap | | | |

`k`, `s` and `h` are the v1 drums and sound exactly as they did. The other six
are additive in the strongest sense: an unknown letter was always a rest, so a
console that has never heard of `o` played silence there and nothing that
already shipped changes.

The `instrument` socket on a noise channel now names a **kit**: `classic`
(absent = this), `tight`, `boom`, `brush`. A kit re-flavors the whole letter
set at once, so a composition changes drum character without touching a note.
An unknown kit falls back to `classic`, and a *melodic* instrument name on a
drum track is an unknown kit — so it falls back too, which is what v1 consoles
did by ignoring the field entirely.

**One recipe shape covers every drum**, which is what makes nine letters × four
kits a table rather than thirty-six loops:

| parameter | meaning |
|---|---|
| `length` | seconds, clamped to the note's window |
| `tone` | `{ wave: triangle\|sine, from, to, gain }` swept pitch layer, or null |
| `noise` | white-noise layer gain (0 = **never draws from the RNG**) |
| `gain` | the drum's own level |
| `curve` | decay exponent |
| `attack` | seconds of linear fade-in (0 = the instantaneous v1 hit) |
| `bursts` / `burstSpacing` | re-strike count and gap, for hand percussion |

Per sample `i` of `length` samples, with `t = i / length` and
`τ = i / SR`:

```
value = (tone ? shape(phase) · tone.gain : 0) + (noise ≠ 0 ? (rand·2 − 1) · noise : 0)
phase += (tone.from + (tone.to − tone.from) · t) / SR
env    = curve = 1 ? (1 − t) : (1 − t)^curve
env   ×= min(i / attackSamples, 1)                      when attack > 0
env   ×= 1 − ((i mod burstSamples) / burstSamples)       when bursts > 1 and i < bursts·burstSamples
out   += value · env · level · gain
```

`classic`'s `k`/`s`/`h` reduce this to the v1 arithmetic **term for term**:
`curve: 1` skips the `pow`, `noise: 0` skips the RNG draw (so the noise
sequence a score consumes is unchanged), and `attack: 0` / `bursts: 1` skip
their multiplies. That is why the recipe language could replace hand-written
loops without moving a sample.

<a id="inferring-noise"></a>
## Inferring the wave

`wave` may be **omitted** when the channel names an `instrument`:

| `wave` | `instrument` | channel is |
|---|---|---|
| present | anything | exactly what `wave` says |
| absent | a percussion kit (`tight`, `boom`, `brush`) | **percussion** |
| absent | anything else | melodic |
| absent | absent | **invalid** — nothing to infer from |

`classic` is deliberately NOT a percussion kit name for this purpose: it names
a melodic voice too, and a track that says `classic` with no wave is asking for
the melodic one. Write `wave: "noise"` to get the classic kit.

A melodic channel with no wave and an *unknown* instrument still has to render
something, and the classic path needs a shape: it uses `pulse50`.

When an instrument is named, `wave` remains the field older tooling reads and
is otherwise ignored for melodic channels — write the wave you would have
written anyway.

<a id="pattern"></a>
## Pattern repeat

Optional track field `patternTicks`: a positive integer dividing
`lengthTicks`. The track's events live within one pattern and the **bake**
unrolls the repetition to `lengthTicks`.

Authoring-only, with zero runtime cost and zero console support: the score that
reaches the device is exactly what it would have been had the author typed
every repeat out. Events are validated against `patternTicks` rather than
`lengthTicks`.

<a id="sample-rate"></a>
## Sample rate

Optional score field `sampleRate`: `22050` (default) or `44100`. Everything —
oscillators, envelopes, delay lines, drum lengths — is computed from the
score's rate; nothing is resampled. Old scores are byte-identical at 22050.

The rate is a property of the score, not of the console, so a lofi cartridge
and a hi-fi one can sit on the same shelf. The studio's AudioContext runs at
44100 and lets each buffer declare its own rate, which upsamples a 22050 render
transparently — the chip's aliasing is already baked into the samples, so
playback rate cannot change the timbre.

<a id="voice-pipeline"></a>
## The voice pipeline

One note played by a named instrument, in this order:

```
oscillator (or Karplus-Strong) → FM → × amp envelope → + noise transient
  → lowpass + filter envelope → × instrument gain → unison spread → × level
```

Two ordering choices are deliberate and differ from the obvious reading:

- **The transient is added before the filter**, not after the envelope. A pick
  or a hammer is a physical event at the top of the note; it must not be
  swallowed by a 200 ms amp attack, and it must be colored by the same lowpass
  the string is. So the amp envelope shapes the *oscillator*, the transient
  carries its own decay, and the filter sees their sum.
- **Instrument gain is applied per unison voice, before the spread sum.** That
  is what makes the no-unison case reduce to the v1 expression
  `osc × envelope × gain × volume` associated exactly as it always was.

Steps 1–6 of `spec/instruments-v1.md` §How a voice is built are unchanged
(gap, vibrato, phase, FM, oscillator, ADSR). What follows are the additions.
All are `null` unless the instrument names them, and a `null` group is a
**skipped branch**, not a neutral multiply.

### Karplus-Strong (`osc: 'pluckString'`)

Parameters `ks { brightness, damping }`.

```
period = max(2, round(SR / f))
line[i] for i < period:
    white   = rand · 2 − 1
    prev    = prev + brightness · (white − prev)      (prev starts at 0)
    line[i] = prev
each sample, with a read index starting at 0:
    out       = line[index]
    line[index] = 0.5 · (out + line[(index + 1) mod period]) · (1 − damping)
    index     = (index + 1) mod period
```

The averaging is the string's own lowpass — high partials die first, like a
real one — and `1 − damping` is how long it rings. **The delay length sets the
pitch, so vibrato and FM do not apply to this oscillator**; there is no phase
to bend. It is the only oscillator that consumes randomness.

### Unison (`unison { voices, detune, spread }`)

`voices` copies of the oscillator, spread symmetrically across `detune` cents
and across the stereo field by `spread`. For voice `v` of `n`:

```
position = n > 1 ? (v / (n − 1)) · 2 − 1 : 0        (−1 … +1)
cents    = (detune / 2) · position
ratio    = 2^(cents / 1200)
phase₀   = n > 1 ? v / n : 0
gains    = panGains(spread · position)              (§Pan, the same law)
```

Each voice has its own phase accumulator, its own FM state and its own filter
instance. The sum is scaled by `1 / √n` — `n` copies of nearly the same signal
are `√n` louder. Different starting phases make the stack beat from the first
sample instead of building up from a coherent attack.

### Lowpass + filter envelope (`filter { cutoff, env, attack, decay, sustain, resonance }`)

A two-pole Chamberlin state-variable filter, one instance per unison voice
(plus one for the transient layer when both are present):

```
shape  = i < A            →  i / A                     (A = ⌊attack · SR⌋; 1 when A = 0)
         i < A + D        →  1 + (sustain − 1) · (i − A) / D
         otherwise        →  sustain
cutoff = clamp(cutoff + env · shape, 20, SR · 0.45)
f      = 2 · sin(π · cutoff / SR)
q      = 1 / clamp(resonance, 0.5, 4)
low   += f · band
high   = input − low − q · band
band  += f · high
output = low
```

`sustain` here is a **fraction of `env`**, not an absolute cutoff, and `env`
may be negative (a legal downward sweep). There is no filter release: the amp
release ends the note.

### Noise transient (`transient { level, duration, color }`)

```
samples = ⌊duration · SR⌋
i ≥ samples  →  0, WITHOUT drawing from the RNG
otherwise:
    white = rand · 2 − 1
    color = 'dark'  →  state += 0.25 · (white − state);  white = state
    out   = white · level · (1 − i / samples)
```

Added to the oscillator's post-envelope signal, so it passes through the filter
and is then scaled by `gain × level` like everything else.

### FM feedback (`fm.feedback`)

```
feedback = 0  →  modulator = sin(2π · modPhase)            (the v1 expression)
otherwise     →  modulator = sin(2π · (modPhase + feedback · lastModulator))
                 lastModulator = modulator
```

Everything else about FM — the ratio, the index in **turns**, the exponential
index decay — is unchanged.

<a id="library"></a>
## The library

Thirty-eight voices plus `classic`, in five families. **The v1 thirteen are
frozen**: a better `bell` is a new row in another family, never an edit to that
one. Order is normative; the Swift mirror and the fixtures walk it in this
order.

**Legacy (v1, unchanged):** `lead` `hollowLead` `reed` `pluck` `bell`
`marimba` `glass` `organ` `strings` `pad` `flute` `bass` `growlBass`

| family | name | built from | for |
|---|---|---|---|
| plucked | `nylonGuitar` | KS, dark burst, soft pick | fingerstyle, lofi beds |
| | `electricGuitar` | KS + filter sweep + pick transient | rock lines |
| | `mutedGuitar` | KS, heavy damping | palm-muted chugs |
| | `harp` | KS, low damping, 1.2 s decay | glissandi, dream sequences |
| | `koto` | KS, bright burst + resonant filter | eastern melody |
| | `slapBass` | KS + fast filter env + hard transient | funk bass |
| keys | `ePiano` | FM 3:1 **with modulator feedback** | the Rhodes |
| | `musicBox` | FM 5.4:1, fast index decay | lullabies, menus |
| | `celesta` | FM 4.2:1, gentler | bright keyboard |
| | `softKeys` | triangle + filter + soft transient | quiet chords |
| orchestral | `violins` | 3× detuned saw, unison spread, filter | the string section |
| | `cello` | 2× saw, low filter | the low strings |
| | `pizzicato` | KS, short | plucked strings |
| | `brassSection` | 3× saw + FM feedback + big filter env | fanfares |
| | `frenchHorn` | saw, dark filter, slow attack | warm horn |
| | `trumpet` | pulse25 + bright filter env | lead brass |
| | `oboe` | pulse12 + breath transient | double reed |
| | `clarinet` | pulse50, mid filter | hollow woodwind |
| | `choirAah` | 3× pulse50, wide spread, slow filter | voices |
| | `timpani` | triangle + inharmonic FM + mallet transient | **pitched** drum |
| modern | `superSaw` | 3× saw, 22 cents, full spread | trance leads |
| | `subBass` | sine + low filter | the floor |
| | `synthPluck` | saw, 3.2 kHz filter fall in 120 ms | the modern pluck |
| | `warmPad` | 2× pulse50, slow everything | atmosphere |
| | `brightLead` | 2× pulse25 + resonant filter env | the cutting lead |

`timpani` is a **melodic** instrument, not a drum letter, and deliberately: the
noise channel is unpitched by construction — a drum letter has no note name —
and a timpani that cannot be tuned is a floor tom. Play it from a pitched
track like any other voice.

Parameter values are console data, not spec text.

<a id="transport"></a>
## Transport

Three additions to the cartridge-facing surface. All read-only; music is still
started with `music.play(score)` and stopped with `music.stop()`.

```js
music.position()   // { id, seconds, loopSeconds, loop } — or null
music.playing()    // the id currently looping, or null

cartridge.onMusicLooped = function (id) { … }   // optional, called on each wrap
```

- `seconds` is the position **inside the current loop**; `loopSeconds` is the
  loop length; `loop` counts completed wraps since the score started.
- All three come from the console's **audio clock**, so they stay true across
  pauses, power-off and frame hitches.
- `onMusicLooped` is the console's existing inbound idiom, alongside
  `onPauseOption`, `onBackground`, `onGameMenu` and `onQuitToTitle`. It fires
  once per wrap, never per frame, and a handler that throws faults the
  cartridge exactly like any other console callback. A cartridge that does not
  define it is not called.

The studio implements this against the Web Audio clock and the console against
the player node's time; the two agree **within one frame**, which is the
tolerance to design against. The reading rides the frame message rather than a
bridge call because `music.position()` is called inside `update()` and must
return a number, not a promise.

**Wall clocks kept in cartridge code for musical timing are now obsolete.** A
cartridge that accumulates `dt` to guess where the bar line is will drift from
the soundtrack it is trying to follow — the audio clock and the frame clock are
not the same clock, and only one of them is driving the speaker.

<a id="conformance"></a>
## Conformance

```
conformance/audio/   cases.json + expected PCM (16-bit, ±2 LSB)
```

88 cases. Every case that existed before music-v2 passes **unmodified** —
that is the compatibility invariant, asserted rather than assumed.

Stereo layout: `<case>.pcm16.txt` is the left channel and keeps its original
name and bytes; `<case>.right.pcm16.txt` appears only where the right channel
differs. A case with no right file asserts `left === right`.

<a id="conformance-randomness"></a>
### Conformance randomness

The mono-era fixtures excluded noise because the two runtimes do not share a
generator, and inventing one for shipping audio would change what players hear
for the benefit of a test. music-v2 needs drum kits and plucked strings pinned,
so both implementations now carry a **conformance-only** generator, used
nowhere in shipping audio and injected exactly where `Math.random` would go:

```
state = (state · 1664525 + 1013904223) mod 2³²
value = state / 2³²
```

A case names a seed with `"random": <seed>`; a case without one still renders
with the constant `0.5`, so nothing about the old fixtures moved.

<a id="versioning"></a>
## Versioning

This surface is **added, not versioned**: the DevKit manifest carries a single
version for the whole spec set, and stamping it was deferred to whoever cut the
next DevKit — the same precedent `spec/instruments-v1.md` §Versioning set. That
cut is **DevKit 2.22.0**, and it is the version to read "the console has
music-v2" as a fact about. Score format 1 did not move (`asset-formats-v1.md`
§Version compatibility says why).

Do not feature-detect. A score naming a kit on a console that has never heard
of kits is a score played on the classic kit; one with a `pan` on a mono
console is a score played in mono; one with a `velocity` is played at full
velocity. Every one of those is a graceful nothing, which is the whole design.
