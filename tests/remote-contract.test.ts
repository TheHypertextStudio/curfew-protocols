import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  definitionValidator,
  mcpToolInputValidator,
  mcpToolOutputValidator,
  validator,
} from './schema-validator';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

async function schema(name: string) {
  return JSON.parse(await readFile(join(repoRoot, 'schemas', name), 'utf8'));
}

describe('remote command contract', () => {
  it('separates one-device and all-device unlock target authority', async () => {
    const oauth = await schema('oauth.json');
    const scopes = oauth.definitions.CurfewOAuthScope.enum as string[];
    expect(scopes).toContain('curfew:unlock:device');
    expect(scopes).toContain('curfew:unlock:all');
    const registry = await schema('mcp-tools.json');
    const tools = registry.const.remoteTools as Array<{ name: string; requiredScopes: string[] }>;
    expect(tools.find((tool) => tool.name === 'request_remote_unlock')?.requiredScopes).toEqual([
      'curfew:unlock:request',
      'curfew:unlock:device',
    ]);
    expect(tools.find((tool) => tool.name === 'request_remote_unlock_all')?.requiredScopes).toEqual(
      ['curfew:unlock:request', 'curfew:unlock:all'],
    );
  });

  it('limits a one-device unlock request to exactly one target', async () => {
    const validate = await mcpToolInputValidator('request_remote_unlock');
    const request = {
      requestId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
      targetDeviceIds: ['018f4f45-7a98-7f53-89af-a4805f705d20'],
      reason: 'I need a brief recovery window',
      durationMinutes: 5,
      requestedAt: '2026-09-23T21:00:00Z',
      approvalMode: 'approval_required',
    };

    expect(validate(request), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({
        ...request,
        targetDeviceIds: [request.targetDeviceIds[0], '018f4f45-85af-7f53-89af-a4805f705d21'],
      }),
      JSON.stringify(validate.errors),
    ).toBe(false);
  });

  it('resolves all-device unlock targets only on the coordinator', async () => {
    const validate = await mcpToolInputValidator('request_remote_unlock_all');
    const request = {
      requestId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
      reason: 'I need a brief recovery window',
      durationMinutes: 5,
      requestedAt: '2026-09-23T21:00:00Z',
      approvalMode: 'approval_required',
    };

    expect(validate(request), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({
        ...request,
        targetDeviceIds: ['018f4f45-7a98-7f53-89af-a4805f705d20'],
      }),
      JSON.stringify(validate.errors),
    ).toBe(false);
  });

  it('advertises only canonical UUIDs and UTC instants for both unlock requests', async () => {
    for (const toolName of ['request_remote_unlock', 'request_remote_unlock_all']) {
      const validate = await mcpToolInputValidator(toolName);
      const request = {
        requestId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
        ...(toolName === 'request_remote_unlock'
          ? { targetDeviceIds: ['018f4f45-7a98-7f53-89af-a4805f705d20'] }
          : {}),
        reason: 'I need a brief recovery window',
        durationMinutes: 5,
        requestedAt: '2026-09-23T21:00:00Z',
        approvalMode: 'approval_required',
      };
      expect(validate(request), JSON.stringify(validate.errors)).toBe(true);
      expect(validate({ ...request, requestId: request.requestId.toUpperCase() })).toBe(false);
      expect(validate({ ...request, requestedAt: '2026-09-23T14:00:00-07:00' })).toBe(false);
      if (toolName === 'request_remote_unlock') {
        expect(
          validate({ ...request, targetDeviceIds: ['018F4F45-7A98-7F53-89AF-A4805F705D20'] }),
        ).toBe(false);
      }
    }
  });

  it('requires a server-received enforcement snapshot separate from wake status', async () => {
    const validate = await mcpToolOutputValidator('list_devices');
    const item = {
      deviceId: '018f4f45-7a98-7f53-89af-a4805f705d20',
      connectivity: 'online',
      wakeGate: 'not_configured',
      statusVersion: 1,
      observedAt: '2026-09-23T20:59:00Z',
      remoteControlAlias: 'Office Mac',
      enforcementStatus: {
        phase: 'locked',
        activeLockoutEndsAt: '2026-09-23T21:05:00Z',
        observedAt: '2026-09-23T20:59:00Z',
        receivedAt: '2026-09-23T20:59:02Z',
      },
    };

    expect(validate({ devices: [item] }), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({
        devices: [
          {
            ...item,
            enforcementStatus: {
              phase: 'locked',
              activeLockoutEndsAt: '2026-09-23T21:05:00Z',
              observedAt: '2026-09-23T20:59:00Z',
            },
          },
        ],
      }),
      JSON.stringify(validate.errors),
    ).toBe(false);
  });

  it('accepts optional macos, android, or null platform values on list_devices items', async () => {
    const validate = await mcpToolOutputValidator('list_devices');
    const baseItem = {
      deviceId: '018f4f45-7a98-7f53-89af-a4805f705d20',
      remoteControlAlias: 'Office Mac',
      connectivity: 'online',
      wakeGate: 'not_configured',
      statusVersion: 1,
      observedAt: '2026-09-23T20:59:00Z',
    };

    expect(validate({ devices: [baseItem] }), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({ devices: [{ ...baseItem, platform: 'macos' }] }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(
      validate({ devices: [{ ...baseItem, platform: 'android' }] }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(
      validate({ devices: [{ ...baseItem, platform: null }] }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(
      validate({ devices: [{ ...baseItem, platform: 'windows' }] }),
      JSON.stringify(validate.errors),
    ).toBe(false);
  });

  it('returns a correlated closed lock-command lifecycle', async () => {
    const input = await mcpToolInputValidator('get_remote_lock_command');
    const output = await mcpToolOutputValidator('get_remote_lock_command');
    const commandId = '018f4f45-4d34-7d98-a6c5-4de1bd63a21c';
    const deviceId = '018f4f45-7a98-7f53-89af-a4805f705d20';
    expect(input({ commandId })).toBe(true);
    expect(
      output({
        requestCommandId: commandId,
        receipts: [{ commandId, deviceId, status: 'queued', queuedAt: '2026-09-23T21:00:00Z' }],
      }),
    ).toBe(true);
    expect(
      output({
        requestCommandId: commandId,
        receipts: [{ commandId, deviceId, status: 'applied', resolvedAt: '2026-09-23T21:00:02Z' }],
      }),
    ).toBe(false);
  });

  it("reports lock-all child command IDs under the caller's root request ID", async () => {
    const validate = await mcpToolOutputValidator('get_remote_lock_command');
    const requestCommandId = '018f4f45-4d34-7d98-a6c5-4de1bd63a21c';
    const childOne = '018f4f45-7a98-7f53-89af-a4805f705d20';
    const childTwo = '018f4f45-85af-7f53-89af-a4805f705d21';
    const receipts = [
      {
        commandId: childOne,
        deviceId: '018f4f45-85af-7f53-89af-a4805f705d22',
        status: 'queued',
        queuedAt: '2026-09-23T21:00:00Z',
      },
      {
        commandId: childTwo,
        deviceId: '018f4f45-85af-7f53-89af-a4805f705d23',
        status: 'delivered',
        deliveredAt: '2026-09-23T21:00:01Z',
      },
    ];
    expect(validate({ requestCommandId, receipts }), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ commandId: requestCommandId, receipts })).toBe(false);
  });

  it('uses one closed lifecycle result for one-device, all-device, and read unlock tools', async () => {
    const request = {
      requestId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
      targetDeviceIds: ['018f4f45-7a98-7f53-89af-a4805f705d20'],
      reason: 'I need a brief recovery window',
      durationMinutes: 5,
      requestedAt: '2026-09-23T21:00:00Z',
      approvalMode: 'approval_required',
      oauthClientId: 'claude-phone',
    };
    for (const toolName of [
      'request_remote_unlock',
      'request_remote_unlock_all',
      'get_remote_unlock_request',
    ]) {
      const validate = await mcpToolOutputValidator(toolName);
      expect(validate({ request, status: 'pending' }), JSON.stringify(validate.errors)).toBe(true);
      expect(validate({ request, status: 'pending', invented: true })).toBe(false);
      expect(validate({ request: { ...request, targetDeviceIds: [] }, status: 'pending' })).toBe(
        false,
      );
      expect(validate({ request, status: 'complete' })).toBe(false);

      const override = {
        overrideId: '018f4f45-85af-7f53-89af-a4805f705d21',
        requestId: request.requestId,
        targetDeviceIds: request.targetDeviceIds,
        reason: request.reason,
        durationMinutes: request.durationMinutes,
        startsAt: '2026-09-23T21:00:01Z',
        authorizedBy: 'mcp_user_approval',
        status: 'active',
      };
      expect(validate({ request, status: 'pending', override })).toBe(false);
      expect(validate({ request, status: 'approved' })).toBe(false);
      expect(
        validate({ request, status: 'approved', override }),
        JSON.stringify(validate.errors),
      ).toBe(true);
      expect(validate({ request, status: 'cancelled', override })).toBe(false);
      expect(
        validate({ request, status: 'cancelled', override: { ...override, status: 'cancelled' } }),
      ).toBe(true);
      expect(validate({ request, status: 'cancelled' })).toBe(true);
    }
  });

  it('paginates only caller-owned pending unlock request IDs for panel recovery', async () => {
    const registry = await schema('mcp-tools.json');
    const tools = registry.const.remoteTools as Array<{ name: string; requiredScopes: string[] }>;
    expect(
      tools.find((tool) => tool.name === 'list_pending_remote_unlock_requests')?.requiredScopes,
    ).toEqual(['curfew:unlock:request']);
    const input = await mcpToolInputValidator('list_pending_remote_unlock_requests');
    const output = await mcpToolOutputValidator('list_pending_remote_unlock_requests');
    const requestId = '018f4f45-4d34-7d98-a6c5-4de1bd63a21c';
    expect(input({})).toBe(true);
    expect(input({ cursor: requestId })).toBe(true);
    expect(input({ cursor: 'not-a-uuid' })).toBe(false);
    expect(output({ requestIds: [requestId], nextCursor: requestId })).toBe(true);
    expect(output({ requestIds: [] })).toBe(true);
    expect(output({ requestIds: [requestId], otherClient: true })).toBe(false);
  });

  it('rejects malformed delivery expiry and a wrong coordinator audience', async () => {
    const validate = await definitionValidator('remote-command.json', 'RemoteLockCommand');
    const command = {
      commandId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
      idempotencyKey: 'AzsN5xP6W8vL1cR7hJ2kQw',
      userId: 'user_1',
      deviceId: '018f4f45-7a98-7f53-89af-a4805f705d20',
      sequence: 1,
      kind: 'lock_device',
      deadlinePolicy: { kind: 'fixed_duration', durationSeconds: 300 },
      issuedAt: '2026-09-01T20:00:00Z',
      expiresAt: 'expired',
      nonce: 'Fb17b59pB_k3RG7VSz0hEw',
      coordinatorAudience: 'curfew-device-agent',
      statusVersion: 1,
      scheduleDigest: '1BN0HhSBcM0b-aUkD2kgSzT_eSQQRXTqJD4ZtwhPL7g',
    };

    expect(validate(command), JSON.stringify(validate.errors)).toBe(false);
    expect(
      validate({
        ...command,
        expiresAt: '2026-09-01T20:05:00Z',
        coordinatorAudience: 'attacker',
      }),
      JSON.stringify(validate.errors),
    ).toBe(false);
  });

  it('rejects duplicate device targets and all-device mixed lockout commands', async () => {
    const remote = await schema('remote-command.json');
    expect(remote.definitions).toHaveProperty('RemoteLockoutCommand');
    expect(remote.definitions).toHaveProperty('RemoteCommandReceipt');

    const validate = await definitionValidator('remote-command.json', 'RemoteLockoutCommand');
    const deviceId = '018f4f45-7a98-7f53-89af-a4805f705d20';
    const command = {
      commandId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
      idempotencyKey: 'AzsN5xP6W8vL1cR7hJ2kQw',
      userId: 'user_1',
      target: { deviceIds: [deviceId] },
      durationSeconds: 1800,
    };

    expect(validate(command), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({ ...command, target: { deviceIds: [deviceId, deviceId] } }),
      JSON.stringify(validate.errors),
    ).toBe(false);
    expect(
      validate({
        ...command,
        target: { deviceIds: [deviceId], allOptedInDevices: true },
      }),
      JSON.stringify(validate.errors),
    ).toBe(false);
    expect(
      validate({ ...command, target: { allOptedInDevices: true } }),
      JSON.stringify(validate.errors),
    ).toBe(true);
  });

  it('requires canonical UUIDs at the MCP lock boundary', async () => {
    const validateDevice = await mcpToolInputValidator('curfew.lock.device');
    const validateAll = await mcpToolInputValidator('curfew.lock.all');
    const commandId = '018f4f45-4d34-7d98-a6c5-4de1bd63a21c';
    const deviceId = '018f4f45-7a98-7f53-89af-a4805f705d20';
    const common = {
      commandId,
      idempotencyKey: 'AzsN5xP6W8vL1cR7hJ2kQw',
      durationSeconds: 1800,
    };

    expect(validateDevice({ ...common, deviceIds: [deviceId] })).toBe(true);
    expect(validateDevice({ ...common, deviceIds: [deviceId, deviceId.toUpperCase()] })).toBe(
      false,
    );
    expect(
      validateDevice({ ...common, commandId: commandId.toUpperCase(), deviceIds: [deviceId] }),
    ).toBe(false);
    expect(validateAll(common)).toBe(true);
    expect(validateAll({ ...common, commandId: commandId.toUpperCase() })).toBe(false);
  });

  it('returns only canonical stage-specific receipts from both remote lock tools', async () => {
    const commandId = '018f4f45-4d34-7d98-a6c5-4de1bd63a21c';
    const deviceId = '018f4f45-7a98-7f53-89af-a4805f705d20';
    const variants = [
      { commandId, deviceId, status: 'queued', queuedAt: '2026-09-01T20:00:00Z' },
      { commandId, deviceId, status: 'delivered', deliveredAt: '2026-09-01T20:00:01Z' },
      {
        commandId,
        deviceId,
        status: 'applied',
        resolvedAt: '2026-09-01T20:00:02Z',
        appliedDeadline: '2026-09-01T20:30:00Z',
      },
      {
        commandId,
        deviceId,
        status: 'rejected',
        resolvedAt: '2026-09-01T20:00:02Z',
        rejectionCode: 'ineligible',
      },
      {
        commandId,
        deviceId,
        status: 'expired',
        resolvedAt: '2026-09-01T20:00:02Z',
      },
    ];
    const missingStageFields = [
      { commandId, deviceId, status: 'queued' },
      { commandId, deviceId, status: 'delivered' },
      { commandId, deviceId, status: 'applied', resolvedAt: '2026-09-01T20:00:02Z' },
      { commandId, deviceId, status: 'rejected', resolvedAt: '2026-09-01T20:00:02Z' },
      { commandId, deviceId, status: 'expired' },
    ];

    for (const toolName of ['curfew.lock.device', 'curfew.lock.all']) {
      const validate = await mcpToolOutputValidator(toolName);
      for (const receipt of variants) {
        expect(validate({ receipts: [receipt] }), JSON.stringify(validate.errors)).toBe(true);
      }
      for (const receipt of missingStageFields) {
        expect(validate({ receipts: [receipt] }), JSON.stringify(validate.errors)).toBe(false);
      }
    }
  });

  it('defines lock receipts as current state so retries reveal terminal outcomes', async () => {
    const remote = await schema('remote-command.json');

    expect(remote.definitions.RemoteCommandReceipt.description).toContain('current state');
    expect(remote.definitions.RemoteCommandReceipt.description).not.toContain('original receipt');
  });

  it('defines the sole coordinator-to-device delivery frame as a cursor-bound signed envelope', async () => {
    const remote = await schema('sync.json');

    expect(remote.oneOf).toContainEqual({
      $ref: '#/definitions/RemoteCommandDelivery',
    });
    expect(remote.definitions.RemoteCommandDelivery).toMatchObject({
      additionalProperties: false,
      required: ['type', 'cursor', 'commandEnvelope'],
      properties: {
        type: { const: 'command' },
        commandEnvelope: {
          required: ['compactJws'],
        },
      },
    });
  });

  it('defines a bounded polling response containing only canonical delivery frames', async () => {
    const validate = await validator('device-poll.json');
    const delivery = {
      type: 'command',
      cursor: '018f4f454d347d98a6c54de1bd63a21c',
      commandEnvelope: {
        compactJws: `${'A'.repeat(22)}.${'B'.repeat(22)}.${'C'.repeat(86)}`,
      },
    };

    expect(validate({ commands: [delivery] }), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({
        commands: [
          {
            ...delivery,
            commandId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
            deviceId: '018f4f45-7a98-7f53-89af-a4805f705d20',
            sequence: 1,
            queuedAt: '2026-09-01T20:00:00Z',
          },
        ],
      }),
      JSON.stringify(validate.errors),
    ).toBe(false);
    expect(
      validate({ commands: Array.from({ length: 101 }, () => delivery) }),
      JSON.stringify(validate.errors),
    ).toBe(false);
  });

  it('supports only strengthening lock commands', async () => {
    const remote = await schema('remote-command.json');
    const kinds = remote.definitions.RemoteCommandKind.enum;

    expect(kinds).toEqual(['lock_device']);
    expect(kinds).not.toEqual(expect.arrayContaining(['unlock_device', 'override', 'run_command']));
  });

  it('carries replay-safe provenance and deadline inputs', async () => {
    const remote = await schema('remote-command.json');
    const required = remote.definitions.RemoteLockCommand.required;

    expect(required).toEqual(
      expect.arrayContaining([
        'commandId',
        'idempotencyKey',
        'userId',
        'deviceId',
        'sequence',
        'kind',
        'deadlinePolicy',
        'issuedAt',
        'expiresAt',
        'nonce',
        'coordinatorAudience',
        'statusVersion',
        'scheduleDigest',
      ]),
    );
    expect(remote.definitions.RemoteLockCommand.properties.nonce.pattern).toBe(
      '^[A-Za-z0-9_-]{22,86}$',
    );
    expect(remote.definitions.RemoteLockCommand.properties.issuedAt.$ref).toBe(
      '#/definitions/UTCInstant',
    );
  });

  it('defines enrollment, status, acknowledgement, and result shapes', async () => {
    const device = await schema('device.json');
    const session = await schema('device-session.json');
    const remote = await schema('remote-command.json');

    expect(device.definitions).toHaveProperty('DeviceDescriptor');
    expect(device.definitions).toHaveProperty('DeviceStatusSnapshot');
    expect(session.definitions).toHaveProperty('DeviceEnrollmentRequest');
    expect(session.definitions).toHaveProperty('DeviceEnrollmentNonce');
    expect(session.definitions).toHaveProperty('DeviceEnrollmentStartResponse');
    expect(session.definitions).toHaveProperty('DeviceProof');
    expect(remote.definitions).toHaveProperty('RemoteCommandAcknowledgement');
    expect(remote.definitions).toHaveProperty('RemoteCommandResult');
    expect(remote.definitions).toHaveProperty('SignedRemoteCommandEnvelope');
    expect(remote.definitions).toHaveProperty('SignedRemoteCommandResultReceiptEnvelope');
    expect(remote.definitions).toHaveProperty('RemoteCommandResultReceiptProof');
  });

  it('binds daemon result deletion to a short-lived coordinator-signed result digest', async () => {
    const proof = await definitionValidator(
      'remote-command.json',
      'RemoteCommandResultReceiptProof',
    );
    const envelope = await definitionValidator(
      'remote-command.json',
      'SignedRemoteCommandResultReceiptEnvelope',
    );
    const valid = {
      commandId: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
      deviceId: '018f4f45-7a98-7f53-89af-a4805f705d20',
      sequence: 42,
      resultDigest: 'D'.repeat(43),
      acceptedAt: '2026-09-05T12:00:00Z',
      expiresAt: '2026-09-05T12:05:00Z',
      coordinatorAudience: 'curfew-device-agent',
    };

    expect(proof(valid), JSON.stringify(proof.errors)).toBe(true);
    expect(proof({ ...valid, resultDigest: 'short' })).toBe(false);
    expect(proof({ ...valid, coordinatorAudience: 'browser' })).toBe(false);
    expect(proof({ ...valid, stage: 'applied' })).toBe(false);
    expect(proof({ ...valid, expiresAt: valid.acceptedAt })).toBe(false);
    expect(proof({ ...valid, expiresAt: '2026-09-05T12:05:01Z' })).toBe(false);
    expect(
      proof({
        ...valid,
        acceptedAt: '2026-09-05T12:00:00.000Z',
        expiresAt: '2026-09-05T12:05:00.001Z',
      }),
    ).toBe(false);
    expect(proof({ ...valid, acceptedAt: '2026-09-05T12:00:00.0001Z' })).toBe(false);
    expect(
      envelope({ compactJws: `${'A'.repeat(22)}.${'B'.repeat(22)}.${'C'.repeat(86)}` }),
      JSON.stringify(envelope.errors),
    ).toBe(true);
    const remote = await schema('remote-command.json');
    expect(remote.definitions.RemoteCommandResultReceiptProof.description).toContain(
      'RFC 8785 JCS',
    );
    expect(remote.definitions.RemoteCommandResultReceiptProof.description).toContain(
      'absent variant fields omitted',
    );
  });

  it('generates five-minute result-receipt validation for Swift and Kotlin', async () => {
    const swift = await readFile(
      join(repoRoot, 'generated/swift/Sources/CurfewProtocols/CurfewProtocols.swift'),
      'utf8',
    );
    const kotlin = await readFile(
      join(
        repoRoot,
        'generated/kotlin/src/main/kotlin/studio/hypertext/curfew/protocols/CurfewProtocols.kt',
      ),
      'utf8',
    );

    for (const source of [swift, kotlin]) {
      expect(source).toContain('invalid_result_receipt');
      expect(source).toContain('300');
    }
    expect(kotlin).toContain('java.time.Duration.ofSeconds(300)');
    expect(kotlin).not.toContain('.seconds > 300');
  });

  it('defines a short-lived coordinator nonce before a device signs enrollment', async () => {
    const session = await schema('device-session.json');
    expect(session.definitions.DeviceEnrollmentNonce).toMatchObject({
      additionalProperties: false,
      required: ['coordinatorNonce', 'expiresAt', 'keyEpoch'],
      properties: {
        coordinatorNonce: { pattern: '^[A-Za-z0-9_-]{22,86}$' },
        keyEpoch: { type: 'integer', minimum: 1 },
      },
    });
  });

  it('returns the authenticated account binding and command verification keys at enrollment', async () => {
    const receipt = await definitionValidator(
      'device-session.json',
      'NativeDeviceEnrollmentReceipt',
    );
    const jwks = await definitionValidator('remote-command.json', 'RemoteCommandJWKS');
    const deviceId = '018f4f45-7a98-7f53-89af-a4805f705d20';
    const key = {
      kty: 'EC',
      crv: 'P-256',
      alg: 'ES256',
      use: 'sig',
      kid: 'command-key-1',
      x: 'A'.repeat(43),
      y: 'B'.repeat(43),
    };

    expect(
      receipt({
        userId: 'account-user-1',
        deviceId,
        enrolledAt: '2026-09-05T07:00:00.000Z',
        protocolVersion: '0.3',
      }),
      JSON.stringify(receipt.errors),
    ).toBe(true);
    expect(
      receipt({
        userId: 'account-user-1',
        deviceId,
        enrolledAt: '2026-09-05T07:00:00.000Z',
        protocolVersion: '0.3',
        privateKey: 'must-not-cross-the-wire',
      }),
    ).toBe(false);
    expect(jwks({ keys: [key] }), JSON.stringify(jwks.errors)).toBe(true);
    expect(jwks({ keys: [key, { ...key, x: 'C'.repeat(43) }] })).toBe(false);
    expect(jwks({ keys: [{ ...key, alg: 'none' }] })).toBe(false);
    expect(jwks({ keys: [] })).toBe(false);
  });

  it('requires native enrollment to state remote-control consent explicitly', async () => {
    const validate = await definitionValidator('device-session.json', 'DeviceEnrollmentRequest');
    const enrollment = {
      deviceId: '018f4f45-7a98-7f53-89af-a4805f705d20',
      encryptionPublicKeyJwk: { kty: 'EC', crv: 'P-256', x: 'A'.repeat(43), y: 'B'.repeat(43) },
      signingPublicKeyJwk: { kty: 'EC', crv: 'P-256', x: 'C'.repeat(43), y: 'D'.repeat(43) },
      keyEpoch: 1,
      enrolledAt: '2026-09-05T07:00:00.000Z',
      protocolVersion: '0.3',
      pkceChallenge: 'P'.repeat(43),
      state: 'S'.repeat(22),
      coordinatorNonce: 'N'.repeat(22),
      deviceProof: { compactJws: `${'A'.repeat(22)}.${'B'.repeat(22)}.${'C'.repeat(86)}` },
    };

    expect(validate(enrollment)).toBe(false);
    expect(
      validate({ ...enrollment, remoteControlEnabled: true }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(
      validate({ ...enrollment, remoteControlEnabled: false }),
      JSON.stringify(validate.errors),
    ).toBe(true);
  });

  it('returns a browser approval URL after the coordinator accepts enrollment proof', async () => {
    const session = await schema('device-session.json');
    expect(session.definitions.DeviceEnrollmentStartResponse).toMatchObject({
      additionalProperties: false,
      required: ['approvalUrl', 'expiresAt'],
      properties: { approvalUrl: { format: 'uri' } },
    });
  });

  it('exposes enrollment continuation responses to generated consumers', async () => {
    const session = await schema('device-session.json');
    const types = await readFile(join(repoRoot, 'generated', 'typescript', 'index.d.ts'), 'utf8');
    const swift = await readFile(
      join(repoRoot, 'generated', 'swift', 'Sources', 'CurfewProtocols', 'CurfewProtocols.swift'),
      'utf8',
    );

    expect(session.properties).toMatchObject({
      enrollmentNonce: { $ref: '#/definitions/DeviceEnrollmentNonce' },
      enrollmentStartResponse: {
        $ref: '#/definitions/DeviceEnrollmentStartResponse',
      },
    });
    expect(types).toContain('export interface DeviceEnrollmentNonce');
    expect(types).toContain('export interface DeviceEnrollmentStartResponse');
    expect(swift).toContain('public struct DeviceEnrollmentNonce');
    expect(swift).toContain('public struct DeviceEnrollmentStartResponse');
  });
});

describe('platform-neutral decoding boundary', () => {
  it('retains an unknown Windows platform and capabilities', async () => {
    const value = {
      deviceId: '018f4f45-7a98-7f53-89af-a4805f705d20',
      displayName: 'Office PC',
      platform: 'windows',
      appVersion: '1.0.0',
      capabilities: ['durable_lock', 'status', 'tpm_key'],
      remoteLockEligible: true,
      allDevicesEligible: true,
    };

    const device = await schema('device.json');
    const platform = device.definitions.DeviceDescriptor.properties.platform;
    const capabilities = device.definitions.DeviceDescriptor.properties.capabilities.items;

    expect(platform.type).toBe('string');
    expect(platform.enum).toBeUndefined();
    expect(capabilities.type).toBe('string');
    expect(capabilities.enum).toBeUndefined();
    expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  });

  it('keeps the canonical fixture free of Swift and Foundation types', async () => {
    const fixture = await readFile(
      join(repoRoot, 'tests', 'fixtures', 'remote-command.json'),
      'utf8',
    );

    expect(fixture).not.toMatch(/NSDate|Data\(|UUID\(|Keychain|AppKit|Foundation/);
    expect(JSON.parse(fixture).nonce).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('validates the canonical fixture against RemoteLockCommand', async () => {
    const fixture = JSON.parse(
      await readFile(join(repoRoot, 'tests', 'fixtures', 'remote-command.json'), 'utf8'),
    );
    const validate = await definitionValidator('remote-command.json', 'RemoteLockCommand');

    expect(validate(fixture), JSON.stringify(validate.errors)).toBe(true);
  });
});
