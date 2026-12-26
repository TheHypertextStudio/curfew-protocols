import { describe, expect, it } from 'vitest';
import { definitionValidator } from './schema-validator';

const unlock = {
  schemaVersion: 1,
  id: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
  kind: 'lock',
  targetDeviceIds: ['018f4f45-a055-7502-8b0c-7276bfe16c8f'],
  reason: 'Print a ticket',
  startsAt: '2026-12-26T06:10:00Z',
  durationMinutes: 15,
  authorizedBy: 'device',
};

describe('unlock records', () => {
  it('accept every way Curfew can be opened early', async () => {
    const validate = await definitionValidator('unlock.json', 'UnlockRecordV1');
    for (const authorizedBy of [
      'device',
      'fresh_web_aal2',
      'mcp_user_approval',
      'mcp_preauthorized_client',
    ])
      expect(validate({ ...unlock, authorizedBy })).toBe(true);
    const { durationMinutes: _, ...open } = unlock;
    expect(validate({ ...open, kind: 'work_block', label: 'Write the report' })).toBe(true);
    expect(validate({ ...open, kind: 'alarm' })).toBe(true);
  });

  it('require a reason of 1 to 500 characters', async () => {
    const validate = await definitionValidator('unlock.json', 'UnlockRecordV1');
    const { reason: _, ...silent } = unlock;
    expect(validate(silent)).toBe(false);
    expect(validate({ ...unlock, reason: '   ' })).toBe(false);
    expect(validate({ ...unlock, reason: 'a'.repeat(500) })).toBe(true);
    expect(validate({ ...unlock, reason: 'a'.repeat(501) })).toBe(false);
  });

  it('accept any reason and authority a remote override can carry', async () => {
    const remote = await definitionValidator('account.json', 'RemoteOverride');
    const validate = await definitionValidator('unlock.json', 'UnlockRecordV1');
    const shared = {
      targetDeviceIds: unlock.targetDeviceIds,
      reason: 'a'.repeat(500),
      durationMinutes: 60,
      startsAt: unlock.startsAt,
      authorizedBy: 'mcp_user_approval',
    };
    expect(
      remote({ ...shared, overrideId: unlock.id, requestId: unlock.id, status: 'active' }),
    ).toBe(true);
    expect(validate({ ...shared, schemaVersion: 1, id: unlock.id, kind: 'lock' })).toBe(true);
  });

  it('sync in their own encrypted namespace', async () => {
    const validate = await definitionValidator('e2ee.json', 'EncryptedRecordNamespace');
    expect(validate('unlocks')).toBe(true);
  });
});
