# Changelog

All notable changes to `@thehypertextstudio/curfew-protocols` are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The supported pre-release series is `0.0.x`; every release requires exact coordinated consumer pins and migration notes for compatibility changes.

## [Unreleased]

### Added

- Describe nearby unlock in `docs/nearby-unlock.md`: the packets Curfew devices send each other over the local network, so a morning unlock arrives without the internet. Shared samples are in `tests/vectors/nearby-unlock.json`. No schema or generated type changes.

## [0.2.1] — 2026-12-28

### Added

- Add an optional nullable `platform` field (`"macos"`, `"android"`, or `null`) to `list_devices` output items in `schemas/mcp-tools.json`. It matches the platform enum convention in `schemas/work-block-provider.json` without changing the open-string `DeviceDescriptor.platform` contract in `schemas/device.json`.

### Migration

- Additive. Consumers may omit `platform` or send `null` for devices whose platform is not recorded. Existing `list_devices` producers and consumers remain valid without changes.

## [0.2.0] — 2026-12-26

### Added

- Define `UnlockRecordV1` in `unlock.json`: one record for every early unlock, with what was opened, on which devices, when, for how long, who allowed it and the reason. It covers unlocks made on a Mac or phone, on the account page and by an assistant. Shared fields use the names and limits `RemoteOverride` already has.
- Add the `unlocks` encrypted record namespace, so the service stores these records but can't read them.

### Migration

- Publish this version, then update Curfew Sync so it accepts the `unlocks` namespace, before either app writes unlock records. Older apps ignore them.
- Apps stop reason fields at 500 characters. `RemoteOverride` is unchanged.

### Changed

- Build the generated Kotlin/JVM artifact with Kotlin 2.4.21 and Gradle 9.9.2, the Studio standard toolchain.

## [0.0.19] — 2026-12-19

### Added

- Define checkpoints in `checkpoint.json`, one contract for every Curfew client. A `CheckpointDefinitionV1` is a short set of questions (rating, yes/no, choice or text) asked on chosen weekdays at a time, inside a window, at an interval, when the day starts or at bedtime. The Mac's morning and evening reflections are checkpoints with the `day_start` and `bedtime` triggers; Android's scheduled checkpoints use the time triggers.
- Define `CheckpointEntryV1`: one time a checkpoint was asked, its outcome, and each answer stored with its question as asked.
- Add the `checkpoints` and `checkpoint_entries` encrypted record namespaces so checkpoints and their history sync end to end encrypted.

### Migration

- Publish this version, then update Curfew Sync so it accepts the new namespaces, before either app writes checkpoint records. Older coordinators reject records in these namespaces; older apps ignore them.

## [0.0.18] — 2026-12-19

### Added

- Define `work-block-provider.json`, the contract every work block provider shares. Calendar, Docket, scripts, agents, local callbacks and webhooks all send the same `WorkBlockProviderEvent`: `started`, `extended`, `context_updated`, `ended` and `health`. A provider can end only a block it started without a planned end, and nothing shortens a planned block.
- Add `WorkBlockContext`: the block's title, details (a task description or event notes), required apps per platform, required sites by host and optional path prefix, and the Chrome profile the work belongs in.
- Add `WorkBlockPluginManifest` (`plugin.json`) for script, agent, callback and webhook plugins, and `WorkBlockWebhookDelivery`, an HMAC-SHA256 signed envelope with replay and freshness rules.
- Add `WorkBlockEnvironmentChange` and `WorkBlockVerdict`, the shapes a device uses to judge each app launch, window, tab and Chrome profile change during a block against its context.

### Migration

- Additive. Older consumers ignore the new schema. The Mac and Android apps adopt it by pinning this version; the 0.0.17 start request keeps working.

## [0.0.17] — 2026-12-18

### Added

