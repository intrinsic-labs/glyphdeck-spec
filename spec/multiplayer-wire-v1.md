# Local Multiplayer Wire Protocol — v1 / Protocol v3 (normative)

Defines the cartridge `multiplayer.*` / `multiplayer.match.*` contract, wire messages, limits, and 2-phase commit match launch shared by iOS, Android, and Web PWA players.

---

## 1. Capability gate

A cartridge must declare `"capabilities": ["multiplayer"]` in `manifest.json`.
- **Undeclared:** `multiplayer` and `multiplayer.match` exist as frozen objects of the same shape, and **every** method throws `Error: multiplayer.<name>: this cartridge did not declare the "multiplayer" capability in its manifest`.
- **Declared:** grants the full synchronous API below.

---

## 2. Cartridge JS API

- `multiplayer.setName(name)` — sets local display name (trimmed, ≤24 chars; only takes effect when `phase === 'idle'`).
- `multiplayer.host()` — advertises a session for up to **8 devices** total (host + 7 clients).
- `multiplayer.browse(mode?)` — discovers advertised sessions matching this `cartridgeId`.
- `multiplayer.join(sessionId)` — connects to a discovered host.
- `multiplayer.stop()` — tears down transport, cancels any active match launch, clears peers/inbox, returns to `idle`.
- `multiplayer.status()` → `{ role: 'none'|'host'|'client', phase: 'idle'|'browsing'|'hosting'|'connecting'|'connected'|'failed', localID, localName, error }`.
- `multiplayer.sessions()` → `Array<{ id, name }>`.
- `multiplayer.peers()` → `Array<{ id, name, isLocal }>`.
- `multiplayer.send(payload, options?)` or `multiplayer.broadcast(payload, options?)` — sends any JSON-compatible value (including primitives). Client→host; host→broadcast to all joined clients. Drops silently on limit violation or rate limit.
- `multiplayer.poll()` → `Array<{ from, payload }>` — drains the bounded (256-entry, oldest realtime first) inbox. On **host only**, peer joins/leaves are interleaved as `{ from: peerID, payload: { kind: 'peerJoined' | 'peerLeft', id: peerID } }`.
- `multiplayer.match.start(config)` — host-only 2-phase commit launch.
- `multiplayer.match.status()` → `{ phase: 'idle'|'preparing'|'committing'|'ready'|'failed', acknowledged, total, error }`.
- `multiplayer.match.take()` → returns the synchronized `config` once per device when `ready`, else `null`.
- `multiplayer.match.cancel()` — aborts an in-flight launch without closing the session.

---

## 3. Transport & discovery

- **Native (iOS / Android):** TCP with `TCP_NODELAY`, newline-delimited (`0x0A`) JSON frames, Bonjour/mDNS service type `_glyph-mp._tcp`.
- **Web PWA, trusted/test network:** WebSocket endpoint `/__glyph/mp` acting as a thin session-discovery and connection-multiplexing relay.
- **Web PWA, public:** host-to-client WebRTC DataChannels in a star topology. The control channel is ordered and reliable. The host owns the game and relays gameplay to clients exactly as it does over the trusted relay. A Cloudflare Worker and hibernating SQLite-backed Durable Object provide discovery, six-symbol code lookup, and WebRTC offer/answer/ICE signaling only; gameplay never passes through the matchmaker.

The player selects the public path when a public matchmaker URL is configured. Otherwise it uses the same-origin relay. This transport choice does not change the cartridge API or Protocol v3 messages.

### Delivery and diagnostics (Web, DevKit 2.32)

`glyphdeck-v3` uses `{ordered:true}` for handshake, match signals and default payloads. After
a welcome with `realtime:true`, the joiner opens `glyphdeck-rt-v1` with
`{ordered:false,maxRetransmits:0}`. This prevents a legacy host from adopting the second channel as control.
If the second channel is unavailable, stamped payloads can use control with a 12 KiB queue limit.
Older v3 receivers ignore the extra stamp. Use reliable delivery for events, results and rematch. Legacy clients ignore extra send arguments.

For `{realtime:true, stream?:string}`, add `rt:{stream,seq}` to the payload envelope (also on the local relay).
Each connection direction accepts only strictly increasing positive safe integers per stream. Sequence gaps are legal.
A broadcast uses one counter shared across recipients. Use at most 16 streams of 1–64 characters per direction
(default `default`). The realtime channel accepts only stamped gameplay. Keep snapshots under 1 KB at 20–30 Hz.
WebRTC caps realtime frames at 12 KiB, buffered bytes at 24 KiB and pending state at one replaceable frame
per peer and stream. No cross-channel ordering is implied. Tag state with a match ID.

The cartridge-side `GKNet.predictor(initial, step, options?)` limits extrapolation to
`options.maxStallSec` seconds without a valid reconciliation (default 0.5, finite and
nonnegative). `predict(input, dt)` continues allocating input sequences after this limit,
but frozen time is neither simulated nor replayed. A valid `reconcile` restores the budget.
`packet(input)` allocates a fresh `{seq,input,dt:0}` without prediction or replay debt, for
games that track snapshot age themselves. Keep sending inputs while the host is stalled.

