import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { repoRoot } from './schema-validator';

describe('internal versioned artifacts', () => {
  it('publishes matching internal JavaScript and Kotlin Maven coordinates', async () => {
    const pkg = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
    const kotlinBuild = await readFile(
      join(repoRoot, 'generated', 'kotlin', 'build.gradle.kts'),
      'utf8',
    );

    expect(pkg.name).toBe('@thehypertextstudio/curfew-protocols');
    // Keep every coordinated consumer on a strict SemVer release at or above 0.1.0.
    expect(pkg.version).toMatch(/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/);
    expect(pkg.version).not.toMatch(/^0\.0\./);
    expect(pkg.files).toContain('generated/kotlin/build.gradle.kts');
    expect(pkg.files).toContain('generated/kotlin/src/main');
    expect(pkg.files).not.toContain('generated/kotlin');
    expect(kotlinBuild).toContain('group = "studio.hypertext.curfew"');
    expect(kotlinBuild).toContain(`version = "${pkg.version}"`);
    expect(kotlinBuild).toContain('maven-publish');
    expect(pkg.exports['./validation']).toEqual({
      types: './generated/typescript/validation.d.ts',
      import: './generated/typescript/validation.js',
    });
  });

  it('documents only the current versioned consumer coordinates', async () => {
    const pkg = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
    const readme = await readFile(join(repoRoot, 'README.md'), 'utf8');

    expect(readme).toContain(`exact: "${pkg.version}"`);
    expect(readme).toContain(`:${pkg.version}")`);
    expect(readme).not.toContain('0.3.0');
  });

  it('runs generated-output checks without cross-file write races', async () => {
    const pkg = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));

    expect(pkg.scripts.test).toContain('--no-file-parallelism');
  });

  it('keeps remote lock scopes internal to the GitHub Packages contract', async () => {
    const pkg = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
    const oauth = JSON.parse(await readFile(join(repoRoot, 'schemas', 'oauth.json'), 'utf8'));

    expect(oauth.definitions.CurfewOAuthScope.enum).toEqual(
      expect.arrayContaining(['curfew:lock:device', 'curfew:lock:all']),
    );
    expect(pkg.publishConfig.registry).toBe('https://npm.pkg.github.com');
    expect(pkg.name).toMatch(/^@thehypertextstudio\//);
  });

  it('ships the no-deadline alarm contract without the retired duration fields', async () => {
    const validationPath = join(repoRoot, 'generated', 'typescript', 'validation.js');
    const validation = (await import(
      `${pathToFileURL(validationPath).href}?test=${Date.now()}`
    )) as {
      addCurfewProtocolKeywords(ajv: Ajv): Ajv;
    };
    const alarm = JSON.parse(await readFile(join(repoRoot, 'schemas', 'alarm.json'), 'utf8'));
    const ajv = validation.addCurfewProtocolKeywords(new Ajv({ strict: true, allErrors: true }));
    const validate = ajv.compile({
      $ref: `${alarm.$id}#/definitions/AlarmConfiguration`,
      definitions: alarm.definitions,
      $id: alarm.$id,
    });

    expect(
      validate({
        ringDurationSeconds: 120,
        quietIntervalSeconds: 60,
        selectedDeviceIds: ['018f4f45-a055-7502-8b0c-7276bfe16c8f'],
      }),
    ).toBe(true);
    expect(
      validate({
        maximumAttempts: 3,
        ringDurationSeconds: 120,
        quietIntervalSeconds: 60,
        campaignDurationSeconds: 960,
        selectedDeviceIds: ['018f4f45-a055-7502-8b0c-7276bfe16c8f'],
      }),
    ).toBe(false);
  });
});