- Define `WorkBlockStartRequest` and `WorkBlockStartResult` in `work-block.json`. The CLI, the local MCP server and the loopback HTTP endpoint on the Mac all accept the same request: a saved profile name and an end time. A request starts a block or extends a running one. The contract has no way to end or shorten a block.
- Register the local MCP tool `curfew.start_work_block` with the same input shape.

### Migration

- Publish this version before the Curfew app pins it. Older consumers do not offer the tool and ignore the new schema.

## [0.0.16] — 2026-11-10

### Added

- Define a versioned encrypted account schedule plaintext (`AccountScheduleV1`) with all seven local-calendar rules, saved off-day times, modes, work-hour limits, and reserved exception presence. Unknown fields and unsupported exception contents are rejected. Device-local permissions, identity, time zone, and grant counters are excluded.
- Add shared schedule and fractional-timestamp encrypted-record vectors. Consumers must pin this release explicitly and validate decrypted values before applying schedule policy; this change does not implement synchronization or budget accounting.

### Migration

- Publish this version before updating exact consumer pins. Older consumers do not understand `AccountScheduleV1`.

## [0.0.15] — 2026-11-07

### Added

- Define an encrypted device offer for a single commitment occurrence. It names the verifier, target devices, and condition behavior. Each recipient validates the sender and obtains local consent and app choices before enforcing it.

### Migration

- Publish this version before updating exact consumer pins. Older consumers do not understand device offers. A compatible producer and recipient are required before activation can be offered.

## [0.0.14] — 2026-11-06

### Added

- Define platform-neutral commitment occurrence, condition-result, bounded exception, and per-device enforcement acknowledgement shapes. A result is not a release command. Consumers must authenticate its source and validate its identity, timestamps, and freshness before applying local policy. No Curfew client consumes these shapes yet.

## [0.0.13] — 2026-10-13

### Changed

- Support deployment-configured HTTPS OAuth resources and MCP App origin policies. Consumers still enforce exact trusted issuer/resource/origin matches; existing account, device and encrypted-data formats are unchanged.
- Strengthen the package-coordinate regression to reject releases outside `0.0.x`, while retaining portability, insecure-URL rejection and generated-language contract coverage.
- Select the `latest` npm distribution tag explicitly during publication. Consumers still use exact pins.

### Release and rollback

- Publish `v0.0.13` once to GitHub Packages only after review and all language gates pass, then update both exact consumers and registry-derived lockfiles. Do not point committed consumers at an unpublished artifact or substitute a local tarball.
- Rollback uses an explicit previously published pin and must account for the older hostname policy. Do not restore revoked authorization or infer production readiness from protocol tests.

## [0.0.12] — 2026-10-13

### Added

- Add read-only `prepare_remote_lock` and `prepare_remote_unlock` tool contracts for interactive device selection, duration, and unlock-reason collection through standard MCP elicitation. Missing inputs are optional; completed outputs retain canonical UUIDs and bounded durations. Unlock preparation returns only an approval-required request and grants no direct-unlock authority.
- Add preparation contract tests for missing input, closed shapes, target uniqueness and bounds, complete output, canonical request alignment, and rejection of custom continuation state or execution results. Existing machine tools and approval policies remain unchanged; consumers must implement elicitation and explicit execution separately. No new permissions or runtime mutations are introduced by these schemas; rollback removes the two additive tools from consumer discovery.

## [0.0.11] — 2026-09-23

### Added

- Add a paginated, caller-owned pending-unlock request discovery tool so an MCP App can recover approval polling and cancellation after its host discards panel storage. The response contains only bounded request IDs; the existing caller-owned read tool supplies lifecycle details.

## [0.0.10] — 2026-09-23

### Added

- Add an explicitly owner-chosen remote-control alias and separately timed enforcement report to the account-scoped device listing. Wake-campaign gate state remains separate from Curfew lock state; encrypted device names and schedules remain private.
- Add an all-device temporary-unlock request whose exact eligible targets are resolved by the coordinator, plus a caller-owned lock-command lifecycle query with closed per-device receipts. Its input is the caller's root request ID; lock-all receipts carry separate child command IDs.
- Separate one-device and all-device unlock target permissions from the existing approval-required and direct-grant permissions.

