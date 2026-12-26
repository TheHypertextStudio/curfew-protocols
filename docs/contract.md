# The Curfew contract

This page explains the rules behind the schemas. `CHANGELOG.md` says which version introduced each one.

## Schemas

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
- `schemas/checkpoint.json` — checkpoint definitions and the answers a person gives, stored in two encrypted namespaces.
- `schemas/commitment.json` — identifiers for a bounded commitment and for an observation of its condition.
- `schemas/work-block.json` — requests that start or extend a work block on a Mac. None can end or shorten one.
- `schemas/work-block-provider.json` — how a calendar, Docket, a script, an agent or a webhook describes a work block, and how a device judges activity against it.

## Remote control

The contract includes read-only tools that prepare a request before anything runs. `prepare_remote_lock`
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

`list_pending_remote_unlock_requests` returns a bounded, paginated
list of request IDs belonging to the exact OAuth client. An MCP App can recover
pending approval and cancellation after its host discards local panel storage;
the existing caller-owned request lookup supplies the details for each ID.

The contract separates the reported Curfew enforcement phase from wake-campaign gate status. `list_devices` may carry a server-timed enforcement snapshot and a distinct owner-chosen remote-control alias; neither is a decrypted device name or schedule. The coordinator must require an explicit label and opt-in before allowing remote targeting.

Unlock authority now has two dimensions: approval-required versus separately granted direct access, and one named device versus all currently opted-in devices. `request_remote_unlock` accepts exactly one device under `curfew:unlock:request` plus `curfew:unlock:device`; `request_remote_unlock_all` accepts no caller-supplied IDs under `curfew:unlock:request` plus `curfew:unlock:all`. Direct use additionally needs `curfew:unlock:direct` and an exact bounded grant. Old tokens and clients need fresh consent; they do not inherit all-device authority. The three unlock creation/read tools share one closed lifecycle result containing the exact request, state, and any active override.

`get_remote_lock_command` accepts the caller's root request command ID and returns current, caller-owned per-device receipts. For lock-all, each receipt has a separate child command ID. A queued receipt does not prove that the target applied the lock.

Unlock preparation targets exactly one device, matching `request_remote_unlock`; all-device unlock remains a separate command with separate authority.

### Remote lock commands

- `RemoteLockoutCommand` is the MCP-facing, strengthening-only request. Its closed target selector is either a non-empty, duplicate-free `deviceIds` array or `{ "allOptedInDevices": true }`; callers cannot mix the two forms. Generated Swift and Kotlin bindings expose `validated()` checks that reject absent, mixed, false, empty, or duplicate selectors before use.
- `curfew.lock.device` requires `curfew:lock:device` and accepts only explicit device IDs. `curfew.lock.all` requires `curfew:lock:all` and accepts no device IDs. Both accept only a fixed 5-minute to 12-hour lock duration and return the same closed, stage-specific per-device `RemoteCommandReceipt` shape: queued, delivered, applied, rejected, or expired records carry their required operational timestamp and outcome fields. Each exported input and output schema is independently compilable, including the lock-output receipt definition closure, so an MCP client may use a served schema without registering the registry root first.
- The coordinator resolves the all-device selector only against current account ownership and explicit remote-control consent, then creates one existing signed `RemoteLockCommand` transport envelope per eligible device. Native hosts still verify the audience, signature, expiry, replay nonce, and sequence before local enforcement.
- Proof-authenticated HTTP polling returns a bounded `RemoteCommandDeliveryBatch` containing the same cursor-bound signed-envelope frames used by the device WebSocket. Internal queue metadata never becomes a second device wire format.
- A successful terminal-result upload returns a short-lived `SignedRemoteCommandResultReceiptEnvelope`. Its ES256 payload binds the command, device, sequence, coordinator audience, and SHA-256 digest of the exact canonical result; the privileged daemon removes its durable result only after verifying that proof.
- No remote command can unlock a device, weaken a schedule, execute an arbitrary action, or bypass the device daemon.

The contract keeps the cross-platform wake contract callback-gated while the package remains pre-1.0. Strengthening-only remote lock commands and their polling delivery frames are represented without adding any unlock command. Remote release remains a separate, reasoned, audited, time-bounded override and cannot masquerade as a lock command.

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

## Deployment identity

The contract supports deployment-independent OAuth resources and MCP App policies. HTTPS shapes are structural; each consumer must enforce exact issuer, audience, resource, callback and CSP origin equality using trusted environment configuration. Schema IDs and scopes remain stable. Consumers must pin the exact matching release.

## Test vectors

`tests/vectors/v2-golden.json` fixes canonical callback, encrypted-record, HPKE, recovery, and signature bytes. TypeScript, Swift, and Kotlin independently derive or verify those values so a platform cannot hide incompatible canonicalization by signing and verifying only its own output.
