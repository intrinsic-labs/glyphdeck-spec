# Droid API — v2 (Core 1.1, normative)

This document specifies the `cartridge.droid` addition to Core 1.1. Other
Core 1.1 additions, including a device-sized display, may be specified
separately. MUST, MUST NOT, SHOULD and MAY express requirements. All numeric limits in this document are normative.
The manifest format remains 1. No optional profile, network, language model,
audio output, animation or 3D is required. A text menu, glyph marker and
synchronous callbacks MUST provide the same gameplay effects and timing.

This is the contract for a Core 1.1 implementation. Publication of this spec
or a DevKit mint does not itself make an existing runtime conformant.
`cartridge.context()` remains unchanged. A cartridge declaring 1.0, including
one omitting `spec`, MUST retain legacy hint and event behavior and MUST NOT
register this API. A 1.0 client MUST refuse 1.1 before evaluating any script.

## Manifest policy

A 1.1 cartridge MAY declare:

```json
"droid": { "version": 2, "mode": "full", "required": true, "gates": ["west-gate"] }
```

`droid` MUST be an object with only `version`, `mode`, `required`, `gates`, `reason` and
`budgets`. Omission on a 1.1 cartridge means `{mode:"full",required:false,gates:[]}`.
New integrations MUST set numeric `version:2`. This versions the droid contract
within Core 1.1 independently of device display. A v1 validator rejects this
unknown key. Reject any other explicit version. Unversioned declarations may
still use the common subset without body or voice. Remove obsolete offer
timing fields and migrate relation and player verbs before loading.
A present block MUST have an explicit manifest `spec: "1.1"` or a later
supported 1.x minor.

- `mode` MUST be `full` (default), `score-only` or `disabled`.
- `required` MUST be boolean (default false). `gates` MUST be an array of
  unique stable identifiers (default empty). A nonempty gate list requires
  `required:true`; `required:true` requires a nonempty gate list.
- Only `full` permits required play or gates. Contradictory manifests MUST be
  rejected during validation, packing and loading, before scripts execute.
- `reason`, when present, MUST contain 1–256 UTF-16 code units, with at least
  one non-whitespace character. `score-only` and `disabled` MUST supply it.
- `budgets`, when present, MUST contain only keys from the budget table,
  each a positive safe integer no higher than its ceiling. Omitted keys use
  the ceiling. These are lower author-selected limits, never permission to
  exceed Core limits. Gate declarations MUST fit the selected gate budget.

Full mode supports the entire seven-action vocabulary; empty target sets
mean unavailable now, never an omitted action. Score-only permits only
`keepScore` and score reactions: no hints, naming or world actions. Disabled
permits none. Muting speech or animation MUST NOT disable assistance.
Before launching a required cartridge with actions disabled, the client MUST
explain the requirement and offer enable or back; it MUST NOT start play.

## `cartridge.droid`

A 1.1 cartridge that omits both the manifest `droid` block and the
`cartridge.droid` member does not use droids: no controller runs and no
droid behaviour is offered. If either is present, the member is required.
When present, the member MUST be an object with `assets`, `regions`, `puzzles`, `tools`,
`read` and `core`, and MAY include a synchronous `answer` callback. The four declarations are arrays (empty allowed); `read`
is a synchronous function; `core` is an object keyed by core action names.
Registration occurs after script evaluation and before reset. Declaration
identities and schemas MUST remain immutable until ejection. Functions live
only in effect/cancel adapters, `read` and `answer`; declaration data MUST be bounded
JSON. Unknown declaration fields MUST be rejected, except optional
`description` strings of at most 256 code units on tools.

IDs MUST match `[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}` and are case-sensitive.
Ordering MUST use ascending ASCII code unit order, never locale order.
Coordinates MUST be finite 2-element number arrays in cartridge world units;
3D games MUST project their navigation plane into this space. All JSON
numbers MUST be finite; integer fields MUST be safe integers. JSON strings
are measured in UTF-16 code units, byte limits in UTF-8 after JSON.stringify.
Prototype keys `__proto__`, `constructor` and `prototype` MUST NOT be fact,
parameter or schema keys. Facts are scalar JSON values (null, boolean,
number, string of at most 256 code units). Equality is strict scalar equality;
a missing fact never equals anything, including null.

### Budgets

