import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { matchAdapterHint, resolveSiteAdapter } from '@openpath/core/adapters';
import { buildLocalizedGuidance } from '@openpath/core/guidance';
import { scanDocument } from '@openpath/core/parser';
import { classifySensitiveField } from '@openpath/core/privacy';

describe('v0.2.2 Intelligent Form Guide', () => {
  it('enforces strict completion invariants and never falsely marks entire form complete', () => {
    document.body.innerHTML = `
      <form>
        <fieldset>
          <legend>Safe</legend>
          <label for="a">Name</label>
          <input id="a" name="name" type="text" required value="Synthetic" />
          <label for="b">Email</label>
          <input id="b" name="email" type="email" required value="not-valid-email" />
        </fieldset>
      </form>
    `;
    const snap = scanDocument(document, { originOverride: 'https://forms.example.test' });
    expect(snap.taskGraph.counts.completedRequired).toBe(1);
    expect(snap.taskGraph.counts.requiredFields).toBe(2);
    expect(snap.taskGraph.counts.invalidRequiredFields).toBe(1);
    expect(snap.taskGraph.allVisibleRequiredComplete).toBe(false);

    (document.getElementById('b') as HTMLInputElement).value = 'test@example.com';
    const validSnap = scanDocument(document, { originOverride: 'https://forms.example.test' });
    expect(validSnap.taskGraph.counts.completedRequired).toBe(2);
    expect(validSnap.taskGraph.counts.invalidRequiredFields).toBe(0);
    expect(validSnap.taskGraph.counts.unknownRequiredFields).toBe(0);
    expect(validSnap.taskGraph.allVisibleRequiredComplete).toBe(true);
  });

  it('skips value access (getter traps) for all v0.2.2 sensitive categories across EN/HI/MR', () => {
    document.body.innerHTML = `
      <form>
        <fieldset>
          <legend>Profile Sensitive</legend>
          <input id="s-aadhaar" name="x1" type="text" aria-label="आधार क्रमांक" value="A" />
          <input id="s-otp" name="x2" type="text" aria-label="ओटीपी" value="B" />
          <input id="s-captcha" name="x3" type="text" aria-label="कॅप्चा" value="C" />
          <input id="s-pass" name="x4" type="password" aria-label="पासवर्ड" value="D" />
          <input id="s-bank" name="x5" type="text" aria-label="बँक खाते क्रमांक" value="E" />
          <input id="s-rel" name="x6" type="text" aria-label="धर्म" value="F" />
          <input id="s-caste" name="x7" type="text" aria-label="जाती" value="G" />
          <input id="s-inc" name="x8" type="text" aria-label="उत्पन्न" value="H" />
          <input id="s-dis" name="x9" type="text" aria-label="दिव्यांग" value="I" />
          <input id="s-cert" name="x10" type="text" aria-label="प्रमाणपत्र क्रमांक बारकोड" value="J" />
          <input id="s-dob" name="x11" type="date" aria-label="जन्मतारीख" value="2005-01-01" />
          <input id="s-guard" name="x12" type="text" aria-label="पालक ओळख" value="K" />
          <input id="s-file" name="x13" type="file" aria-label="दस्तऐवज अपलोड" />
        </fieldset>
      </form>
    `;

    const ids = [
      's-aadhaar', 's-otp', 's-captcha', 's-pass', 's-bank', 's-rel',
      's-caste', 's-inc', 's-dis', 's-cert', 's-dob', 's-guard', 's-file',
    ];
    const spies = ids.map((id) => vi.spyOn(document.getElementById(id) as HTMLInputElement, 'value', 'get'));

    const snap = scanDocument(document, { originOverride: 'https://forms.example.test' });
    expect(snap.fields).toHaveLength(0);
    expect(snap.privacy.excludedSensitiveCount).toBe(ids.length);
    expect(snap.taskGraph.manualReviewSections).toContain('Profile Sensitive');
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());

    expect(
      classifySensitiveField({ type: 'text', autocomplete: 'bday', name: 'x', id: '', label: '', ariaLabel: '' })
    ).toBe('dob');
  });

  it('produces deterministic locale-aware EN/HI/MR guidance with fictional examples', () => {
    document.body.innerHTML = `
      <form>
        <label for="em">Contact Email</label>
        <input id="em" name="email" type="email" required />
      </form>
    `;
    const snap = scanDocument(document, { originOverride: 'https://generic.example.org' });
    const field = snap.fields[0]!;

    const en = buildLocalizedGuidance(field, 'en', snap.page.origin);
    const hi = buildLocalizedGuidance(field, 'hi', snap.page.origin);
    const mr = buildLocalizedGuidance(field, 'mr', snap.page.origin);

    expect(en.sentence).toContain('required');
    expect(hi.sentence).toContain('ज़रूरी');
    expect(mr.sentence).toContain('आवश्यक');
    expect(en.exampleNote).toContain('name@example.com');
    expect(hi.exampleNote).toContain('काल्पनिक');
    expect(mr.exampleNote).toContain('काल्पनिक');
  });

  it('scopes MahaDBT adapter strictly to official HTTPS hostname with generic fallback elsewhere', () => {
    expect(resolveSiteAdapter('https://mahadbt.maharashtra.gov.in')?.id).toBe('mahadbt-readonly');
    expect(resolveSiteAdapter('http://mahadbt.maharashtra.gov.in')).toBeNull();
    expect(resolveSiteAdapter('https://mahadbt.maharashtra.gov.in.evil.test')).toBeNull();
    expect(resolveSiteAdapter('https://example.org')).toBeNull();

    const adapter = resolveSiteAdapter('https://mahadbt.maharashtra.gov.in');
    const hint = matchAdapterHint(adapter, 'Taluka', 'Address Information');
    expect(hint?.id).toBe('mahadbt-address-hierarchy');
    expect(hint?.explanation.mr).toContain('राज्य → जिल्हा → तालुका');
  });

  it('scans mahadbt-synthetic.html with manual review section, cascading dropdowns, repeated rows, and conditional hostel step', () => {
    const html = readFileSync(path.resolve(process.cwd(), 'fixtures', 'mahadbt-synthetic.html'), 'utf8');
    const dom = new JSDOM(html, { url: 'http://127.0.0.1:4173/mahadbt-synthetic.html', runScripts: 'dangerously' });
    const doc = dom.window.document;

    const initial = scanDocument(doc, { originOverride: 'http://127.0.0.1:4173' });
    expect(initial.privacy.excludedSensitiveCount).toBe(13);
    expect(initial.taskGraph.manualReviewSections).toContain('Personal Profile (Manual Review Sensitive Items)');
    expect(initial.taskGraph.steps.some((s) => s.isRepeatedGroup)).toBe(true);

    // Trigger cascading state -> district dropdown update
    const stateEl = doc.getElementById('addr-state') as HTMLSelectElement;
    stateEl.value = 'MH';
    stateEl.dispatchEvent(new dom.window.Event('change'));
    const distEl = doc.getElementById('addr-district') as HTMLSelectElement;
    expect(distEl.options.length).toBeGreaterThan(2);

    // Trigger conditional Hosteller fields reveal
    const hostelEl = doc.getElementById('hostel-cat') as HTMLSelectElement;
    hostelEl.value = 'hostel';
    hostelEl.dispatchEvent(new dom.window.Event('change'));
    const afterHostel = scanDocument(doc, { originOverride: 'http://127.0.0.1:4173' });
    expect(afterHostel.fields.length).toBeGreaterThan(initial.fields.length);
  });
});
