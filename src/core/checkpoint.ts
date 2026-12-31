import {
  OPENPATH_CHECKPOINT_VERSION,
  validateCheckpointRecord,
  type CheckpointRecord,
  type OpenPathSnapshot,
} from './schema';

export const DEFAULT_CHECKPOINT_TTL_HOURS = 24;

export function makeCheckpointStorageKey(origin: string, formFingerprint: string): string {
  return `openpath.checkpoint:${origin}:${formFingerprint}`;
}

/**
 * Creates a strictly non-sensitive checkpoint record from a live snapshot.
 * Stores ONLY origin, structural fingerprint, verified-valid field IDs (never values), and expiry.
 */
export function buildCheckpointFromSnapshot(
  snapshot: OpenPathSnapshot,
  options: { ttlHours?: number; now?: Date; existingCreatedAt?: string } = {}
): CheckpointRecord {
  const now = options.now ?? new Date();
  const ttlHours = Math.min(Math.max(options.ttlHours ?? DEFAULT_CHECKPOINT_TTL_HOURS, 1), 168);
  const createdAt = options.existingCreatedAt ?? now.toISOString();
  const updatedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000).toISOString();

  // Record ONLY currently valid non-sensitive field IDs (never values, never sensitive fields).
  const completedFieldIds = snapshot.fields
    .filter((f) => f.status === 'valid' && f.hasValue)
    .map((f) => f.fieldId);

  const record: CheckpointRecord = {
    schemaVersion: OPENPATH_CHECKPOINT_VERSION,
    origin: snapshot.page.origin,
    formFingerprint: snapshot.page.formFingerprint,
    completedFieldIds,
    createdAt,
    updatedAt,
    expiresAt,
  };

  const validated = validateCheckpointRecord(record);
  if (!validated) {
    throw new Error('Generated checkpoint failed schema validation');
  }
  return validated;
}

export function isCheckpointExpired(record: CheckpointRecord, now: Date = new Date()): boolean {
  const expiresMs = Date.parse(record.expiresAt);
  if (Number.isNaN(expiresMs)) return true;
  return expiresMs <= now.getTime();
}

export interface ReconciledCheckpoint {
  readonly matchedStillValidIds: readonly string[];
  readonly regressedMissingOrInvalidIds: readonly string[];
  readonly fingerprintMatched: boolean;
  readonly expired: boolean;
}

/**
 * Reconciles a saved checkpoint against a fresh live scan.
 * NEVER trusts saved state to mark missing/empty/invalid fields as completed.
 */
export function reconcileCheckpointWithLiveScan(
  saved: CheckpointRecord,
  liveSnapshot: OpenPathSnapshot,
  now: Date = new Date()
): ReconciledCheckpoint {
  const expired = isCheckpointExpired(saved, now);
  const fingerprintMatched =
    saved.origin === liveSnapshot.page.origin &&
    saved.formFingerprint === liveSnapshot.page.formFingerprint;

  if (expired || !fingerprintMatched) {
    return {
      matchedStillValidIds: [],
      regressedMissingOrInvalidIds: [],
      fingerprintMatched,
      expired,
    };
  }

  const liveById = new Map(liveSnapshot.fields.map((f) => [f.fieldId, f]));
  const matchedStillValidIds: string[] = [];
  const regressedMissingOrInvalidIds: string[] = [];

  for (const fieldId of saved.completedFieldIds) {
    const liveField = liveById.get(fieldId);
    if (!liveField) continue;
    if (liveField.status === 'valid' && liveField.hasValue) {
      matchedStillValidIds.push(fieldId);
    } else {
      regressedMissingOrInvalidIds.push(fieldId);
    }
  }

  return {
    matchedStillValidIds,
    regressedMissingOrInvalidIds,
    fingerprintMatched: true,
    expired: false,
  };
}