| Key | Ceiling | Applies to |
|---|---:|---|
| regions | 64 | region/trigger contexts combined |
| tools | 128 | maker tools, excluding core adapters |
| entities | 256 | snapshot entities |
| snapshotBytes | 65536 | complete serialized snapshot |
| offers | 32 | offers across all active contexts, before filtering |
| assets | 256 | asset descriptors |
| puzzles | 64 | puzzle declarations |
| gates | 64 | manifest and registered gates |
| parameters | 16 | parameters per tool |
| preconditions | 16 | predicates per tool |
| tags | 16 | tags per descriptor |
| facts | 64 | facts per snapshot or context |

Each context MAY declare at most 32 offers. Each puzzle MUST declare at most
4 hints, at most one per rung. Tags MUST be unique IDs. All ordinary strings
MUST be at most 256 code units; identifiers at most 128. JSON nesting MUST
NOT exceed 5 containers per declaration (each declaration root counts as 1); arrays/objects MUST NOT exceed
256 entries except where a tighter limit above applies. Total serialized
static declaration data (callbacks excluded) MUST NOT exceed 65536 bytes.

Oversized declarations MUST fail registration, never truncate. Packing MUST
validate manifest budgets and gate counts without executing cartridge code.
Static declaration schema checks MUST enforce the ceilings; runtime
registration MUST apply the same checks to actual declarations. Packing
cannot prove declarations computed by arbitrary JavaScript valid or gameplay
solvable. No client may silently drop a required tool to meet a budget.

## Observation and assets

`read()` MUST return `{world, player, entities, facts, body?, voice?}`. `world` is a stable
world ID, including seed for generated worlds. `player` is `{position:[x,y]}`.
Each entity is `{id,asset,position,visible,targets,condition?}`: `asset` names
an asset ID; `visible` is boolean; `targets` is an array of unique core/tool
names currently permitted for this entity. `condition` is a scalar fact
record. IDs MUST be unique within their array. An absent observation field,
unknown asset, duplicate entity, invalid value, throw or excess budget MUST
reject the whole observation with a `reject` trace record whose
`reason` is `"observation-invalid"`, suppress new actions that
tick and cancel active jobs with reason `observation-invalid`. It MUST NOT
fault the cartridge or reuse stale facts for a new action.

An asset is `{id,label?,kind?,size?,mood?,dangerous?,tags?}`. `label` is the
canonical name, not droid dialogue. Defaults are absent label, unknown kind,
unknown size, unknown mood, `dangerous:"unknown"`, empty tags. Unknown is a
lack of knowledge and MUST NOT be inferred as safe.

| Field | Values when supplied |
|---|---|
| kind | object, creature, plant, structure, place, effect, sound |
| size | small, medium, large, huge (relative to player) |
| mood | neutral, welcoming, eerie, hostile, playful |
| dangerous | yes, no, unknown |

Every asset is nameable by default. Live position, visibility, condition and
interaction permissions belong to entities. Invisible entities MUST NOT be
named, highlighted, targeted or disclosed in hints; only a declared scout
area may reveal them. An invisible entity MAY appear in `read()` for internal
invalidation checks but MUST NOT enter player-visible observations. Scout
results change cartridge knowledge through ordinary game state; the next
`read()` MUST explicitly mark newly revealed entities visible.

## Body and voice

Full v2 requires one `body:{position:[x,y],goal?:[x,y]}` and permits
`voice`. Both are forbidden otherwise. Use player world units. Move this
single body toward its current goal during update(dt) under the game's
travel and reach rules. A started command owns it until completion or
cancellation (busy). Otherwise it is free, even while following the player.
Reserve on departure, apply physical work only within reach and release on
completion or cancellation. No second body, distant interaction, charge or
time lock. A droid can enable a step but MUST NEVER decide or execute a
player's solution. Test this by withholding the decisive player input.

The cartridge alone determines the in-world droid's appearance. It MAY
draw any sprite, glyphs or animation from position, current job, mood or
cue. Hosts MUST NOT draw a droid body over the game. Markers indicate
locations or subjects and never stand in for that body. A helper renderer
is optional and replaceable. The host owns the separate console face.

