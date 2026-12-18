import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { definitionValidator, repoRoot } from './schema-validator';

const start = {
  schemaVersion: 'work-block-start/1',
  profile: 'Snorkel',
  until: '2026-12-18T23:30:00Z',
};

describe('work block start requests', () => {
  it('accepts a profile and an end time', async () => {
    const validate = await definitionValidator('work-block.json', 'WorkBlockStartRequest');
    expect(validate(start), JSON.stringify(validate.errors)).toBe(true);
  });

  it('has no way to end or shorten a block', async () => {
    const validate = await definitionValidator('work-block.json', 'WorkBlockStartRequest');
    expect(validate({ ...start, action: 'end' })).toBe(false);
    expect(validate({ ...start, until: undefined })).toBe(false);
    expect(validate({ ...start, profile: '' })).toBe(false);
    expect(validate({ ...start, until: '2026-12-18 23:30' })).toBe(false);
  });

  it('describes the outcome without echoing an end that was refused', async () => {
    const validate = await definitionValidator('work-block.json', 'WorkBlockStartResult');
    expect(
      validate({ status: 'started', profile: 'Snorkel', until: '2026-12-18T23:30:00Z' }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(
      validate({ status: 'extended', profile: 'Snorkel', until: '2026-12-18T23:30:00Z' }),
    ).toBe(true);
    expect(
      validate({ status: 'unchanged', profile: 'Snorkel', until: '2026-12-18T23:45:00Z' }),
    ).toBe(true);
    expect(validate({ status: 'ended', profile: 'Snorkel', until: '2026-12-18T23:45:00Z' })).toBe(
      false,
    );
  });

  it('registers curfew.start_work_block with the same input shape', async () => {
    const registry = JSON.parse(
      await readFile(join(repoRoot, 'schemas', 'mcp-tools.json'), 'utf8'),
    );
    const workBlock = JSON.parse(
      await readFile(join(repoRoot, 'schemas', 'work-block.json'), 'utf8'),
    );
    const tool = registry.const.tools.find(
      (entry: { name: string }) => entry.name === 'curfew.start_work_block',
    );
    expect(tool).toBeDefined();
    const request = workBlock.definitions.WorkBlockStartRequest;
    expect(tool.inputSchema.required).toEqual(['profile', 'until']);
    expect(request.properties.profile.$ref).toBe('#/definitions/WorkBlockProfileName');
    expect(tool.inputSchema.properties.profile).toEqual({
      type: 'string',
      ...workBlock.definitions.WorkBlockProfileName,
    });
    expect(tool.inputSchema.properties.until).toEqual(workBlock.definitions.UTCInstant);
    expect(JSON.stringify(registry.const.tools)).not.toMatch(/end_work_block|stop_work_block/);
  });
});
