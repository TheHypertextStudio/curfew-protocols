import { describe, expect, it } from 'vitest';
import { definitionValidator } from './schema-validator';

const eveningReflection = {
  schemaVersion: 1,
  id: '018f4f45-4d34-7d98-a6c5-4de1bd63a21c',
  name: 'Evening reflection',
  enabled: true,
  trigger: { kind: 'bedtime' },
  weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
  questions: [
    {
      kind: 'text',
      id: 'B0000000-0000-0000-0000-000000000001',
      prompt: 'What did you finish today?',
    },
    {
      kind: 'rating',
      id: 'B0000000-0000-0000-0000-000000000003',
      prompt: 'How was today?',
      scaleMax: 5,
    },
  ],
};

const afternoonCheckpoint = {
  schemaVersion: 1,
  id: '018f4f45-a055-7502-8b0c-7276bfe16c8f',
  name: 'Afternoon checkpoint',
  enabled: true,
  trigger: { kind: 'window', start: '14:00', end: '16:00' },
  weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  cue: 'vibrate',
  questions: [
    {
      kind: 'rating',
      id: 'q-1',
      prompt: 'How is your day going?',
      scaleMax: 5,
      lowLabel: 'Rough',
      highLabel: 'Great',
    },
    { kind: 'yes_no', id: 'q-2', prompt: 'Did you take a break?' },
    {
      kind: 'choice',
      id: 'q-3',
      prompt: 'Energy?',
      options: ['Low', 'Okay', 'High'],
    },
  ],
};

describe('checkpoint definitions', () => {
  it('holds the Mac reflections and Android checkpoints in one shape', async () => {
    const validate = await definitionValidator('checkpoint.json', 'CheckpointDefinitionV1');
    expect(validate(eveningReflection), JSON.stringify(validate.errors)).toBe(true);
    expect(validate(afternoonCheckpoint), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...eveningReflection, trigger: { kind: 'day_start' } })).toBe(true);
    expect(
      validate({
        ...afternoonCheckpoint,
        trigger: {
          kind: 'every',
          from: '09:00',
          until: '17:00',
          everyMinutes: 90,
        },
      }),
    ).toBe(true);
    expect(
      validate({
        ...afternoonCheckpoint,
        trigger: { kind: 'at', time: '21:30' },
      }),
    ).toBe(true);
    expect(validate({ ...afternoonCheckpoint, deleted: true })).toBe(true);
  });

  it('rejects checkpoints a client could not ask', async () => {
    const validate = await definitionValidator('checkpoint.json', 'CheckpointDefinitionV1');
    expect(validate({ ...afternoonCheckpoint, weekdays: [] })).toBe(false);
    expect(validate({ ...afternoonCheckpoint, questions: [] })).toBe(false);
    expect(
      validate({
        ...afternoonCheckpoint,
        trigger: {
          kind: 'every',
          from: '09:00',
          until: '17:00',
          everyMinutes: 5,
        },
      }),
    ).toBe(false);
    expect(
      validate({
        ...afternoonCheckpoint,
        trigger: { kind: 'bedtime', time: '22:00' },
      }),
    ).toBe(false);
    expect(
      validate({
        ...afternoonCheckpoint,
        questions: [{ kind: 'choice', id: 'q', prompt: 'Pick', options: ['Only'] }],
      }),
    ).toBe(false);
    expect(
      validate({
        ...afternoonCheckpoint,
        questions: [{ kind: 'rating', id: 'q', prompt: 'Rate', scaleMax: 2 }],
      }),
    ).toBe(false);
    expect(validate({ ...afternoonCheckpoint, id: 'not-a-uuid' })).toBe(false);
  });
});

describe('checkpoint entries', () => {
  const entry = {
    schemaVersion: 1,
    id: '018f4f45-a055-7502-8b0c-7276bfe16c90',
    checkpointId: afternoonCheckpoint.id,
    checkpointName: 'Afternoon checkpoint',
    askedAt: '2026-12-18T22:00:00Z',
    askedOn: '2026-12-18',
    status: 'answered',
    resolvedAt: '2026-12-18T22:01:30Z',
    answers: [
      {
        kind: 'rating',
        questionId: 'q-1',
        prompt: 'How is your day going?',
        value: 4,
        scaleMax: 5,
      },
      {
        kind: 'yes_no',
        questionId: 'q-2',
        prompt: 'Did you take a break?',
        value: false,
      },
      { kind: 'choice', questionId: 'q-3', prompt: 'Energy?', value: 'Okay' },
      {
        kind: 'text',
        questionId: 'B0000000-0000-0000-0000-000000000001',
        prompt: 'What did you finish today?',
        value: 'Shipped onboarding.',
      },
    ],
  };

  it('keeps each answer with its question as asked', async () => {
    const validate = await definitionValidator('checkpoint.json', 'CheckpointEntryV1');
    expect(validate(entry), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...entry, status: 'skipped', answers: [] })).toBe(true);
  });

  it('never syncs an open prompt or an answer outside its scale', async () => {
    const validate = await definitionValidator('checkpoint.json', 'CheckpointEntryV1');
    expect(validate({ ...entry, status: 'open' })).toBe(false);
    expect(
      validate({
        ...entry,
        answers: [
          {
            kind: 'rating',
            questionId: 'q-1',
            prompt: 'How?',
            value: 0,
            scaleMax: 5,
          },
        ],
      }),
    ).toBe(false);
    expect(
      validate({
        ...entry,
        answers: [{ kind: 'text', questionId: 'q-1', prompt: 'How?', value: '' }],
      }),
    ).toBe(false);
    expect(validate({ ...entry, askedOn: '2026-12-18T00:00:00Z' })).toBe(false);
  });
});

describe('checkpoint namespaces', () => {
  it('are encrypted record namespaces', async () => {
    const validate = await definitionValidator('e2ee.json', 'EncryptedRecordNamespace');
    expect(validate('checkpoints')).toBe(true);
    expect(validate('checkpoint_entries')).toBe(true);
  });
});