Optional `voice:{id,seq,lines,tone?,name?,remember?,nudge?}` is a presentation
snapshot, never a hint or command. Use an ID and nonnegative safe integer
sequence, changing seq for each beat or reaction. Supply one or two plain
lines (ask prompt rules, 46 units each). With tone use one line. The host
prepends a personality line for ready, effort, thanks, again, clever or
started. An optional name is a visible entity ID the host may nickname.
A remember ID permits replacing {name} with a nickname already seen this
run in this world (fallback “our friend”). {hints} is the number of delivered
rungs this run. Hosts may substitute {help} with their help gesture. An
optional true nudge asks the host to offer help once instead of reading the
lines aloud. Keep the actual guidance in lines for the next tap. No spoilers,
markup, input fields or gameplay dependence on narration. Sample once per
decision, latest wins. Present a changed cue once, below open choices and
requested replies. Reset presentation memory on reset or a decreasing seq.
Invalid body or voice rejects the observation.

## Explicit input and assistance

The frozen Core 1.1 global `droid.assist` is the insertion setting
`manual` (default, including headless) or `auto`. Record it for replay.
It selects presentation only. A face tap or equivalent host control is
explicit intent. Manual opens a menu of eligible offers (including all
nonautomatic ones), available puzzle hints, naming and cancellation with
current status. Auto directly requests the first eligible nonautomatic
offer, else the first visible unfinished puzzle in declaration order, else
repeats current guidance or describes travel, work or readiness. While busy
report the job instead of restarting it. Always respond, including during
a pending request. An open ask takes precedence in both modes.

Record the resolved selection as `{tool,args,offer?}` (offer is the JSON
string of [context ID, zero-based index], recheck binding and when),
`{puzzle:id}`, `{cancel:true}`, a name selection by entity ID, or an ask
answer. Headless steps wrap commands as `{at:frame,droid:selection}`.
Policy changes use `{enabled:boolean}`. Only deliberate player input may
submit work as player. Speech, stalls and hint presentation never do so.

## Core actions

Arguments MUST be exact objects with only the listed fields. A target entity
MUST be visible and list the action in `targets`, except `scout` addresses a
region ID. A missing, stale or inapplicable target yields
`blocked` with `reason:"no-target"`, without an effect.

| Action | Arguments | Required behavior |
|---|---|---|
| ping | `{position:[x,y]}` | Show a location/route marker for 1000 ms of simulation time. Default client effect. |
| highlight | `{target:entityId}` | Mark that entity for 1000 ms. Default client effect, tracking its position. |
| scout | `{target:regionId}` | Invoke adapter only for a region with `scout:true`; reveal only permitted knowledge. |
| switch | `{target:entityId,operation:"press"\|"hold"\|"release"}` | Use ordinary reach/interaction rules. Hold MUST start a job with cancellation cleanup. |
| carry | `{target:entityId,destination:[x,y]}` | Use ordinary inventory, movement and reach rules; reserve/release the item. |
| distract | `{target:entityId,durationMs:integer}` | Apply attention rules; duration MUST be 100–10000 ms inclusive in multiples of 100. |
| keepScore | `{counter:id}` | Track that declared counter; never invent progress or award points. Default client effect. |

`core` MAY override ping, highlight and keepScore with adapters. World actions
MUST have an adapter to be offered. Absent adapters yield `blocked` with
`reason:"unavailable"`. Each adapter is `{effect,cancel,automatic?}` with synchronous
functions; `automatic` is boolean, default false on world actions and true on
ping, highlight and keepScore even when overridden. A counters-only
keepScore declaration uses the default effect. True MUST assert the same
reversible, resource-free, non-spoiler conditions as maker tools below; `cancel` MAY be omitted only when `effect` never returns started.
`core.keepScore` MAY additionally declare `counters:[{id,unit}]` (at most 16,
unique IDs, nonempty unit string). Absent counters means no score targets.
`events.emit('scored',{counter,points})` updates the matching counter exactly
once per event; points MUST be finite. Legacy scored payloads remain legacy
telemetry and MUST NOT guess a counter. Selection of a counter does not reset
it; reset clears counters. All action effects MUST be externally observable
as state changes or a text/glyph affordance, including on text-only clients.

## Maker tools and schemas

A tool is `{name,parameters,preconditions,effect,cancel?,automatic?,description?}`.
Names MUST start `game.` and be unique IDs, never shadow core actions.
`automatic` defaults false. True asserts the action is reversible,
resource-free and reveals no solution. Spending scarce resources, committing
a route or disclosing instructions MUST require an explicit player request.
The controller MUST NOT interpret descriptions as executable plans.