### Changed

- Limit the existing temporary-unlock request to exactly one target. Existing clients and tokens must obtain the new target permission through fresh consent; this release intentionally does not retain plural unlock authority under the old scope.
- Define one closed unlock lifecycle result across one-device creation, all-device creation, and later request reads, rejecting contradictory pending, approved, and cancelled states. Align advertised unlock IDs and times with the coordinator's canonical UUID and UTC-instant validation.
- Keep every package and tag in the `0.0.x` series and publish the coordinated contract through GitHub Packages only after the generated TypeScript, Swift, Kotlin, and contract gates pass.

## [0.0.9] — 2026-09-05

### Added

- Add a distinct ES256 `SignedRemoteCommandResultReceiptEnvelope` and its post-verification `RemoteCommandResultReceiptProof` payload. The proof binds coordinator acceptance to one command, device, sequence, audience, expiry, and canonical result digest.

### Security

- Require a coordinator-signed acceptance proof before a privileged native daemon may remove a terminal command result from its durable outbox. An unprivileged local process can relay the proof but cannot forge successful server persistence.

### Release

- Publish the reviewer-driven security correction as `0.0.9` through GitHub Packages after merge and all TypeScript, Swift, Kotlin, and JVM gates pass.

## [0.0.8] — 2026-09-04

### Added

- Closed `RemoteLockoutCommand` target selectors, per-device `RemoteCommandReceipt` records, and generated TypeScript, Swift, and Kotlin bindings for a strengthening-only remote lock flow.
- Separate `curfew:lock:device` and `curfew:lock:all` scopes plus the matching `curfew.lock.device` and `curfew.lock.all` MCP registry entries. Explicit target lists are duplicate-free; all-device requests cannot carry an explicit device list.
- A bounded `RemoteCommandDeliveryBatch` for proof-authenticated device polling. It carries only the same cursor-bound signed-envelope frames used by the device WebSocket, never coordinator queue internals.

### Fixed

- Made every exported MCP tool input and output schema independently compilable after extraction. In particular, both remote lock outputs now carry the closed `RemoteCommandReceipt` definition closure they reference instead of relying on `mcp-tools.json` root definitions.
- Made idempotent lock retries return the original command's current receipt, allowing MCP clients to observe queued or delivered work reach a terminal state without issuing another command.
- Replaced permissive UUID formats at MCP lock boundaries with the lowercase canonical UUID contract used by device delivery and receipts.

### Security

- Preserve the existing signed, device-specific `RemoteLockCommand` transport boundary. The coordinator must resolve all-device selections only from active owner-owned opt-ins before issuing a per-device envelope; native hosts continue to reject invalid audience, expiry, replay, sequence, or signature inputs.
- Generated Swift and Kotlin target bindings now reject absent, mixed, false, empty, and duplicate remote-lock selectors before coordinator use. The two remote lock tools share a closed stage-specific receipt projection, so an applied, rejected, or expired result cannot omit its required resolution detail.
- TypeScript, Swift, and Kotlin trust-boundary validation now rejects oversized or noncanonical device selections and duplicate coordinator key identifiers.

### Release

- Prepare the single coordinated `0.0.8` GitHub Packages release. JavaScript and Kotlin publication runs only after every language gate and proves the tagged commit is already reachable from `main`; this branch does not publish.

## [0.0.7] — 2026-09-01

### Fixed

- Run the GitHub Packages publication gate on macOS, matching the supported Swift CryptoKit test environment, so publication can reach the internal registry after all language verification passes.
- Serialize Vitest test files because generated-output contract tests share and rewrite the committed output directory; this prevents a concurrent host-policy read from observing the Swift generator's temporary empty directory during publication.

### Changed

