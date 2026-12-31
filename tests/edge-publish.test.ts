import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  EXPECTED_PRODUCT_ID,
  assertNewerVersion,
  runEdgeWorkflow,
  validateManifest,
  validateReleaseTag,
} from '../scripts/edge-publish.mjs';

const validManifest = {
  manifest_version: 3,
  name: 'OpenPath',
  version: '0.2.4',
  permissions: ['activeTab', 'scripting', 'storage', 'sidePanel'],
};

const validEnv = {
  EDGE_PUBLISH_ENABLED: 'true',
  EDGE_CLIENT_ID: 'client-id-fixture',
  EDGE_API_KEY: 'super-secret-edge-key-never-log',
};

describe('edge-publish.mjs (Edge Add-ons API v1.1)', () => {
  let dir = '';
  let zipPath = '';

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'openpath-edge-test-'));
    zipPath = path.join(dir, 'openpath-0.2.4-edge-mv3.zip');
    writeFileSync(zipPath, Buffer.from('mock-zip-bytes'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('enforces strict increasing semver above last published 0.2.3', () => {
    expect(() => assertNewerVersion('0.2.4', '0.2.3')).not.toThrow();
    expect(() => assertNewerVersion('0.3.0', '0.2.3')).not.toThrow();
    expect(() => assertNewerVersion('0.2.3', '0.2.3')).toThrow();
    expect(() => assertNewerVersion('0.2.2', '0.2.3')).toThrow();
    expect(() => assertNewerVersion('bad', '0.2.3')).toThrow();
  });

  it('validates MV3 manifest version, permissions, and privacy guards', () => {
    expect(validateManifest(validManifest, '0.2.4').version).toBe('0.2.4');
    expect(() => validateManifest(validManifest, '0.2.5')).toThrow();
    expect(() =>
      validateManifest({ ...validManifest, permissions: ['activeTab', 'tabs'] }, '0.2.4')
    ).toThrow();
    expect(() =>
      validateManifest({ ...validManifest, host_permissions: ['<all_urls>'] }, '0.2.4')
    ).toThrow();
    expect(() =>
      validateManifest({ ...validManifest, web_accessible_resources: [{ resources: ['a.js'], matches: ['<all_urls>'] }] }, '0.2.4')
    ).toThrow();
  });

  it('dry-run makes zero network calls and redacts secrets', async () => {
    let called = 0;
    const res = await runEdgeWorkflow({
      mode: 'dry-run',
      zipPath,
      manifest: validManifest,
      version: '0.2.4',
      env: validEnv,
      commitSubmission: true,
      fetchImpl: async () => {
        called++;
        throw new Error('Must not call network in dry-run');
      },
    });
    expect(called).toBe(0);
    expect(JSON.stringify(res)).not.toContain('super-secret-edge-key-never-log');
  });

  it('fails closed when opt-in is disabled or secrets are missing', async () => {
    let called = 0;
    const mockFetch = async () => {
      called++;
      throw new Error('Must not call network');
    };
    await expect(
      runEdgeWorkflow({
        mode: 'publish',
        zipPath,
        manifest: validManifest,
        version: '0.2.4',
        env: {},
        fetchImpl: mockFetch,
      })
    ).rejects.toThrow(/EDGE_PUBLISH_ENABLED/);

    await expect(
      runEdgeWorkflow({
        mode: 'publish',
        zipPath,
        manifest: validManifest,
        version: '0.2.4',
        env: { EDGE_PUBLISH_ENABLED: 'true', EDGE_CLIENT_ID: 'only-id' },
        fetchImpl: mockFetch,
      })
    ).rejects.toThrow(/EDGE_API_KEY/);
    expect(called).toBe(0);
  });

  it('executes full v1.1 upload -> poll -> publish -> poll sequence with exact headers', async () => {
    const calls: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
    const responses = [
      {
        status: 202,
        ok: true,
        headers: new Headers({ location: `/v1/products/${EXPECTED_PRODUCT_ID}/submissions/draft/package/operations/op-up-1` }),
        json: async () => ({}),
      },
      { status: 200, ok: true, headers: new Headers(), json: async () => ({ status: 'InProgress' }) },
      { status: 200, ok: true, headers: new Headers(), json: async () => ({ status: 'Succeeded' }) },
      {
        status: 202,
        ok: true,
        headers: new Headers({ location: `/v1/products/${EXPECTED_PRODUCT_ID}/submissions/operations/op-pub-1` }),
        json: async () => ({}),
      },
      { status: 200, ok: true, headers: new Headers(), json: async () => ({ status: 'Succeeded' }) },
    ];
    let idx = 0;
    const res = await runEdgeWorkflow({
      mode: 'publish',
      zipPath,
      manifest: validManifest,
      version: '0.2.4',
      env: validEnv,
      commitSubmission: true,
      notes: 'Synthetic test release',
      pollIntervalMs: 0,
      sleepImpl: async () => {},
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), method: init.method, headers: init.headers });
        return responses[idx++]!;
      },
    });
    expect(res.status).toBe('submitted');
    expect(calls).toHaveLength(5);
    expect(calls[0]!.method).toBe('POST');
    expect(calls[0]!.url).toContain(`/v1/products/${EXPECTED_PRODUCT_ID}/submissions/draft/package`);
    expect(calls[0]!.headers.Authorization).toBe(`ApiKey ${validEnv.EDGE_API_KEY}`);
    expect(calls[0]!.headers['X-ClientID']).toBe(validEnv.EDGE_CLIENT_ID);
    expect(calls[0]!.headers['Content-Type']).toBe('application/zip');
    expect(calls[3]!.url).toContain(`/v1/products/${EXPECTED_PRODUCT_ID}/submissions`);
    expect(calls[3]!.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
  });

  it('aborts before publish on HTTP 409 conflict or failed upload', async () => {
    const calls: string[] = [];
    await expect(
      runEdgeWorkflow({
        mode: 'publish',
        zipPath,
        manifest: validManifest,
        version: '0.2.4',
        env: validEnv,
        commitSubmission: true,
        fetchImpl: async (url) => {
          calls.push(String(url));
          return { status: 409, ok: false, headers: new Headers(), json: async () => ({}) };
        },
      })
    ).rejects.toThrow(/409/);
    expect(calls).toHaveLength(1);

    let step = 0;
    await expect(
      runEdgeWorkflow({
        mode: 'publish',
        zipPath,
        manifest: validManifest,
        version: '0.2.4',
        env: validEnv,
        commitSubmission: true,
        pollIntervalMs: 0,
        sleepImpl: async () => {},
        fetchImpl: async () => {
          step++;
          if (step === 1) {
            return {
              status: 202,
              ok: true,
              headers: new Headers({ location: `/v1/products/${EXPECTED_PRODUCT_ID}/submissions/draft/package/operations/op-fail` }),
              json: async () => ({}),
            };
          }
          return { status: 200, ok: true, headers: new Headers(), json: async () => ({ status: 'Failed', errorCode: 'InvalidPackage' }) };
        },
      })
    ).rejects.toThrow(/InvalidPackage/);
    expect(step).toBe(2);
  });

  it('rejects malformed, leading-zero, and command-injection tags or versions', () => {
    expect(validateReleaseTag('v0.2.4', '0.2.4', '0.2.3')).toBe('0.2.4');
    const badTags = [
      '0.2.4',
      'v01.2.4',
      'v0.02.4',
      'v0.2.04',
      'v0.2.4-rc.1',
      'v0.2.4+build.1',
      'v0.2.4 ',
      'v0.2.4\n',
      'v0.2.4; id',
      'v0.2.4$(whoami)',
      'v0.2.4`id`',
      'v0.2.3',
      'v0.2.2',
      'v0.2.5',
    ];
    for (const bad of badTags) {
      expect(() => validateReleaseTag(bad, '0.2.4', '0.2.3')).toThrow();
    }
  });

  it('keeps workflow free of shell interpolation and workflow_dispatch live publish', () => {
    const yml = readFileSync(path.join(process.cwd(), '.github', 'workflows', 'edge-release.yml'), 'utf8');
    // Must not allow workflow_dispatch to trigger live submission.
    expect(yml).not.toContain('inputs.dry_run');
    expect(yml).toContain("github.event_name == 'push'");
    // No GitHub expression interpolation inside any `run:` script block.
    const runBlocks = yml.split(/^\s*run:\s*\|?\s*\r?\n/m).slice(1);
    expect(runBlocks.length).toBeGreaterThanOrEqual(4);
    for (const block of runBlocks) {
      const lines: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (/^\s{0,8}\S/.test(line) && !/^\s{10,}/.test(line)) break;
        lines.push(line);
      }
      expect(lines.join('\n')).not.toContain('${{');
    }
  });
});
