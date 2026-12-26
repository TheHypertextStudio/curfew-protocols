# @thehypertextstudio/curfew-protocols

Versioned wire-format contract shared by Curfew for macOS, Curfew for Android, the Curfew account and sync services, and generic callback adapters.

JSON Schemas in `schemas/` are the single source of truth. Codegen scripts emit TypeScript declarations (`generated/typescript/`), Swift `Codable` structs (`generated/swift/Sources/CurfewProtocols/`), and Kotlin/JVM `kotlinx.serialization` models (`generated/kotlin/`). All outputs are committed; downstream consumers do not run codegen.

Version `0.2.0` adds `UnlockRecordV1`: one history format for every early unlock and its reason, synced in the `unlocks` encrypted namespace. Version `0.0.19` added checkpoints: one definition and history format for the Mac's reflections and Android's checkpoints, synced in the `checkpoints` and `checkpoint_entries` encrypted namespaces. Version `0.0.18` added the work block provider contract: one event shape that calendar, Docket, scripts, agents, local callbacks and signed webhooks use to start, extend, describe or end work blocks, and the change and verdict shapes a device uses to judge every app, window, tab and Chrome profile against the block's context. Version `0.0.17` adds the work block start request that the Mac's CLI, local MCP server and loopback HTTP endpoint share, and registers the `curfew.start_work_block` MCP tool. A request can start or extend a block but never end or shorten one. Version `0.0.16` added the encrypted account schedule plaintext contract. It preserves all seven local-calendar rules, including retained day-off times, mode, optional work-hour limit and the current reserved exception. It excludes device-local enrollment, permissions, time zone and grant usage. Consumers must validate the schema before applying a decrypted schedule and enforce each device's existing schedule-change policy. This contract does not provide budget or complete settings synchronization.

## Remote-control contract

Version `0.0.13` includes read-only interactive preparation tools. `prepare_remote_lock`
accepts optional device IDs and a duration of 5–720 minutes and returns complete
bounded lock inputs. `prepare_remote_unlock` accepts optional target IDs, a reason,
and a duration of 5–60 minutes and returns a canonical `RemoteOverrideRequest`
restricted to `approval_required`. Both accept 1–32 unique canonical device UUIDs
when supplied. Consumers collect missing fields through standard MCP elicitation;
continuation state belongs to the MCP server, not the Curfew wire format.

Preparation does not queue commands, submit requests, approve unlocks, or grant
execution authority. Implementations must keep explicit execution and its existing
permission checks separate. The two preparation tools require device-read scope
plus lock-device or unlock-request scope respectively; execution still requires
its existing target-specific permissions. Existing machine tools are unchanged.
The additive tools can be removed from consumer discovery to roll back interactive
preparation without changing existing command contracts.

Version `0.0.11` adds `list_pending_remote_unlock_requests`, a bounded, paginated
list of request IDs belonging to the exact OAuth client. An MCP App can recover
pending approval and cancellation after its host discards local panel storage;
the existing caller-owned request lookup supplies the details for each ID.

Version `0.0.10` separates the reported Curfew enforcement phase from wake-campaign gate status. `list_devices` may carry a server-timed enforcement snapshot and a distinct owner-chosen remote-control alias; neither is a decrypted device name or schedule. The coordinator must require an explicit label and opt-in before allowing remote targeting.

Unlock authority now has two dimensions: approval-required versus separately granted direct access, and one named device versus all currently opted-in devices. `request_remote_unlock` accepts exactly one device under `curfew:unlock:request` plus `curfew:unlock:device`; `request_remote_unlock_all` accepts no caller-supplied IDs under `curfew:unlock:request` plus `curfew:unlock:all`. Direct use additionally needs `curfew:unlock:direct` and an exact bounded grant. Old tokens and clients need fresh consent; they do not inherit all-device authority. The three unlock creation/read tools share one closed lifecycle result containing the exact request, state, and any active override.

`get_remote_lock_command` accepts the caller's root request command ID and returns current, caller-owned per-device receipts. For lock-all, each receipt has a separate child command ID. A queued receipt does not prove that the target applied the lock.