- Document GitHub Packages as the only JavaScript publication destination; Curfew Protocols is an internal package rather than a public npm API.

## [0.0.5] — 2026-09-01

### Fixed

- Quote the GitHub Packages tag/version assertion correctly so a matching immutable tag reaches publication.

## [0.0.4] — 2026-09-01

### Added

- Generated TypeScript, Swift, and Kotlin consumers can use the browser enrollment continuation and verified device-identity claims without accepting those claims as a WebSocket frame.

### Changed

- Curfew-owned package releases use the internal `@thehypertextstudio` GitHub Packages scope and are restricted to matching `v0.0.*` tags.

## [0.3.0] — 2026-08-25

### Changed

- Replaced bounded wake campaigns with no-deadline campaigns. Alarm configuration now contains only the ringing interval, quiet interval, and selected devices. A campaign remains active until a verified callback receipt or an authorized remote override releases it.
- Removed `maximumAttempts`, `campaignDurationSeconds`, `finalDeadlineAt`, and the `exhausted` terminal state from the alarm, account, and MCP wake-status contracts. Attempt counters no longer have a protocol cap.
- Required every account-device enrollment to declare its supported protocol minor version so coordinators can reject wake campaigns that select an incompatible client.

### Migration

- Consumers must upgrade together to 0.3.0. A 0.2.x client cannot read or publish active wake-campaign state.

## [0.2.3] — 2026-08-16

### Fixed

- Parse the release workflow during contract tests and quote the Maven tag check as a YAML block so GitHub can load the independent publication jobs.

## [0.2.2] — 2026-08-16

### Fixed

- Publish npm and Kotlin Maven artifacts in independent jobs so registry authorization failures cannot suppress the other platform artifact.

## [0.2.1] — 2026-08-16

### Fixed

- Run the artifact publishing gate on macOS so npm's prepublish verification can compile the CryptoKit-backed Swift vectors before npm and Maven publication.

## [0.2.0] — 2026-08-12

### Added

- Mutually exclusive fixed-unlock and account wake-campaign schedule policies with explicit IANA timezone and deterministic DST gap/overlap behavior.
- Perpetual Alarm recurrence, selected-device configuration, persisted campaign and attempt state, deterministic offline deadlines, and satisfied, exhausted, or remotely overridden outcomes. Defaults are three two-minute attempts separated by five-minute quiet intervals. Campaign duration is derived exactly from those three user knobs and capped at two hours.
- Generic HTTPS callback definitions and canonical nonce-bound HMAC challenges/receipts. Request and response keys are independently HKDF-derived, every poll uses a fresh challenge time and nonce, and post-verification shapes make stale timestamps, bad MACs, mismatched campaigns, and replay rejection explicit.
- AES-256-GCM encrypted-record envelopes with optimistic versions, monotonic writer counters, key epochs, low-S ES256-P1363 device signatures, conflict responses, RFC 9180 P-256 HPKE account-root-key delivery, and separate Curfew Recovery Key wrapping. Canonical AAD, signature, HPKE, and recovery inputs are normative.
- Privacy-minimal account device public-key enrollment/revocation, server-readable device/wake status, entitlement provenance and lifecycle, per-client direct-unlock authorizations bounded by device, duration, and 30-day validity, append-only audit metadata, and reasoned 5–60 minute remote override requests and grants. Device names remain encrypted.
- An exact six-tool remote MCP registry for devices, entitlements, wake status, and bounded unlock request/status/cancellation, using the Curfew Sync resource and separate read, request, and direct-unlock scopes. Legacy strengthening-only lock shapes remain protocol records but are not exposed by the account MCP service.
- A distinct first-party OAuth resource for native Curfew clients with exact account, device, entitlement, encrypted-sync, and wake scopes. Native default grants intentionally carry no remote-unlock authority.
- Kotlin/JVM codegen under package `studio.hypertext.curfew.protocols`, Maven coordinates `studio.hypertext.curfew:curfew-protocols:0.2.0`, a Gradle build, and native shared-vector tests.
- Release automation that verifies TypeScript, Swift, and Kotlin before publishing npm through trusted OIDC and Kotlin through GitHub Packages; Swift Package Manager uses the matching immutable release tag.
- Language-neutral golden vectors covering valid and malformed payloads, legacy migration, release-policy exclusion, derived-duration mismatch, writer rollback, callback replay and staleness, DST gaps and overlaps, remote override bounds, and fixed callback/E2EE cryptographic outputs verified independently by TypeScript, Swift, and Kotlin.
- A generated TypeScript custom-keyword helper for the cross-field alarm-duration invariant.
- Curfew schema identifiers on the approved `curfew-protocols.hypertext.studio` host plus a repository host allow-list that rejects retired/invalid service-host forms while allowing the Android reverse-DNS package name.

