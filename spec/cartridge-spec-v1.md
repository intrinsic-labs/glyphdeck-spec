# Cartridge spec — versioning and profiles (v1, normative)

This document says what "a client conforms to cartridge spec 1.1" means. It
defines the spec's version number, the **Core** every client implements, the
optional **profiles** a client may add, the JavaScript language a cartridge may
use, and how a cartridge declares what it needs.

The current version is **1.1**. The machine-readable form is
`cartridge-spec.json` (version, language level, profiles and their documents)
and `api.json` (every runtime global, member and `scene` verb, with the
profile and document that specify it), both beside this file.

## Three version numbers, three jobs

| number | where | what it versions |
|---|---|---|
| cartridge spec, `"1.0"` | manifest `spec`; `cartridge-spec.json` | the contract between a cartridge and a client: globals, behavior, language, profiles |
| manifest `format`, `1` | manifest `format` | the shape of `manifest.json` itself (`manifest-v1.md` §Format versioning) |
| DevKit, e.g. `2.26.0` | `devkit.json` | the studio's bundle of documents and tooling an author vendors |

The DevKit version is **not** the spec version. A DevKit mint may change
tooling or prose without moving the spec, and a spec change always arrives
with a mint.

## Versioning rules

The spec version is `MAJOR.MINOR`, written as a JSON string (`"1.0"`, never
the number `1.0`, which cannot tell `1.1` from `1.10`).

- **Minor** versions only add: a new optional global or method, a new
  manifest field, a new profile, a newly guaranteed behavior. A cartridge
  written for `1.0` runs unchanged on every `1.x` client.
- **Major** versions may break. A client implementing `2.x` makes no promise
  about `1.x` cartridges unless it claims `1.x` as well; a client may implement
  several majors and claims each separately.
- A client implementing `MAJOR.n` runs a cartridge declaring `MAJOR.m` when
  `m ≤ n`.

## Core and profiles

**Core** is what every conformant client implements. It is
`runtime-api-v1.md` (the Core 1.0 runtime document), `manifest-v1.md` (the
fields a client reads), `state-export-v1.md` and `pause-options-v1.md` (the
optional cartridge members Core names), and the language rules below.
Core 1.1 = Core 1.0 + the Droid API + device display, each addition specified
in its own document: `droid-api-v2.md` and `device-display-v1.md`. Neither is an
optional profile. Device display is opt-in through `display: "device"`.
A Core 1.0 client MUST refuse a 1.1 cartridge before script evaluation.
An omitted `spec` MUST remain 1.0 forever.

A **profile** is a named, optional block of behavior. A client either
implements all of a profile or does not claim it. Spec 1.0 defines three:

| profile id | name | adds | documents |
|---|---|---|---|
| `scene3d` | Scene3D | the glyph-rasterized 3D `scene` global for a cartridge declaring the `"scene3d"` capability | `scene-api-v1.md` |
| `audio` | Audio | synthesis of chip music scores (`music.*`), named instruments, authored chip SFX and recorded sound | `music-v2.md`, `instruments-v1.md` |
| `multiplayer` | Multiplayer | a working `multiplayer.*` session transport for a cartridge declaring the `"multiplayer"` capability | `multiplayer-wire-v1.md` and `runtime-api-v1.md` §`multiplayer` |

A conformance claim names the version and the profiles, for example
**"GlyphDeck cartridge spec 1.0: Core + Audio"**. A client small enough to
run on an e-reader can claim Core alone.

GlyphKit (`GK`, `GK3`, `GKAudio`, `GKGrid`, `GKHud`, `GKPlay`, `GLYPH_FONTS`)
is cartridge code: the cartridge ships it in `scripts`, so it is not a client
obligation. It runs on whatever the client provides and feature-detects
optional host behavior.

### What a client without a profile does