## Remote-control contract in v0.0.9

Version `0.0.9` adds the signed result-acceptance proof required by the matching Curfew Sync and native-host implementations.

- `RemoteLockoutCommand` is the MCP-facing, strengthening-only request. Its closed target selector is either a non-empty, duplicate-free `deviceIds` array or `{ "allOptedInDevices": true }`; callers cannot mix the two forms. Generated Swift and Kotlin bindings expose `validated()` checks that reject absent, mixed, false, empty, or duplicate selectors before use.
- `curfew.lock.device` requires `curfew:lock:device` and accepts only explicit device IDs. `curfew.lock.all` requires `curfew:lock:all` and accepts no device IDs. Both accept only a fixed 5-minute to 12-hour lock duration and return the same closed, stage-specific per-device `RemoteCommandReceipt` shape: queued, delivered, applied, rejected, or expired records carry their required operational timestamp and outcome fields. Each exported input and output schema is independently compilable, including the lock-output receipt definition closure, so an MCP client may use a served schema without registering the registry root first.
- The coordinator resolves the all-device selector only against current account ownership and explicit remote-control consent, then creates one existing signed `RemoteLockCommand` transport envelope per eligible device. Native hosts still verify the audience, signature, expiry, replay nonce, and sequence before local enforcement.
- Proof-authenticated HTTP polling returns a bounded `RemoteCommandDeliveryBatch` containing the same cursor-bound signed-envelope frames used by the device WebSocket. Internal queue metadata never becomes a second device wire format.
- A successful terminal-result upload returns a short-lived `SignedRemoteCommandResultReceiptEnvelope`. Its ES256 payload binds the command, device, sequence, coordinator audience, and SHA-256 digest of the exact canonical result; the privileged daemon removes its durable result only after verifying that proof.
- No remote command can unlock a device, weaken a schedule, execute an arbitrary action, or bypass the device daemon.

## What's in v0.0.9

- `schemas/schedule.json` — mutually exclusive fixed-unlock and account wake-campaign release policies, explicit IANA timezones and DST resolution, legacy migration, and Curfew's anti-bypass application timing.
- `schemas/alarm.json` — alarm recurrence and selected devices plus a persisted scheduled/ringing/quiet/satisfied/overridden no-deadline campaign state machine.
- `schemas/callback.json` — product-neutral HTTPS callback definitions, polling policy, nonce-bound challenges and receipts, and post-verification replay/freshness dispositions.
- `schemas/unlock.json` — one record for every early unlock and its reason, whichever app, page or assistant opened it.
- `schemas/e2ee.json` — versioned AES-256-GCM encrypted records, writer counters, canonical AAD and ES256-P1363 signature inputs, RFC 9180 HPKE account-root-key envelopes, and recovery-key wrapping.
- `schemas/account.json` — privacy-minimal device public-key enrollment/revocation, minimal device/wake status, lifetime and subscription entitlements, per-client direct-unlock authorization, and audited 5–60 minute remote overrides.
- `schemas/mcp-tools.json` — the existing local registry plus account-scoped remote reads, reasoned unlock request/status/cancel, and the strengthening-only `curfew.lock.device` / `curfew.lock.all` tools with distinct scopes and closed target inputs.
- `schemas/mcp-app.json` — the `resources/read` HTML content shape, `ui://curfew/status-and-devices` URI, MIME profile, and `_meta.ui.csp` origins.
- `schemas/pending-request.json` — `MCPPendingRequest` envelope used to queue write requests between the local MCP binary and the Curfew app, including the `MCPWriteTool` and `MCPRequestStatus` enums.
- `schemas/device.json` — platform-neutral device descriptors, local remote-control eligibility, capabilities, and normalized status snapshots, including optional desk presence.
- `schemas/device-session.json` — enrollment plus RFC 9449-style proof-of-possession request shapes, including the short-lived coordinator nonce a device signs into its enrollment proof and the browser-approval response that follows it.
- `schemas/device-poll.json` — a bounded proof-authenticated polling response containing canonical remote-command delivery frames.
- `schemas/remote-command.json` — closed MCP-facing lockout command targets and receipts alongside coordinator-signed, replay-safe per-device lock commands, acknowledgements, results, and result-acceptance proofs.
- `schemas/oauth.json` — separate OAuth resource and scope authorities for native Curfew clients (`https://curfew-sync.hypertext.studio`) and remote MCP clients (`https://curfew-sync.hypertext.studio/mcp`). Native clients receive account, device, entitlement, encrypted-sync, and wake scopes but no unlock scope by default; MCP clients receive only the least-privilege read, lock, and unlock scopes they are granted.
- `schemas/sync.json` — authenticated WebSocket hello/welcome, status, delivery, cursor acknowledgement, result, and internal identity-assertion frames.