### Changed

- JSON Schemas remain the only wire-format authority and now generate committed TypeScript, Swift/SPM, and Kotlin/JVM faces.
- Kotlin Maven module metadata is generated from package metadata alongside its DTOs; generated artifacts are never hand-edited.
- Schedule prose now matches Curfew's executable anti-bypass behavior: strengthening applies at the next local midnight; weakening waits 24 hours and cannot apply during an active lockout.
- This is a pre-1.0 minor release with intentionally breaking wire changes: wake-enabled days replace their editable fixed unlock with a campaign release authority, and account-enabled consumers gain encrypted record/version requirements.

### Security

- Callback MACs use HMAC-SHA256 over RFC 8785 canonical JSON with `mac` omitted. HKDF-SHA256 uses the decoded callback secret, callback identifier salt, and distinct `curfew-callback-request-v1` / `curfew-callback-response-v1` purpose strings.
- Coordinators cannot merge or decrypt ciphertext. Stale record versions, writer rollback, old key epochs, tampered signatures, replayed callback nonces, and out-of-bounds override durations are rejected by the normative contract and vectors.
- Account enrollment carries separate encryption and signing public keys plus proof-of-possession, never a plaintext device name, platform label, or application version.
- JSON request proofs bind an RFC 8785 canonical body digest; an embedded top-level device proof is omitted from that digest to avoid circular signing while covering every enrollment field.

### Device-presence milestone

#### Added

- Optional `presence` on the device status publication (`sync.json` `DeviceStatusPublication`) and on the normalized status snapshot (`device.json` `DeviceStatusSnapshot`). It carries a closed `DevicePresenceState` plus its own `observedAt` instant, and answers both halves of one question: is the human at the desk, and are they distracted.
- `DevicePresenceState` mirrors CurfewKit's `PresenceState` (`Sources/CurfewKit/Domain/PresenceState.swift`) value for value — `working`, `present_idle`, `absent`, `unknown` — because that enum is what produces the data. `working` is the state work time accrues in; `present_idle` is present but not working, and the only state a distraction nudge is aimed at; `absent` requires a positive "the camera looked and saw nobody"; `unknown` is a quiet machine with no camera signal, where the device declines to guess. The generated Swift enum uses the app's spelling for both the case name (`presentButIdle`) and the raw value (`"present_idle"`), so a verdict written by the app decodes here unchanged.
- Generated Swift sync-frame validation now treats `presence` as status-only: a `hello`, `welcome`, `command`, `delivered`, or `result` frame carrying presence fails `validated()` with `invalidSyncFrame`, and a status frame's `presence.observedAt` must be a UTC instant.

#### Compatibility

- `presence` is optional on both shapes. Publishers that predate it — including the macOS app's existing enforcement-status reporting — remain valid without changing a line, and `tests/presence-contract.test.ts` asserts that a publication with no `presence` key still validates.
- The device fuses camera person-detection with HID idle locally and publishes only the fused verdict. `presence` is a closed enum, never a free-form string, and `additionalProperties: false` keeps raw sensor signals off the wire.
- `unknown` and an absent `presence` are deliberately different: `unknown` means the device would not guess — the steady state on a default install, where camera presence detection is off — while an absent object means the publisher does not report presence at all. Neither means presence reporting failed.