A cartridge that declares a profile is never run by a client that lacks it
(see [Refusal](#refusal)). The rules below cover the surface a Core client
still exposes, which a cartridge that did not declare the profile may touch.

- **Without Scene3D.** `scene` is undefined, exactly as for a cartridge that
  does not declare the `"scene3d"` capability. A Core client never installs it.
- **Without Multiplayer.** The `multiplayer` global and its `match` object
  exist, and every call throws the capability fault described in
  `runtime-api-v1.md` §`multiplayer`. That is the Core behavior for any
  cartridge without the `"multiplayer"` capability.
- **Without Audio.** `music` exists and accepts every call. `music.play`
  still performs the JSON processing `runtime-api-v1.md` describes, so a
  throwing getter faults identically, but nothing is heard.
  `music.position()` and `music.playing()` return `null`, as for a stopped
  transport, and `cartridge.onMusicLooped` is never called. `sound.play` and
  the twelve named sounds are Core: the call is accepted on every client, and a
  client with no audio output discards it.

### Profile boundaries that are provisional

These follow the current code. They may move in a minor version, and only in
the direction of making a client's obligations clearer.

- **Audio.** `music` is a prelude global on every client, so the profile
  covers the sound rather than the API's existence. The Audio profile is
  also the only profile no capability implies: a manifest that omits
  `profiles` never infers `audio` (see [Declaring](#declaring)).
- **Authored SFX.** GlyphKit's `GKAudio.sfx` plays an authored chip effect
  through a host function when one exists and falls back to `sound.play`
  otherwise. That host function belongs to the Audio profile. Host functions
  are not yet specified as a tier of their own.
- **Canned sound fidelity.** Core requires `sound.play` to accept the twelve
  names. How each one sounds, including the console's SFX variation sets
  (`instruments-v1.md`), is specified only for Audio clients.
- **Haptics.** `haptics.rumble` is Core and may be a silent no-op, as it is
  in Studio. There is no haptics profile.

## Declaring

A manifest declares the spec version it was written for and the profiles it
needs:

```json
{
  "format": 1,
  "spec": "1.0",
  "profiles": ["scene3d", "audio"],
  "capabilities": ["scene3d"]
}
```

- `spec` is optional. **An omitted `spec` means `"1.0"`.**
- `profiles` is optional and lists only optional profiles. Core is implied and
  is never listed. Order does not matter, and a profile may appear once.
- **An omitted `profiles` means the profiles the manifest's `capabilities`
  imply, and nothing else:** `"scene3d"` implies `scene3d`, `"multiplayer"`
  implies `multiplayer`, and every other capability implies no profile.
  `audio` is never inferred. A cartridge from before this spec that plays
  music is therefore treated as not needing Audio. It still runs on a Core
  client, silently, as described above.
- When `profiles` is present, it must include every profile its own
  capabilities imply. `glyph pack` refuses a `"scene3d"` capability with a
  `profiles` list that leaves out `scene3d`.

Capabilities and profiles answer different questions. A capability is a
switch on this cartridge's runtime: whether `scene` is installed, whether
`multiplayer` works. A profile is part of the client's conformance claim:
whether the client can provide that behavior at all.

**`glyph pack` stamps both, every time.** The packed manifest always carries
an explicit `spec` and `profiles`:

- a declared `spec` is kept; an omitted one becomes `"1.0"`, the permanent
  default for an omitted declaration, regardless of the DevKit's spec version;
- declared `profiles` are kept; omitted ones become the inferred set, plus
  `audio` when the cartridge bakes chip music, SFX or cues, or ships recorded sound.

`glyph pack` also refuses a `spec` that is not a `MAJOR.MINOR` string, one
newer than its own DevKit implements, an unknown profile, and a duplicate
profile.

## Refusal

A client checks `spec` and `profiles` after it reads the manifest and before
it evaluates any cartridge script. The required profile set is the union of
the listed profiles and those implied by `capabilities`, even when `profiles`
is present. It refuses the cartridge when:

1. `spec` is not a `MAJOR.MINOR` string;
2. its major differs from the client's;
3. its minor is higher than the client's;
4. `profiles` is not an array of strings;
5. `profiles` names a profile the client does not implement, including a
   profile the client has never heard of.

Refusal is not a fault. No cartridge code runs, and nothing is written to the
cartridge's storage. The client shows its own console screen saying that the
cartridge needs a newer console or a missing profile, names the reason, and
offers a way back. It does not show a raw error.

Defaults apply first: a manifest without `spec` or `profiles` is checked as
`"1.0"` with its inferred profiles, so every cartridge that ran before this
spec still runs on a 1.0 client that has its capabilities' profiles.

## Language

Cartridge scripts are **ECMAScript 2022** (ECMA-262, 13th edition), evaluated
as classic scripts. A client provides every language feature and built-in that
edition defines. A cartridge must not depend on anything newer, although a
client's engine may provide it. The shipped games already use 2022 features
such as `Array.prototype.at`, and logical assignment (`||=`) from 2021.

- **Script goal.** No `import`, `export`, `require` or top-level `await`.
  `manifest-v1.md` §Scripts gives the shared-scope rules.
- **Strict mode.** Cartridge code must be valid strict-mode code and must
  behave the same under strict and sloppy evaluation. Studio and the web
  player evaluate it as strict; a client may do either. This replaces the
  provisional note `runtime-api-v1.md` carried before 1.0.
- **Promises.** `Promise` exists, but the spec has no timers and no host
  callback that resolves one. A client may run promise reactions after the
  current lifecycle call, later, or never. A cartridge must not depend on a
  reaction running.
- **Non-determinism.** `Math.random()` and `Date` exist and are not
  deterministic: they are not seeded, and they are not synchronized with the
  frame loop or `dt`. Conformance cases do not use them. A cartridge that
  needs a repeatable sequence carries its own seeded generator.
- **Not guaranteed.** ECMA-402 (`Intl`) and locale-sensitive output
  (`toLocaleString`, `localeCompare` ordering), `SharedArrayBuffer` and
  `Atomics`, and the timing of `WeakRef` and `FinalizationRegistry`. A client
  may omit `Intl`.
- **Host facilities.** Anything not named in the Core runtime document or a
  claimed profile, such as timers, networking, the DOM or workers, is absent.
  `runtime-api-v1.md` §Execution context lists what the reference
  implementation removes.

## Machine-readable surface

`api.json` lists every runtime-visible name: each prelude global with its
members, and each `scene` verb. Every entry carries the profile it belongs to,
with `core` for Core, and the document and heading that specify it. It is
generated from the runtime.

The `cartridgeMembers` section is a declarative contract, separate from the
generated prelude globals. It records the Core 1.1 `cartridge.droid` members
and `cartridge.onViewportChanged` callback with their specifying documents; it does not assert an implementation exists.
A client MUST advertise only the version it actually implements.