Version 0.0.9 keeps the cross-platform wake contract callback-gated while the package remains pre-1.0. Strengthening-only remote lock commands and their polling delivery frames are represented without adding any unlock command. Remote release remains a separate, reasoned, audited, time-bounded override and cannot masquerade as a lock command.

## Wire rules

- Instants are RFC 3339 UTC strings and timezone identifiers are IANA names.
- A scheduled day has one morning release authority. A wake-enabled day cannot also carry or edit a fixed unlock. DST gaps advance to the first valid instant; overlaps use the first occurrence.
- Stricter schedule changes apply at the next local midnight. Weaker changes wait at least 24 hours and cannot apply during an active lockout.
- The default alarm campaign rings for 120 seconds, stays quiet for 60 seconds, and repeats without a final deadline. Only a verified callback receipt or an authorized remote override can release the wake gate. An offline device remains locked rather than deriving a release from elapsed time.
- Callback requests are HTTPS POSTs with a fresh nonce and challenge time on every poll. HMAC input is RFC 8785 canonical JSON without `mac`; request and response keys are independently derived with HKDF-SHA256. Redirects, stale observations, invalid MACs, and replayed nonces fail closed.
- Account data uses a random 256-bit root key, domain-separated HKDF-SHA256 namespace keys, AES-256-GCM records with RFC 8785 AAD, low-S ES256 IEEE-P1363 device signatures, monotonic writer counters, and RFC 9180 HPKE device envelopes. Recovery wrapping has separately pinned HKDF/AAD inputs. Authentication recovery codes do not replace the Curfew Recovery Key.
- Schema identifiers are served only from `curfew-protocols.hypertext.studio`; this reverse-DNS service host is unrelated to the Android application ID.
- UUIDs are lowercase canonical strings. Cryptographic bytes are unpadded base64url.
- Platform and capability identifiers are open strings. Unknown values must survive decoding; behavior is granted by capabilities, never by an operating-system name.
- Desk presence is optional on a status publication, is one of `working`, `present_idle`, `absent`, or `unknown`, and carries its own observation instant. The four values mirror CurfewKit's `PresenceState` so a verdict written by the macOS app decodes unchanged: `working` is at the Mac and using it, `present_idle` is at the desk but not working (the only state a distraction nudge targets), `absent` means the camera looked and saw nobody, and `unknown` means there was no camera signal and the device declined to guess. The device crosses camera person-detection with HID idle locally and publishes only that verdict; raw sensor signals never cross the wire. A publisher that omits `presence` is reporting nothing about presence, which is not the same as `unknown`.
- Fixed remote locks are bounded to 5 minutes through 12 hours. An MCP all-device request is an authorization-time selector, never a broadcast envelope: the coordinator expands it only to explicitly consented devices, and unapplied signed per-device commands expire after five minutes.
- A device identity assertion binds the enrolled key to the hash of its short-lived, browser-approved device credential. The coordinator therefore refuses a remote-control socket or opt-in that proves only key possession. A device validates the signed account/device audience, key ID, issue/expiry times, nonce, monotonic sequence, idempotency key, status version, and schedule digest before enforcement.
- Replaying an idempotent command returns its current receipt without creating another command, so a client can observe the original command reach a terminal state. A valid new lock may extend but never shorten an active lockout.
- Compact JWS envelopes contain no adjacent payload, key ID, or identity claims. Consumers execute only claims decoded from a successfully verified protected header and payload.
- A user-session process cannot attest that the coordinator persisted a daemon result. Only a valid, short-lived coordinator JWS over that result's canonical digest authorizes removal from the privileged outbox.
- Generated Swift command/JWS/result types and Swift/Kotlin remote-lock target types expose `validated()` methods for trust-boundary checks that decoding alone cannot enforce.