`parameters` maps required parameter names to the following closed schemas.
All parameters are required; unknown arguments MUST be rejected. No arrays,
nested objects, coercion, default values, regex, executable expression or
remote reference is permitted.

| type | Required schema fields | Validation |
|---|---|---|
| string | minLength, maxLength | integers, 0 ≤ minLength ≤ maxLength ≤ 256 |
| number | min, max | finite bounds, min ≤ value ≤ max |
| integer | min, max | safe integer bounds and value, inclusive |
| boolean | none | actual boolean |
| enum | values | 1–16 unique scalar values, exact equality |
| entity | kind | visible current entity ID whose asset kind or tags contain the kind ID |

`preconditions` is an array of `{fact,equals}` predicates, ANDed. Offers MAY
add one `when` predicate with the same shape. The client MUST validate all
arguments, current targets and preconditions immediately before effect
invocation, against that tick's merged facts. Failure returns `blocked` with
`reason:"unavailable"`, `"arguments"`, `"no-target"` or `"precondition"`,
in that order. Adapter availability MUST be checked first, before arguments,
targets or preconditions.
No effect runs on failure. A callback MUST recheck game-specific contention
and return blocked rather than throwing for ordinary refusal.

## Commands, completion and cancellation

The client calls `effect(args,command)` with an immutable copy of validated
arguments and `{id,atMs,source}`. Source is `player` or `automatic`. IDs are
`epoch:sequence`: positive safe integers, epoch incremented on reset,
sequence incremented for every new command. Both start at 1 on insertion.
The pair MUST NOT be reused during insertion. Exhaustion MUST refuse new
commands with a diagnostic rather than wrap. At most 1 job is active.

Effects MUST synchronously return `{status:"done",id}`, `{status:"blocked",id,
reason}` or `{status:"started",id}`. Blocked reasons are IDs and MUST NOT be
displayed as cartridge-authored dialogue. Done is terminal; started advances
only through normal `update(dt)`, never promises or timers. A held switch or
reserved object MUST return started until released or delivered.

Jobs finish with `events.emit('droid.done',{id})` or
`events.emit('droid.blocked',{id,reason})`. These reserved events MUST be
consumed as structured control messages, never raw companion text. Completion
is applied at the next decision tick before new selection. Unknown, duplicate
or already terminal IDs MUST be ignored with diagnostics. A duplicate command
with identical ID, tool and arguments MUST return its cached result without
calling effect again; reuse with different contents MUST be rejected as
`id-conflict`. The client MUST retain results for the current epoch, up to
4096 commands; after that it MUST refuse new commands as `command-budget`
until reset. Old epochs MUST be rejected as `stale-command` without effects.

Cancellation MUST call `cancel({id,reason,atMs})` exactly once before retiring
a started job, and MUST release held switches, reservations and temporary
attention changes. Reasons are `player`, `preempted`, `player-died`, `reset`,
`ejected`, `target-invalid`, `observation-invalid` or `hidden`. Cleanup MUST run
before reset/shutdown and before any new effect. A release request for an
actively held switch cancels that job first. Death (`playerDied`), reset,
ejection, target deletion/invisibility, lost preconditions, or hiding the page
MUST cancel. Region exit alone MUST NOT cancel a valid job. Explicit player
commands MAY preempt; automatic offers MUST NOT preempt a started job.

A thrown effect/cancel callback, promise return, malformed result or missing
cancel for a started job MUST fault like a game-changing lifecycle callback.
The client MUST attempt cancellation once on an active job before stopping
for another fault; a failing cancel MUST NOT be retried. No observation fault
may become a game fault. Diagnostics MUST be deduplicated by code and source
ID until reset; exact traces MUST retain every rejection and terminal result.

## Regions, triggers and priority resolution

A context is `{id,priority,bounds?,when?,parent?,mask?,facts,offers,scout?}`.
Priority is an integer from -32768 to 32767, default 0. Bounds are
`{min:[x,y],max:[x,y]}` with min strictly below max on each axis. Membership
is **min inclusive, max exclusive** on both axes. A context with bounds
and when requires both; one without bounds MUST have when (a trigger).
`scout` defaults false. Parent is another context ID. The parent graph MUST
be acyclic. A child is active only when its own conditions AND every ancestor's
conditions match. There is no implicit geometric nesting or inherited priority.