### Remote-device milestone

#### Added

- Platform-neutral device identity, capability, eligibility, and normalized status schemas.
- Proof-of-possession enrollment and device-session schemas.
- ES256 coordinator-signed remote lock command, acknowledgement, and per-device result schemas with sequence, idempotency, expiry, audience, status-version, and schedule-digest fields.
- Exact remote MCP OAuth resource and least-privilege read/single/multiple/all-device lock scopes.
- Exact MCP App resource metadata and authenticated device WebSocket frame contracts.
- TypeScript and Swift contract tests for remote commands and unknown Windows platform values.
- A Windows/.NET `System.Text.Json` reference decoder in CI.

#### Changed

- Split the MCP registry into local and remote tools. Remote tools use stable underscore names compatible with hosted MCP clients.
- Made the MCP manifest itself validator-enforced, including tool inputs, outputs, OAuth scopes, and App metadata.
- Made 1.0 a breaking release because the 0.1 registry did not describe remote provenance, targets, results, or the runtime tool naming boundary.

#### Fixed

- `codegen/typescript.ts` compiles each schema in isolation and concatenated the results, so a definition declared by two schemas was emitted twice. `CanonicalUUID` and `UTCInstant` — declared in both `remote-command.json` and `sync.json` — each appeared twice in `generated/typescript/index.d.ts`, a duplicate identifier that fails to compile for any importer. Codegen now emits each top-level name once and fails loudly if two schemas emit the same name with different bodies. `pnpm test` asserts the emitted bundle declares every name exactly once, and `pnpm typecheck:consumer` compiles the bundle with lib checking on (`pnpm typecheck` runs with `skipLibCheck`, which hid this).

#### Security

- Device identity assertions now require the hash of the short-lived device credential issued after browser enrollment approval. This prevents an enrolled key alone from establishing a remote-control session.

- The command enum is restricted to strengthening `lock_device`; remote unlock, override, schedule weakening, scripts, and arbitrary executable paths are not representable.
- Fixed lock duration is bounded to 5 minutes through 12 hours and unapplied commands expire after five minutes.
- Binary fields require unpadded base64url and remote enforcement inputs carry replay and stale-state defenses.
- Compact JWS wire objects carry no duplicated unauthenticated claims, and enrollment accepts only public P-256 JWK coordinates.
- Generated Swift types include semantic validation for deadline unions, canonical encodings, command expiry, sequence values, and result-stage invariants.

## [0.1.0] — 2026-05-18

Initial release. Extracts existing wire-format shapes from the Curfew macOS app into a versioned package consumed by both the app and (in due course) the Curfew Sync coordinator.

### Added

- `schemas/mcp-tools.json` — manifest of the 10 MCP tools `curfew-mcp` exposes (`curfew.status`, `curfew.schedule`, `curfew.budget`, `curfew.activity`, `curfew.get_time_remaining`, `curfew.get_weekly_summary`, `curfew.request_extension`, `curfew.request_override`, `curfew.set_schedule`, `curfew.request_status`), each with name, description, and JSON Schema for arguments.
- `schemas/pending-request.json` — `MCPPendingRequest` envelope used to queue write requests between the MCP server binary and the Curfew app, plus the `MCPWriteTool` and `MCPRequestStatus` enums.
- TypeScript codegen via `json-schema-to-typescript` → `generated/typescript/`.
- Swift codegen via `quicktype-core` → `generated/swift/Sources/CurfewProtocols/`.
- Contract tests verifying every shape roundtrips through both codegens without lossy fields.

Unlock preparation targets exactly one device, matching `request_remote_unlock`; all-device unlock remains a separate command with separate authority.
