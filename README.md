# GlyphDeck cartridge specification

Start with [versioning and profiles](spec/cartridge-spec-v1.md). Read
[the manifest](spec/manifest-v1.md) before evaluating any scripts. Reject
unsupported versions and profiles before running a cartridge. Implement the
[Core runtime](spec/runtime-api-v1.md) in an isolated JavaScript environment
and expose only the documented capabilities. Use [the index](spec/cartridge-spec.json)
to find the contracts for each profile and [the API inventory](spec/api.json)
to check names and members.

## Check an implementation

These are portable inputs and expected outputs. Use your own runtime as the
test driver. Keep the expected files unchanged and report skipped profiles.

* **Core** — For each case in each group in `conformance/droid/cases.json`,
  feed the input to the indicated operation and compare the result to
  `expected`. For device displays, replay `conformance/viewport/resize-sequence.json`
  and the probes, checking the resolver table, lifecycle and frame grids in
  `conformance/viewport/expected/`. Try the sample cartridges at different sizes.
* **Scene3D** — Evaluate each `conformance/scenes/*.scene.js` with a fresh
  `scene` global at 72×24 unless the scene specifies otherwise. Compare
  coverage and foreground codes exactly to the corresponding
  `conformance/expected/*.fg.txt` (a dot is uncovered). Preserve trailing
  spaces in `*.chars.txt`. Document any glyph refinements under the
  [Scene API tolerance rules](spec/scene-api-v1.md).
* **Audio** — Render `conformance/audio/cases.json` using the specified sample
  rate, seed, skip and sample count. Compare signed PCM16 to the files in
  `conformance/audio/expected/` within the stated tolerance. If there is no
  right-channel file the channels must match. Check the variation sequence
  against `rotation.txt`. See [conformance randomness](spec/music-v2.md#conformance-randomness).

The fixtures specify observable results. The audio instrument and effect
tables and the exact sky sampling algorithm are outside this distribution.
The documents alone cannot reproduce those fixtures exactly.

The [license](LICENSE) covers this specification and its fixtures.