At a tick, evaluate conditions against snapshot facts only. Then sort active
contexts by descending priority, then ascending ID. Visit in that order:
first definition of a fact wins; snapshot facts are the lowest-priority
fallback. `mask` is an array of fact IDs (at most 64); the first mask or value
for a key wins, and a winning mask makes it absent even from snapshot facts.
Inheritance means ancestor facts and offers remain candidates; each active
context contributes exactly once, never once per descendant. A child overrides
its parent only through priority/ID order, or masks in that same order.

An offer is `{tool,args,when?}`. Preserve array order.
Evaluate at most 32 live offers across the sorted contexts **before** applying
when, target or schema filtering. Excess live offers rejects the
observation; it MUST NOT silently trim lower-priority required play. First
eligible automatic offer wins. Core ping, highlight and keepScore are
reversible automatic actions. Other core actions require an adapter declaring
`automatic:true` to run automatically; otherwise they MUST require an explicit
request. Maker tools use their declared automatic eligibility.

Compare the active ID set to the preceding valid tick. Record exits first,
then entries, each ascending ID, including the first tick's entries. These
are trace records, not cartridge callbacks; they MUST NOT mutate game state.
An invalid observation emits no region transitions and clears membership;
the next valid tick records entries afresh. A region exit removes its offers
immediately, but leaves an already valid job alone. A scout target is a
declared scout region, distinct from the context offering the trip. It need
not contain the player. Guard scene-specific reach in the adapter.

## Simulation and decision order

The controller MUST use integer simulated microseconds, starting at 0 after
reset. Convert nonnegative finite dt in seconds using a fractional conversion
remainder initially 0: add `dt * 1000000` to the remainder, take
`elapsedUs = floor(remainder + 0.5)`, subtract elapsedUs from the remainder,
and accumulate elapsedUs using safe integers. The remainder MUST be retained
across updates so 30 or 60 equal subdivisions of a simulated second both
reach 1000000 microseconds; it is not a decision clock. Overflow or invalid dt
MUST fault. Process decision boundaries at 100000 microsecond
intervals (10 Hz), first at 100000. `atMs` is the boundary divided by 1000.

For updates crossing boundaries, the host MUST split simulation updates at
those boundaries, call cartridge.update for each elapsed segment, then run
the decision tick. It MUST NOT perform repeated catch-up reads of one final
state. An update with no crossed boundary makes no decision. Pausing freezes
simulation, decisions and durations. Hidden-page suspension MUST
suppress decisions/new assistance and freeze simulation; visibility is a
recorded input, and hiding cancels active assistance before suspension.

At every decision boundary the worker MUST, in order:

1. Apply queued cancellations and reserved completion events in emission order.
2. Read exactly 1 snapshot; validate it; cancel invalidated jobs.
3. Resolve contexts and record transitions.
4. Continue a valid active job; otherwise select the earliest queued explicit
   player request, otherwise the first eligible automatic offer.
5. Revalidate and invoke at most 1 new effect, record command/result.

Player requests MUST be FIFO; at most 32 may be queued. Overflow MUST reject
the newest request with `request-budget`. An explicit cancellation is cleanup,
not a new action. Non-cancellation player requests preempt an active job before
step 4. Invoke an automatic offer at most once per continuous eligibility
(context ID and index, including blocked attempts). Ineligibility, invalid
observation or reset rearms it. Skip already invoked offers when selecting
the next automatic offer. Explicit requests never consume or consult this
set. A different automatic offer can start at the very next boundary.

The same declarations, initial state, simulation segments, seeded game state,
input/visibility records and player requests MUST yield byte-identical ordered
action traces. Trace entries are JSON objects `{atMs,type,...}`; types are
`enter`, `exit` (context), `command` (id, tool, args, source), `result` (id,
status, optional reason), `cancel` (id, reason), `reject` (reason, including `"observation-invalid"`
for a rejected observation). Object key
order is irrelevant for comparison; array order and numeric values are exact.
Wall-clock time, render frequency, display-message arrival and personality
MUST NOT influence gameplay ordering. A client MUST NOT time-slice decisions
according to CPU milliseconds or randomize offer selection.

## Player choice prompts

