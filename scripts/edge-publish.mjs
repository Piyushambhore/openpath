#!/usr/bin/env node
/**
 * Secure Microsoft Edge Add-ons REST API v1.1 verifier and publisher for OpenPath.
 *
 * Official docs:
 *   https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api?tabs=v1-1
 *
 * Uses ONLY documented v1.1 headers & endpoints:
 *   Authorization: ApiKey <EDGE_API_KEY>
 *   X-ClientID: <EDGE_CLIENT_ID>
 *   POST /v1/products/{productId}/submissions/draft/package
 *   GET  /v1/products/{productId}/submissions/draft/package/operations/{operationId}
 *   POST /v1/products/{productId}/submissions
 *   GET  /v1/products/{productId}/submissions/operations/{operationId}
 *
 * Never echoes secrets. Fails closed on disabled opt-in, missing secrets,
 * invalid manifest/permissions/privacy, non-increasing version, or active submission.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EDGE_API_BASE = 'https://api.addons.microsoftedge.microsoft.com';
export const EXPECTED_PRODUCT_ID = 'c8717063-e5a8-4ed3-be25-0357cc9e5560';
export const ALLOWED_MV3_PERMISSIONS = ['activeTab', 'scripting', 'sidePanel', 'storage'];
export const REQUIRED_SECRETS = ['EDGE_CLIENT_ID', 'EDGE_API_KEY'];

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const TAG_RE = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseSemver(version) {
  if (typeof version !== 'string' || !SEMVER_RE.test(version)) {
    throw new Error(`Expected strict canonical X.Y.Z semver version, got invalid input.`);
  }
  return version.split('.').map((n) => Number(n));
}

export function validateReleaseTag(tagName, packageVersion, lastPublished) {
  if (typeof tagName !== 'string' || !TAG_RE.test(tagName)) {
    throw new Error('Release tag must match strict anchored ^v(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$.');
  }
  const tagVersion = tagName.slice(1);
  parseSemver(packageVersion);
  parseSemver(lastPublished);
  if (tagVersion !== packageVersion) {
    throw new Error(`Release tag version (${tagVersion}) does not match package.json (${packageVersion}).`);
  }
  assertNewerVersion(tagVersion, lastPublished);
  return tagVersion;
}

export function assertNewerVersion(candidate, lastPublished) {
  const [a1, b1, c1] = parseSemver(candidate);
  const [a2, b2, c2] = parseSemver(lastPublished);
  const newer = a1 > a2 || (a1 === a2 && (b1 > b2 || (b1 === b2 && c1 > c2)));
  if (!newer) {
    throw new Error(
      `Refusing non-increasing version ${candidate} (must be > last published ${lastPublished}).`
    );
  }
}

export function validateManifest(manifest, expectedVersion) {
  if (!manifest || typeof manifest !== 'object') {
    throw new Error('Invalid manifest object.');
  }
  if (manifest.manifest_version !== 3) {
    throw new Error(`Expected MV3 manifest, got manifest_version=${manifest.manifest_version}`);
  }
  parseSemver(expectedVersion);
  if (manifest.version !== expectedVersion) {
    throw new Error(`Manifest version ${manifest.version} does not match expected ${expectedVersion}.`);
  }
  const perms = [...(manifest.permissions ?? [])].sort();
  if (JSON.stringify(perms) !== JSON.stringify(ALLOWED_MV3_PERMISSIONS)) {
    throw new Error(`Unexpected manifest permissions: ${JSON.stringify(perms)}`);
  }
  for (const key of ['host_permissions', 'optional_host_permissions', 'optional_permissions', 'content_scripts', 'web_accessible_resources']) {
    if (Array.isArray(manifest[key]) && manifest[key].length > 0) {
      throw new Error(`Privacy/security guard rejected non-empty ${key}.`);
    }
  }
  return { name: manifest.name, version: manifest.version, permissions: perms };
}

export function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function resolveOperationUrl(locationHeader) {
  if (!locationHeader) return null;
  if (locationHeader.startsWith('https://')) return locationHeader;
  if (locationHeader.startsWith('/')) return `${EDGE_API_BASE}${locationHeader}`;
  return `${EDGE_API_BASE}/${locationHeader}`;
}

export function authHeaders(env, extra = {}) {
  return {
    Authorization: `ApiKey ${env.EDGE_API_KEY}`,
    'X-ClientID': env.EDGE_CLIENT_ID,
    ...extra,
  };
}

export async function pollOperation({
  url,
  env,
  fetchImpl,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)),
  maxAttempts = 30,
  intervalMs = 5000,
}) {
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetchImpl(url, { method: 'GET', headers: authHeaders(env) });
    if (!res.ok) {
      throw new Error(`Edge operation status request failed with HTTP ${res.status}.`);
    }
    const body = await res.json();
    const status = String(body?.status ?? '');
    if (status === 'Succeeded') return body;
    if (status === 'Failed') {
      const code = body?.errorCode ?? 'unknown';
      throw new Error(`Edge operation failed (errorCode=${code}).`);
    }
    if (i < maxAttempts - 1) await sleepImpl(intervalMs);
  }
  throw new Error('Timed out waiting for Edge Add-ons operation.');
}

export async function runEdgeWorkflow({
  mode,
  zipPath,
  manifest,
  version,
  lastPublished = '0.2.3',
  productId = EXPECTED_PRODUCT_ID,
  env = {},
  commitSubmission = false,
  notes = '',
  fetchImpl = globalThis.fetch,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)),
  pollIntervalMs = 5000,
}) {
  if (!UUID_RE.test(productId) || productId.toLowerCase() !== EXPECTED_PRODUCT_ID) {
    throw new Error(`Unexpected Edge product ID: ${productId}`);
  }
  const verified = validateManifest(manifest, version);
  if (!existsSync(zipPath)) {
    throw new Error(`Extension ZIP not found: ${zipPath}`);
  }
  const zipBytes = readFileSync(zipPath);
  const sha256 = sha256Buffer(zipBytes);
  const artifact = {
    file: path.basename(zipPath),
    bytes: zipBytes.length,
    sha256,
    manifest: verified,
  };

  if (mode === 'verify') {
    return { mode: 'verify', status: 'ok', artifact };
  }

  assertNewerVersion(version, lastPublished);

  const uploadUrl = `${EDGE_API_BASE}/v1/products/${productId}/submissions/draft/package`;
  const publishUrl = `${EDGE_API_BASE}/v1/products/${productId}/submissions`;

  if (mode === 'dry-run') {
    return {
      mode: 'dry-run',
      status: 'ok',
      artifact,
      productId,
      wouldCommit: commitSubmission,
      requests: [
        `POST ${uploadUrl} (Authorization: ApiKey <REDACTED>, X-ClientID: <REDACTED>, Content-Type: application/zip)`,
        `GET ${EDGE_API_BASE}/v1/products/${productId}/submissions/draft/package/operations/{operationId}`,
        ...(commitSubmission
          ? [
              `POST ${publishUrl} (Content-Type: application/x-www-form-urlencoded)`,
              `GET ${EDGE_API_BASE}/v1/products/${productId}/submissions/operations/{operationId}`,
            ]
          : []),
      ],
    };
  }

  if (String(env.EDGE_PUBLISH_ENABLED ?? '').toLowerCase() !== 'true') {
    throw new Error("EDGE_PUBLISH_ENABLED is not set to 'true'. Refusing live Edge publish.");
  }
  const missing = REQUIRED_SECRETS.filter((k) => !String(env[k] ?? '').trim());
  if (missing.length > 0) {
    throw new Error(`Missing required secrets: ${missing.join(', ')}`);
  }

  // 1. Upload draft package ZIP.
  const uploadRes = await fetchImpl(uploadUrl, {
    method: 'POST',
    headers: authHeaders(env, { 'Content-Type': 'application/zip' }),
    body: zipBytes,
  });
  if (uploadRes.status === 409) {
    throw new Error('Existing Edge submission/certification is in progress (HTTP 409). Failing closed.');
  }
  if (uploadRes.status !== 202 && !uploadRes.ok) {
    throw new Error(`Edge package upload rejected with HTTP ${uploadRes.status}.`);
  }
  const uploadOpUrl = resolveOperationUrl(uploadRes.headers.get('location'));
  if (!uploadOpUrl) {
    throw new Error('Edge upload response did not include a Location operation URL.');
  }
  await pollOperation({ url: uploadOpUrl, env, fetchImpl, sleepImpl, intervalMs: pollIntervalMs });

  if (!commitSubmission) {
    return { mode: 'publish', status: 'draft_uploaded', artifact, productId };
  }

  // 2. Submit draft for review/publication.
  const formBody = new URLSearchParams();
  if (notes) formBody.set('notes', notes);
  const pubRes = await fetchImpl(publishUrl, {
    method: 'POST',
    headers: authHeaders(env, { 'Content-Type': 'application/x-www-form-urlencoded' }),
    body: formBody.toString(),
  });
  if (pubRes.status === 409) {
    throw new Error('Existing Edge submission/certification is already in progress (HTTP 409). Failing closed.');
  }
  if (pubRes.status !== 202 && !pubRes.ok) {
    throw new Error(`Edge submission publish rejected with HTTP ${pubRes.status}.`);
  }
  const pubOpUrl = resolveOperationUrl(pubRes.headers.get('location'));
  if (pubOpUrl) {
    await pollOperation({ url: pubOpUrl, env, fetchImpl, sleepImpl, intervalMs: pollIntervalMs });
  }

  return { mode: 'publish', status: 'submitted', artifact, productId };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const name = k.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[name] = 'true';
      else {
        args[name] = next;
        i++;
      }
    }
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  const mode = args.mode;
  if (!['verify', 'dry-run', 'publish'].includes(mode)) {
    console.error('Usage: node scripts/edge-publish.mjs --mode verify|dry-run|publish --zip <zip> --manifest <manifest.json> --version <X.Y.Z>');
    process.exit(2);
  }
  const manifest = JSON.parse(readFileSync(args.manifest, 'utf8'));
  const commitSubmission =
    args['draft-only'] !== 'true' &&
    String(process.env.EDGE_COMMIT_SUBMISSION ?? 'false').toLowerCase() === 'true';

  runEdgeWorkflow({
    mode,
    zipPath: args.zip,
    manifest,
    version: args.version,
    lastPublished: args['last-published'] ?? process.env.EDGE_LAST_PUBLISHED_VERSION ?? '0.2.3',
    productId: args['product-id'] ?? EXPECTED_PRODUCT_ID,
    env: process.env,
    commitSubmission,
    notes: args.notes ?? '',
  })
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((err) => {
      console.error(`ERROR: ${err.message}`);
      process.exit(1);
    });
}