## TypeScript consumer

```sh
pnpm add @thehypertextstudio/curfew-protocols
```

```ts
import type { DeviceDescriptor, RemoteLockCommand } from '@thehypertextstudio/curfew-protocols';
```

Draft-07 cannot express the alarm-duration arithmetic. Trust-boundary validators must register the generated custom keyword before compiling Curfew schemas:

```ts
import Ajv from 'ajv';
import { addCurfewProtocolKeywords } from '@thehypertextstudio/curfew-protocols/validation';

const ajv = addCurfewProtocolKeywords(new Ajv({ strict: true }));
```

The committed `.npmrc` routes this scope to GitHub Packages. Each developer,
CI job, and deployment environment supplies its own read-capable GitHub token
through user-level configuration or `NODE_AUTH_TOKEN`; credentials are never
committed. The shared Studio pipeline receives its token from GitHub Actions.

## Swift consumer

```swift
.package(url: "https://github.com/TheHypertextStudio/curfew-protocols", exact: "0.2.0")
```

```swift
import CurfewProtocols

let command = try RemoteLockCommand(json)
```

## Kotlin consumer

The generated JVM artifact uses package `studio.hypertext.curfew.protocols` and Maven coordinates `studio.hypertext.curfew:curfew-protocols:0.2.0`. The Android application ID remains the separate reverse-DNS identifier `studio.hypertext.curfew`.

Release artifacts are published to GitHub Packages at `https://maven.pkg.github.com/TheHypertextStudio/curfew-protocols`. Consumers must configure that repository with a GitHub Packages credential that can read packages.

```kotlin
implementation("studio.hypertext.curfew:curfew-protocols:0.2.0")
```

```kotlin
import studio.hypertext.curfew.protocols.WakeCampaign
```

Version `0.2.0` must be published before consumers can use these coordinates.

## Development

```sh
pnpm install
pnpm codegen     # regenerate TypeScript, Swift, Kotlin, and native golden tests
pnpm test        # schema and deterministic-codegen contract tests
pnpm typecheck   # also compiles the emitted .d.ts as a consumer would (no skipLibCheck)
swift test       # generated Swift decoder tests
pnpm test:kotlin # generated Kotlin compile and shared-vector tests
dotnet run --project tests/dotnet/CurfewProtocols.Decoder.csproj
```

`tests/vectors/v2-golden.json` fixes canonical callback, encrypted-record, HPKE, recovery, and signature bytes. TypeScript, Swift, and Kotlin independently derive or verify those values so a platform cannot hide incompatible canonicalization by signing and verifying only its own output.

Publishing runs through the shared Studio pipeline in `TheHypertextStudio/release-engineering`. A merge to `main` builds a candidate with the packed npm package and the staged Kotlin Maven publication, and promoting a reviewed candidate publishes both to GitHub Packages. Swift Package Manager consumes a `vX.Y.Z` release tag, which the shared pipeline does not create yet.

See `AGENTS.md` for the change discipline (every schema edit requires regen, test, version bump, changelog entry).

## License

MIT. See [`LICENSE`](LICENSE).

## Worktree setup

Run `./run setup` after creating a checkout. It installs the pinned Studio toolchain and this repository's dependencies. `./run check` runs the same checks as CI.

Unlock preparation targets exactly one device, matching `request_remote_unlock`; all-device unlock remains a separate command with separate authority.

## Deployment identity

Version 0.0.13 supports deployment-independent OAuth resources and MCP App policies. HTTPS shapes are structural; each consumer must enforce exact issuer, audience, resource, callback and CSP origin equality using trusted environment configuration. Schema IDs and scopes remain stable. Consumers must pin the exact matching 0.0.x release.
