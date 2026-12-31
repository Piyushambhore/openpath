import { describe, expect, it } from 'vitest';
import {
  buildCheckpointFromSnapshot,
  isCheckpointExpired,
  reconcileCheckpointWithLiveScan,
} from '@openpath/core/checkpoint';
import { scanDocument } from '@openpath/core/parser';
import { validateCheckpointRecord } from '@openpath/core/schema';

describe('opt-in local checkpoint', () => {
  it('stores only origin, fingerprint, valid field IDs, and expiry — zero values or URL params', () => {
    document.body.innerHTML = `
      <form>
        <label for="a">Name</label><input id="a" name="name" type="text" required value="Alice Synthetic" />
        <label for="b">Email</label><input id="b" name="email" type="email" required />
      </form>
    `;

    const now = new Date('2026-12-31T10:00:00Z');
    const snap = scanDocument(document, {
      originOverride: 'https://forms.example.org/step1?session=SECRET',
      now: () => now,
    });
    const record = buildCheckpointFromSnapshot(snap, { ttlHours: 12, now });

    expect(record.origin).toBe('https://forms.example.org');
    expect(record.completedFieldIds).toEqual([snap.fields[0]!.fieldId]);
    expect(JSON.stringify(record)).not.toContain('Alice');
    expect(JSON.stringify(record)).not.toContain('SECRET');
    expect(validateCheckpointRecord(record)).not.toBeNull();
    expect(isCheckpointExpired(record, new Date('2026-12-31T21:00:00Z'))).toBe(false);
    expect(isCheckpointExpired(record, new Date('2026-12-31T23:00:00Z'))).toBe(true);
  });

  it('rejects tampered checkpoint records carrying unexpected keys (values/HTML)', () => {
    const tampered = {
      schemaVersion: 'openpath.checkpoint.v1',
      origin: 'https://forms.example.org',
      formFingerprint: 'fp_0123456789abcdef',
      completedFieldIds: ['f0.name.12345678'],
      createdAt: '2026-12-31T10:00:00Z',
      updatedAt: '2026-12-31T10:00:00Z',
      expiresAt: '2027-01-01T10:00:00Z',
      values: { name: 'should-be-rejected' },
    };
    expect(validateCheckpointRecord(tampered)).toBeNull();
  });

  it('rescans live page on resume and NEVER marks missing fields as completed', () => {
    document.body.innerHTML = `
      <form>
        <label for="a">Name</label><input id="a" name="name" type="text" required value="Alice Synthetic" />
        <label for="b">Email</label><input id="b" name="email" type="email" required value="a@example.org" />
      </form>
    `;
    const initial = scanDocument(document, { originOverride: 'https://forms.example.org' });
    const saved = buildCheckpointFromSnapshot(initial);
    expect(saved.completedFieldIds).toHaveLength(2);

    // Simulate reload where field "b" is now empty.
    (document.getElementById('b') as HTMLInputElement).value = '';
    const reloaded = scanDocument(document, { originOverride: 'https://forms.example.org' });
    const reconciled = reconcileCheckpointWithLiveScan(saved, reloaded);

    expect(reconciled.fingerprintMatched).toBe(true);
    expect(reconciled.expired).toBe(false);
    expect(reconciled.matchedStillValidIds).toEqual([initial.fields[0]!.fieldId]);
    expect(reconciled.regressedMissingOrInvalidIds).toEqual([initial.fields[1]!.fieldId]);
  });
});
