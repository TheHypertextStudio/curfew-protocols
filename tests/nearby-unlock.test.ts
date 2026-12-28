import {
  createDecipheriv,
  createPublicKey,
  hkdfSync,
  verify,
  type JsonWebKey as PublicJwk,
} from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { definitionValidator, repoRoot } from './schema-validator';

const LABEL = 'curfew-nearby-unlock-v1';
const PACKET_BYTES = 1200;

interface SealedRecord extends Record<string, string | number> {
  aadDigest: string;
  ciphertext: string;
  nonce: string;
  signature: string;
  signatureAlgorithm: string;
  namespace: string;
  writerDeviceId: string;
  keyEpoch: number;
}

interface NearbyUnlockDevice {
  deviceId: string;
  keyEpoch: number;
  signingPublicKeyJwk: PublicJwk;
}

interface NearbyUnlockCase {
  id: string;
  packet: string;
  opens: 'record' | 'empty' | 'nothing';
  record?: string;
  unlocks: boolean;
}

interface Vectors {
  accountRootKey: string;
  releasedAt: string;
  devices: NearbyUnlockDevice[];
  cases: NearbyUnlockCase[];
}

const vectors = JSON.parse(
  await readFile(join(repoRoot, 'tests/vectors/nearby-unlock.json'), 'utf8'),
) as Vectors;
const rootKey = Buffer.from(vectors.accountRootKey, 'base64url');

function decrypt(sealed: Buffer, nonce: Buffer, salt: string, info: string, aad: string) {
  const key = Buffer.from(hkdfSync('sha256', rootKey, salt, info, 32));
  const decipher = createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(sealed.subarray(-16));
  return Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
}

/** The record in a packet, an empty string for an empty packet, or null when it doesn't open. */
function openPacket(packet: Buffer): string | null {
  if (packet.length !== PACKET_BYTES) return null;
  try {
    const plaintext = decrypt(packet.subarray(12), packet.subarray(0, 12), LABEL, 'packet', LABEL);
    const length = plaintext.readUInt16BE(0);
    if (length > plaintext.length - 2) return null;
    return plaintext.subarray(2, 2 + length).toString('utf8');
  } catch {
    return null;
  }
}

function canonical(fields: Record<string, string | number>): string {
  return JSON.stringify(fields, Object.keys(fields).sort());
}

function releasedAt(json: string): string | null {
  const record = JSON.parse(json) as SealedRecord;
  const writer = vectors.devices.find(
    (device) => device.deviceId === record.writerDeviceId && device.keyEpoch === record.keyEpoch,
  );
  if (record.namespace !== 'campaigns' || !writer) return null;
  const { signature, ...signed } = record;
  const isSigned = verify(
    'sha256',
    Buffer.from(canonical(signed)),
    {
      key: createPublicKey({ key: writer.signingPublicKeyJwk, format: 'jwk' }),
      dsaEncoding: 'ieee-p1363',
    },
    Buffer.from(signature, 'base64url'),
  );
  if (!isSigned) return null;
  const {
    aadDigest: _digest,
    ciphertext,
    nonce,
    signatureAlgorithm: _algorithm,
    ...header
  } = signed;
  const outcome = decrypt(
    Buffer.from(ciphertext as string, 'base64url'),
    Buffer.from(nonce as string, 'base64url'),
    'curfew-encrypted-record-v2',
    `namespace=campaigns;keyEpoch=${record.keyEpoch}`,
    canonical(header as Record<string, string | number>),
  );
  return (JSON.parse(outcome.toString('utf8')) as { releasedAt: string }).releasedAt;
}

describe('nearby unlock packets', () => {
  it.each(vectors.cases)('$id', async ({ packet, opens, record, unlocks }) => {
    const opened = openPacket(Buffer.from(packet, 'base64url'));
    if (opens !== 'record') {
      expect(opened).toBe(opens === 'empty' ? '' : null);
      return;
    }
    expect(opened).toBe(record);
    const validate = await definitionValidator('e2ee.json', 'EncryptedRecord');
    expect(validate(JSON.parse(record!)), JSON.stringify(validate.errors)).toBe(true);
    expect(releasedAt(record!)).toBe(unlocks ? vectors.releasedAt : null);
  });

  it('lists devices the account contract accepts', async () => {
    const validate = await definitionValidator('account.json', 'AccountDeviceEnrollment');
    for (const device of vectors.devices) {
      expect(validate(device), JSON.stringify(validate.errors)).toBe(true);
    }
  });
});