`multiplayer.stats()` returns a frozen address-free sample. `route` is host, srflx (including peer reflexive),
relay or null. `rttMs` is the selected pair's round trip in milliseconds or null. On a host, route and RTT
describe the slowest measured peer. `bufferedBytes` totals browser send queues. `snapshotHz` counts received
realtime messages per second. `droppedRealtime` and `droppedReliable` count observed local discards including
rate limits, stale sequences and replaced frames. They cannot measure packets lost in flight.

Studio uses the authenticated local relay. GET or POST `/__glyph/mp-lab` with JSON `{"preset":"bad-wifi"}`
(POST only) reads or sets one preset for all simulator clients. One-way delay, uniform jitter and loss are
off by default, good-wifi 15±5 ms / 0.2%, bad-wifi 80±25 ms / 3%, relay 140±30 ms / 1%.
Reliable loss simulates a retry and preserves order. Discovery is unaffected.

### Public matchmaker behavior

A host whose eight places are taken answers a join with `decline` and `"reason": "full"`, which the matchmaker passes on in `joinDeclined`; the joiner reports `Lobby is full`. A match launch that fails or is cancelled lists the lobby again under a new code. A console that is paused or hidden does not acknowledge a new `matchPrepare`; the host's retries reach it if it returns before the launch times out.

Every hosted lobby receives an unused six-symbol code over the alphabet `A B X Y` (`4^6` possible codes). A browser may discover only lobbies for the same cartridge and **network key**, but code lookup is global so friends on different networks can connect. The network key is a salted SHA-256 hash of `CF-Connecting-IP`; IPv6 addresses are reduced to their /64 before hashing. The salt and raw address are never stored in the Durable Object or logged by the application.

A public host sees `status().code`. Browsers see `supportsCodes` and, during capture, `codeEntry` (possibly empty).
Use `browse("nearby")` to begin with list controls, or `browse("code")` to enter a code even with nearby sessions.
On a keyboard the letters A, B, X and Y are typed as they are read, and Backspace takes one back, or cancels when there is none; in the list, A, B and X press the buttons of those names. Cartridges need do nothing for this.
X opens capture from the list and after dismissal. That press is consumed. Discovery never interrupts a partial code.
By default, while a public browse has no discovered sessions, the console captures ABXY presses into six code slots. A valid code puts the host first in `multiplayer.sessions()`; capture then ends so the cartridge's ordinary A-to-join flow continues unchanged. L1 clears a partial code. L1 on empty slots cancels code capture, after which the cartridge's B-to-back input works normally. A wrong code clears the slots. After ten wrong codes from one network key in a rolling minute, further wrong attempts are refused until the window resets.

The matchmaker always supplies `stun:stun.cloudflare.com:3478`. When Cloudflare Realtime TURN credentials are configured, it also gives each join 10-minute TURN credentials, including between consoles that share a public address (a direct route is still preferred). A host of a same-network game sends `"localOnly": true` with its `host` message, and the matchmaker never issues TURN credentials for that lobby; a missing field means the lobby is open to anywhere. Signaling for a joiner is discarded after that joiner's DataChannel opens. From then on the game does not depend on the matchmaker: a console ignores `joinerLeft` for a peer whose DataChannel is open, and `hostLeft`, `joinDeclined` and `error` once its own is. A peer connection that reports `disconnected` has 6 seconds to recover before it counts as gone; `failed` counts at once. When the matchmaker closes an idle browsing socket, the console reconnects after a delay that grows from 1 to 30 seconds, and waits while the page is hidden. A direct connection that cannot be established without configured TURN fails visibly through the player droid.

### Same-network play

A game whose manifest says `"multiplayer": { "network": "local" }` plays only between consoles on
the same network, usually one Wi-Fi. The cartridge API, lobby and codes are unchanged. The console
still uses the matchmaker to introduce players, so everyone needs internet access to start, and then
connects directly: it asks for no STUN or TURN server and neither sends nor accepts a candidate
that is not a `host` candidate with a `.local` name or a private address. A code from another
network finds the lobby and then fails with `status().error` of `Join the same Wi-Fi to play`, which the
player droid also says. Networks that keep devices apart, such as many guest and hotel networks,
cannot host this kind of game. A relay (test devices and Studio) lets such a game be hosted or joined only where it can tell the device shares its network: its own machine or a private LAN address, and on a test relay also clients that share one public address or IPv6 /64. Through a tailnet it cannot tell, and refuses, saying so. Players that predate DevKit 2.35 ignore the field.

### Web relay behavior

