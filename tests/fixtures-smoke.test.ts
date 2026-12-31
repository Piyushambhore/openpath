import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { scanDocument } from '@openpath/core/parser';
import { validateOpenPathSnapshot } from '@openpath/core/schema';

const FIXTURES_DIR = path.resolve(process.cwd(), 'fixtures');

const FIXTURE_FILES = [
  'scholarship.html',
  'job-application.html',
  'healthcare-appointment.html',
  'booking.html',
  'address.html',
  'multilingual.html',
  'missing-conflicting.html',
  'spa-conditional.html',
  'expired-session.html',
  'sensitive-fields.html',
  'malicious-canary.html',
  'international-formats.html',
  'server-errors.html',
  'nested-iframes.html',
  'mahadbt-synthetic.html',
  'practice.html',
  'public-services.html',
  'checkout-dummy.html',
  'no-form.html',
];

describe('synthetic fixture smoke tests', () => {
  for (const filename of FIXTURE_FILES) {
    it(`scans ${filename} into a valid value-free OpenPath snapshot`, () => {
      const html = readFileSync(path.join(FIXTURES_DIR, filename), 'utf8');
      const dom = new JSDOM(html, { url: `http://127.0.0.1:4173/${filename}` });
      const snap = scanDocument(dom.window.document, {
        originOverride: 'http://127.0.0.1:4173',
      });

      expect(validateOpenPathSnapshot(snap)).not.toBeNull();
      expect(snap.privacy.valuesCaptured).toBe(false);
      expect(snap.page.origin).toBe('http://127.0.0.1:4173');
    });
  }

  it('keeps sensitive-fields.html values completely absent from serialized snapshot', () => {
    const html = readFileSync(path.join(FIXTURES_DIR, 'sensitive-fields.html'), 'utf8');
    const dom = new JSDOM(html, { url: 'http://127.0.0.1:4173/sensitive-fields.html' });
    const snap = scanDocument(dom.window.document, {
      originOverride: 'http://127.0.0.1:4173',
    });
    const json = JSON.stringify(snap);

    expect(snap.privacy.excludedSensitiveCount).toBe(8);
    expect(snap.privacy.excludedHiddenCount).toBe(2);
    expect(snap.privacy.excludedDisabledCount).toBe(1);
    expect(snap.privacy.crossOriginFrameCount).toBe(1);
    expect(snap.privacy.untrustedInstructionWarnings).toBe(1);

    for (const secret of [
      'SyntheticUser',
      'HIDDEN_SYNTHETIC_TOKEN_DO_NOT_READ',
      'FAKE_PASSWORD_999',
      '4111111111111111',
      '000011112222',
      'ABCDE1234F',
      'TEST0001234',
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it('detects session timeout and CAPTCHA warning on expired-session.html', () => {
    const html = readFileSync(path.join(FIXTURES_DIR, 'expired-session.html'), 'utf8');
    const dom = new JSDOM(html, { url: 'http://127.0.0.1:4173/expired-session.html' });
    const snap = scanDocument(dom.window.document, {
      originOverride: 'http://127.0.0.1:4173',
    });

    expect(snap.page.sessionExpiredDetected).toBe(true);
    expect(snap.page.authOrCaptchaDetected).toBe(true);
    expect(snap.privacy.excludedByCategory.password).toBe(1);
  });
});
