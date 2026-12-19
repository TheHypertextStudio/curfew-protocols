import { describe, expect, it } from 'vitest';
import { definitionValidator } from './schema-validator';

const context = {
  title: 'Label Snorkel tasks',
  details: 'Eight hours of labeling. Use the Snorkel and Labelbox queues.',
  requiredSites: [{ host: 'snorkel.ai' }, { host: 'app.labelbox.com', pathPrefix: '/projects' }],
  requiredApps: [{ platform: 'macos', id: 'com.linear', name: 'Linear' }],
  chromeProfile: 'Work',
};

const started = {
  schemaVersion: 'work-block-provider/1',
  type: 'started',
  provider: 'docket',
  observedAt: '2026-12-19T03:00:00Z',
  key: 'task-123',
  start: '2026-12-19T03:00:00Z',
  context,
};

describe('work block provider events', () => {
  it('starts an open-ended block with its full context', async () => {
    const validate = await definitionValidator(
      'work-block-provider.json',
      'WorkBlockProviderEvent',
    );
    expect(validate(started), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...started, plannedEnd: '2026-12-19T11:00:00Z' })).toBe(true);
  });

  it('requires what each event type needs', async () => {
    const validate = await definitionValidator(
      'work-block-provider.json',
      'WorkBlockProviderEvent',
    );
    expect(validate({ ...started, context: undefined })).toBe(false);
    expect(validate({ ...started, start: undefined })).toBe(false);
    const base = {
      schemaVersion: 'work-block-provider/1',
      provider: 'calendar',
      observedAt: '2026-12-19T03:00:00Z',
    };
    expect(validate({ ...base, type: 'extended', key: 'e1' })).toBe(false);
    expect(
      validate({ ...base, type: 'extended', key: 'e1', plannedEnd: '2026-12-19T12:00:00Z' }),
    ).toBe(true);
    expect(validate({ ...base, type: 'context_updated', key: 'e1' })).toBe(false);
    expect(validate({ ...base, type: 'context_updated', key: 'e1', context })).toBe(true);
    expect(validate({ ...base, type: 'ended' })).toBe(false);
    expect(validate({ ...base, type: 'ended', key: 'e1' })).toBe(true);
    expect(validate({ ...base, type: 'health' })).toBe(false);
    expect(validate({ ...base, type: 'health', healthy: false })).toBe(true);
  });

  it('has no way to shorten a block', async () => {
    const validate = await definitionValidator(
      'work-block-provider.json',
      'WorkBlockProviderEvent',
    );
    expect(validate({ ...started, type: 'shortened' })).toBe(false);
    expect(validate({ ...started, action: 'end_now' })).toBe(false);
  });

  it('refuses malformed providers, hosts and versions', async () => {
    const validate = await definitionValidator(
      'work-block-provider.json',
      'WorkBlockProviderEvent',
    );
    expect(validate({ ...started, provider: 'Docket Tasks' })).toBe(false);
    expect(validate({ ...started, schemaVersion: 'work-block-provider/2' })).toBe(false);
    expect(
      validate({
        ...started,
        context: { ...context, requiredSites: [{ host: 'https://snorkel.ai' }] },
      }),
    ).toBe(false);
    expect(validate({ ...started, context: { ...context, title: '' } })).toBe(false);
  });
});

describe('work block plugins', () => {
  it('needs a command for scripts and agents only', async () => {
    const validate = await definitionValidator(
      'work-block-provider.json',
      'WorkBlockPluginManifest',
    );
    const manifest = {
      schemaVersion: 'work-block-plugin/1',
      id: 'com.example.timer',
      name: 'Timer',
    };
    expect(validate({ ...manifest, kind: 'script' })).toBe(false);
    expect(
      validate({ ...manifest, kind: 'script', command: './timer.sh' }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(
      validate({
        ...manifest,
        kind: 'agent',
        command: 'claude',
        arguments: ['-p', 'watch my plan'],
      }),
    ).toBe(true);
    expect(validate({ ...manifest, kind: 'callback' })).toBe(true);
    expect(validate({ ...manifest, kind: 'webhook' })).toBe(true);
  });

  it('signs webhook deliveries', async () => {
    const validate = await definitionValidator(
      'work-block-provider.json',
      'WorkBlockWebhookDelivery',
    );
    const delivery = {
      deliveryId: '8f0e2c3a-1b4d-4e5f-9a6b-7c8d9e0f1a2b',
      sentAt: '2026-12-19T03:00:01Z',
      event: started,
      signature: 'a'.repeat(64),
    };
    expect(validate(delivery), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...delivery, signature: 'nope' })).toBe(false);
    expect(validate({ ...delivery, signature: undefined })).toBe(false);
  });
});

describe('judging changes on the device', () => {
  it('describes a tab and its verdict', async () => {
    const change = await definitionValidator(
      'work-block-provider.json',
      'WorkBlockEnvironmentChange',
    );
    expect(
      change({
        kind: 'tab',
        platform: 'macos',
        appID: 'com.google.Chrome',
        url: 'https://www.youtube.com/watch?v=x',
        tabTitle: 'Video',
        profileKey: 'k1',
        observedAt: '2026-12-19T03:05:00Z',
      }),
      JSON.stringify(change.errors),
    ).toBe(true);
    expect(
      change({
        kind: 'notification',
        platform: 'macos',
        appID: 'x',
        observedAt: '2026-12-19T03:05:00Z',
      }),
    ).toBe(false);
    const verdict = await definitionValidator('work-block-provider.json', 'WorkBlockVerdict');
    expect(
      verdict({
        decision: 'block',
        decidedBy: 'model',
        scope: 'host',
        reason: 'Not part of Label Snorkel tasks.',
      }),
    ).toBe(true);
    expect(verdict({ decision: 'block', decidedBy: 'fail_closed', scope: 'exact' })).toBe(true);
    expect(verdict({ decision: 'maybe', decidedBy: 'model', scope: 'host' })).toBe(false);
  });
});
