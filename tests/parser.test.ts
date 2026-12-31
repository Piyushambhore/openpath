import { describe, expect, it, vi } from 'vitest';
import { scanDocument } from '@openpath/core/parser';

function makeDom(html: string): Document {
  document.documentElement.lang = 'en';
  document.body.innerHTML = html;
  return document;
}

describe('scanDocument', () => {
  it('excludes hidden, disabled, password, payment, otp, identity, and file upload fields without reading values', () => {
    const doc = makeDom(`
      <form>
        <label for="safe-name">Full Name</label>
        <input id="safe-name" name="fullName" type="text" value="SyntheticPerson" required />
        <input type="hidden" name="csrf" value="SECRET_HIDDEN" />
        <div hidden><input id="h2" name="hidden2" type="text" value="HIDDEN_VAL" /></div>
        <input id="dis" name="disabledInput" type="text" disabled value="DISABLED_VAL" />
        <input id="pw" name="password" type="password" value="SUPER_SECRET_PW" />
        <input id="otp" name="otp" type="text" autocomplete="one-time-code" value="987654" />
        <input id="cc" name="cardNumber" type="text" autocomplete="cc-number" value="4111111111111111" />
        <input id="aadhaar" name="aadhaar" type="text" value="123412341234" />
        <input id="file" name="upload" type="file" />
      </form>
    `);

    const pwEl = doc.getElementById('pw') as HTMLInputElement;
    const pwGetter = vi.spyOn(pwEl, 'value', 'get');
    const otpEl = doc.getElementById('otp') as HTMLInputElement;
    const otpGetter = vi.spyOn(otpEl, 'value', 'get');
    const ccEl = doc.getElementById('cc') as HTMLInputElement;
    const ccGetter = vi.spyOn(ccEl, 'value', 'get');

    const snapshot = scanDocument(doc, { originOverride: 'https://forms.example.test' });
    const serialized = JSON.stringify(snapshot);

    expect(pwGetter).not.toHaveBeenCalled();
    expect(otpGetter).not.toHaveBeenCalled();
    expect(ccGetter).not.toHaveBeenCalled();

    expect(snapshot.privacy.valuesCaptured).toBe(false);
    expect(snapshot.fields).toHaveLength(1);
    expect(snapshot.fields[0]?.label).toBe('Full Name');
    expect(snapshot.fields[0]?.hasValue).toBe(true);
    expect(snapshot.fields[0]?.status).toBe('valid');

    expect(serialized).not.toContain('SyntheticPerson');
    expect(serialized).not.toContain('SECRET_HIDDEN');
    expect(serialized).not.toContain('SUPER_SECRET_PW');
    expect(serialized).not.toContain('987654');
    expect(serialized).not.toContain('4111111111111111');
    expect(serialized).not.toContain('123412341234');

    expect(snapshot.privacy.excludedHiddenCount).toBe(2);
    expect(snapshot.privacy.excludedDisabledCount).toBe(1);
    expect(snapshot.privacy.excludedSensitiveCount).toBe(5);
  });

  it('surfaces uncertainty for missing labels, placeholder-only fields, duplicate IDs, and conflicting cues', () => {
    const doc = makeDom(`
      <form>
        <input name="mystery" type="text" />
        <input name="ph" type="text" placeholder="Ref code" />
        <label for="dup">A</label><input id="dup" name="a" type="text" />
        <label for="dup">B</label><input id="dup" name="b" type="text" />
        <label for="conf">Nickname (Optional)</label><input id="conf" name="nick" type="text" required />
      </form>
    `);

    const snap = scanDocument(doc, { originOverride: 'https://forms.example.test' });
    expect(snap.fields).toHaveLength(5);
    expect(snap.fields[0]?.labelUncertain).toBe(true);
    expect(snap.fields[1]?.labelUncertain).toBe(true);
    expect(snap.fields[2]?.labelUncertain).toBe(true);
    expect(snap.fields[4]?.uncertaintyNotes.some((n) => n.includes('Conflicting cues'))).toBe(true);
  });

  it('detects cross-origin iframes and expired sessions', () => {
    const doc = makeDom(`
      <div role="alert">Your session has expired. Please sign in again.</div>
      <iframe src="https://other-origin.example.net/frame"></iframe>
      <form><label for="e">Email</label><input id="e" type="email" required /></form>
    `);

    const snap = scanDocument(doc, { originOverride: 'https://app.example.org' });
    expect(snap.page.sessionExpiredDetected).toBe(true);
    expect(snap.page.hasCrossOriginFrames).toBe(true);
    expect(snap.privacy.crossOriginFrameCount).toBe(1);
  });

  it('groups radio buttons into one logical field', () => {
    const doc = makeDom(`
      <form>
        <fieldset>
          <legend>Preferred Session</legend>
          <label><input type="radio" name="sessionSlot" value="am" required /> Morning</label>
          <label><input type="radio" name="sessionSlot" value="pm" /> Afternoon</label>
        </fieldset>
      </form>
    `);

    const snap = scanDocument(doc, { originOverride: 'https://app.example.org' });
    expect(snap.fields).toHaveLength(1);
    expect(snap.fields[0]?.label).toBe('Preferred Session');
    expect(snap.fields[0]?.status).toBe('missing');
    expect(snap.fields[0]?.optionCount).toBe(2);
  });
});