Core 1.1 exposes a frozen `droid` global with `droid.ask({id,prompt,a,b})`.
Core 1.0 MUST NOT expose it. A cartridge opts in by registering the optional
synchronous `cartridge.droid.answer(reply)` function; a present non-function
MUST fail registration. Only full mode permits this callback. Ask data is
transient, bounded JSON, not a static declaration, offer, tool or gate.

`ask` accepts exactly the four required fields. `id` follows the ID grammar;
`prompt` is 1–46 UTF-16 code units; `a` and `b` are 1–12 each. Each text MUST
contain non-whitespace and MUST NOT contain control characters U+0000–001F,
U+007F–009F, U+2028–2029, or angle brackets. Text is literal, never markup,
interpolated code or an instruction to the controller. Invalid data returns
`{status:"rejected",reason:"ask-invalid"}` without opening a prompt.

Calls are valid after registration (including reset and update), with full
mode and a registered answer callback. Otherwise they return
`{status:"rejected",reason:"ask-unavailable"}`. At most one ask may be open.
A valid new ask while one is open returns
`{status:"rejected",reason:"ask-open"}`, including an identical repeat.
Accepted calls copy the data and return `{status:"accepted"}`. A cartridge
SHOULD ask once on entering a choice state, not on every frame. After registration, rejections
MUST produce a `reject` trace record with the named reason.

The host MUST keep the question visible on the droid display until answered
or cleared, ahead of ambient chatter. It presents two short plain-text lines:
the cartridge prompt, then a host-owned voice template such as
"tap me: left · twice: right". The template preserves both option labels
verbatim. Each droid frames the choices in character; it MUST NOT invent,
select or reorder options. A narrower display MUST fit both complete lines in its readout without
clipping or hiding an option; the reference player scales the readout type
only when needed to fit. No text field is offered.

While an ask is open, a single face tap chooses A, a double tap chooses B,
and a 600 ms hold dismisses. The double-tap window is 300 ms after the first
release; a single answer waits only this window. A second press within the
window reserves the gesture until release or hold; its release chooses B,
its hold dismisses. Cancellation cancels the gesture without answering.
These gestures MUST replace menu/consult behavior while the ask is open.
Keyboard and gamepad MUST use the host's existing droid/menu control with
identical single/double/hold semantics (reference player: M/Escape and
Start/Select). Hosts SHOULD provide their existing haptic feedback and an eye
reaction. Gesture timers resolve player intent only; they never drive simulation.

Resolved input is recorded as `{id,answer:"a"|"b"|"dismissed"}` and queued
through the controller's player input path. At the next decision boundary,
in step 1 alongside other queued controls in FIFO order, the controller MUST
clear the ask, record an `answer` trace and deliver exactly one immutable
reply to `cartridge.droid.answer`. Clearing precedes the callback, which MAY
open the next ask. Throws or promise returns fault as effect callbacks do.
Unknown IDs, invalid answers or duplicate queued replies MUST be rejected
as `ask-answer-invalid`, without delivery. Recording and replay use semantic
answers, never wall-clock gesture durations. Headless input scripts use
`{at:frame,droid:{id:"which-way",answer:"a"}}` (or `b`/`dismissed`).

Acceptance records `{atMs,type:"ask",id,prompt,a,b}`; delivery records
`{atMs,type:"answer",id,answer}`. These join the deterministic trace grammar.
Reset, ejection and quit-to-title clear the open ask and pending answers
without delivering a reply; pause and hidden-page suspension preserve it.
Pausing defers queued answers until simulation resumes. Disabling droid
actions does not answer or remove a player question. The droid MUST NEVER
answer automatically. An answer is player input and MUST NOT satisfy a
required gate; required gates still require successful droid world effects.

## Hints and escalation

A puzzle is `{id,kind,solvedWhen,hints,gate?}`. Kinds are `locate`, `route`,
`mechanism`, `sequence`, `timing`, `resource`, `cooperate`. `solvedWhen` is a
fact predicate. Each hint has level, visible target ID and optional boolean marker.
Levels in order without duplicates are notice, relate, instruct and assist.
Only relate adds a visible other ID and relation. The closed vocabulary
lets hosts localize grammar without interpreting arbitrary IDs. Spatial
relations above, below, beside, left-of, right-of, near and behind describe
target relative to other. The remaining predicates are leads-to, powers,
opens, follows and paired-with (a cooperating pair).