The relay scopes discovery and joining by a **network key**. A browser can list or join only
sessions whose key matches its own. The key is the browser's socket IP, except that a socket
connected from loopback is treated as the one trusted local reverse proxy and uses the
**rightmost** `X-Forwarded-For` hop (the address that proxy appended; anything to its left is
client-controlled). A header that is present but unparseable refuses the connection. Loopback,
IPv4 addresses in Tailscale's `100.64.0.0/10` range and IPv6 addresses in
`fd7a:115c:a1e0::/48` all map to the shared key `tailnet`; other IPv4 addresses use their
normalized IP, and other IPv6 addresses (IPv4-mapped forms unwrapped, case-folded) use their
/64 prefix. `X-Forwarded-For` from a non-loopback socket is ignored; a socket with no address
is refused.

This relay serves trusted/tailnet networks and is not deployed to the public internet. It is nonetheless hardened against hostile clients. On upgrade, an `Origin` header, when present, must
match the request's `Host` (or `X-Forwarded-Host` from the loopback proxy), with the same scheme
where the relay can tell it (its own TLS, or the loopback proxy's `X-Forwarded-Proto`), or be on a configured
allow-list or the upgrade is refused with 403. Limits, all per process unless stated:
2048 sockets, 64 sockets per network key, 16 hosted sessions per network key, 7 clients per
session (host plus 7 is the 8-device maximum), `sessionId` and `cartridge` 1 to 64
characters. Each connection has a token bucket of 900 msg/s (burst 1800) and 4 MiB/s (burst
8 MiB) of frame bytes, checked before any JSON parsing; a peer over it receives
`{ "relay": "error", "reason": "Rate limit exceeded" }` and is closed. A peer whose outbound
queue exceeds 1 MiB is destroyed. The relay pings every 20 s and destroys a peer that sends
nothing (no pong) for 45 s, unlisting its session immediately. Refusals after the upgrade use
`{ "relay": "error", "reason": ... }`; refusals before it use HTTP 400/403/503. Messages nested deeper than 64 levels are refused and the connection closed. A connection
that joins a second session leaves the first, and may not join while hosting or host while
joined.

---

## 4. Protocol v3 wire messages

1. **Handshake (5 s timeout; unauthenticated sockets never count toward the 8-player cap):**
   - Client → Host: `{ "type": "hello", "version": 3, "cartridge": "<id>", "content": "<16-hex-fingerprint>", "id": "<peerID>", "name": "<displayName>" }`
   - Host validates `version === 3`, `cartridge` match, `content` fingerprint match, unique `id` of at most 64 characters, and authenticated peer count `< 8`.
   - Host → Client: `{ "type": "welcome", "host": { id, name, isLocal: false }, "peers": [...], "room"?: string }` OR `{ "type": "reject", "reason": "..." }` followed by close.
   - `room` is a random key the host makes for each lobby and sends only in `welcome`, so it is known to admitted consoles alone. A console may show its host page who is in the lobby by it; it never reaches the cartridge. A host that omits it is still a valid host.
   - A joiner MUST refuse a `welcome` whose `host.id` is not the session id it joined.
   - Peer ids are chosen by the joiner. A host that has seen an id leave its lobby SHOULD NOT present a later connection under that id to its host page as the same player.
   - Host broadcasts `{ "type": "peers", "peers": [...] }` to existing clients whenever the roster changes.
2. **Gameplay payloads:**
   - `{ "type": "payload", "from": "<peerID>", "payload": <json> }`
3. **2-phase commit match launch (`MultiplayerMatchCoordinator`):**
   - Host validates `config` structure AND encoded frame size (`<= 256 KiB`) before starting.
   - Phase 1 (`preparing`): Host sends `{ "type": "matchPrepare", "launchID", "participants": [...], "config": <json> }` every 500 ms (10 s timeout) until all participants reply `{ "type": "matchPrepareAck", "launchID" }`.
   - Phase 2 (`committing`): Host sends `{ "type": "matchCommit", "launchID", "participants": [...] }` every 500 ms until all participants reply `{ "type": "matchCommitAck", "launchID" }`.
   - Clients enter `ready` upon receiving `matchCommit` (after sending `matchCommitAck`); host enters `ready` once all `matchCommitAck`s arrive. Both report `acknowledged === total` when `ready`.
   - Abort: `{ "type": "matchAbort", "launchID", "reason" }`. If any client aborts or disconnects mid-launch, the host **must** broadcast `matchAbort` to all other participants. If the host disconnects, clients **must** immediately fail any in-flight launch.

---

## 5. Symmetric limits & rate limiting

Enforced identically on raw cartridge payloads on both sender and receiver:
- Max wire frame: **256 KiB** UTF-8
- Max cartridge payload: **128 KiB** UTF-8
- Max JSON depth: **24**, max nodes: **20,000**, max collection entries: **4,096**, max string length: **4,096**
- Rate limit (per direction and delivery class, token bucket): **90 msg/s** (burst 180) and **512 KiB/s** (burst 1 MiB)
- Inbox cap: **256 messages** (drop oldest realtime first, including the arriving frame, then oldest reliable)