Only instruct and assist add actor and action. For droid use a registered
action name. For player use turn, push, pull, press, hold, carry, switch,
jump, inspect, move, collect or use, optionally with button a, b, x, y, l1,
r1, l2 or r2. Preserve that input label. Player verbs need no adapter.
A true marker draws adjacent to the visible target for 1000 simulation ms,
tracking movement and replacing the previous hint mark. Never cover the
subject. Displaying any rung MUST NOT invoke an effect. Assist requires
a separate request using arguments from a current offer.

Each hint request MUST carry an explicit puzzle ID as `{puzzle:"<id>"}`;
the controller MUST NOT choose a puzzle implicitly. An unknown puzzle ID
returns no hint and MUST NOT change escalation.
The first explicit request for a puzzle returns notice, the next returns
relate, then instruct, then assist, skipping undeclared levels; repeated
requests at the final level repeat it. No request or a solved puzzle returns
no hint. A hint with hidden/stale targets MUST return unavailable and MUST NOT
advance escalation. Requesting a different unfinished puzzle ID resets the
ladder; within one ID, a false→true solvedWhen transition retires it, and a
true→false transition resets it to its first rung. Authors MUST use distinct
IDs for separately completed steps. Stalls/deaths MUST NOT advance a ladder;
automatic stall help MAY offer a request but MUST NOT disclose any rung.
Hints are typed meaning, never cartridge-written dialogue. Different droid
voices MUST preserve the exact target, relationship, actor and action.

### Required gates

`gate` is `{id,tool,solvedWhen}` on a puzzle; its ID MUST be listed in manifest
gates, tool MUST be a registered world-changing core action or maker tool,
and solvedWhen MUST equal the puzzle's completion predicate. Every manifest
gate MUST have exactly 1 registered gate. Gate interactions MUST require droid
command success, not player input or presentation. Registration MUST reject
undeclared gates, missing gate implementations and world interactions forbidden
by mode. A cartridge MUST enforce its ordinary game rules in the effect.
Conformance of a game claiming a required gate additionally requires a test
showing player-only input cannot open it and a real droid effect can.

## Persistent identity and names

Naming things is one droid's quirk, not every droid's: with any other, a host
gives no nicknames and uses declared labels. A cartridge MUST read well without
nicknames. Nicknames MUST be chosen by the droid. A host MUST NOT require or offer
free-text entry from the player for names. Names MUST NOT be reused within
the same `[droidId,manifest.id,worldId]` scope, including hidden entities.

Nickname storage MUST be outside cartridge saves and keyed by the ordered
tuple `[droidId,manifest.id,worldId,entityId]`, encoded without delimiter
collisions (for example a JSON array). Asset ID MUST NOT replace entity ID.
Array offsets, pooled slot indices and render handles MUST NOT be identities.
Names MUST survive reset, ejection and relaunch for that tuple; another droid,
cartridge, seed or entity MUST NOT inherit them. Canonical labels MUST remain
available beside nicknames wherever instructions could be ambiguous.

Makers MUST preserve IDs across updates or supply an explicit one-to-one
old→new entity ID migration within the same world. Duplicate destinations,
cycles or collisions with existing names MUST reject the entire migration
without data loss. Migrations MUST be idempotent and MUST NOT cross droid,
cartridge or world scopes. The host MUST expose only the current cartridge's
relevant names/facts to it. Presentation/naming randomness MUST use a separate
seeded sequence saved with memory; it MUST NOT consume gameplay randomness
or affect action selection. Clearing cartridge saves MUST NOT erase droid
memory without a separate player request. Accounts/transfer are not required.

## Deliberate authoring opt-out

Authoring tools MUST default new 1.1 projects to full integration. Selecting
score-only or disabled MUST show concrete integrations lost, offer score-only
before disabling, collect a reason and require typing the exact cartridge ID.
Tools MUST show and confirm the exact manifest change before writing it.
Non-interactive configuration MUST require explicit mode, reason and matching
ID; a generic yes flag MUST NOT suffice. Confirmation records maker intent,
not cryptographic authority. Agents MUST obtain explicit maker direction and
MUST NOT silently opt out through hand edits. Re-enabling full MUST require
only one deliberate action and MUST remove any obsolete opt-out reason.
This section specifies semantics; it does not require a particular UI layout.
