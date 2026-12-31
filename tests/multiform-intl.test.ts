import { describe, expect, it } from 'vitest';
import { scanDocument } from '@openpath/core/parser';
import { isSpeechSupported, speakSafeText } from '@openpath/core/speech';

describe('multi-form, international formats, and visible server errors', () => {
  it('prefixes sections clearly when multiple forms exist and computes blocking counts', () => {
    document.body.innerHTML = `
      <form>
        <fieldset>
          <legend>Contact</legend>
          <label for="d">Preferred Date</label>
          <input id="d" name="visitDate" type="date" aria-describedby="dh" required />
          <span id="dh">Format: DD/MM/YYYY</span>
          <label for="p">Phone</label>
          <input id="p" name="phone" type="tel" aria-describedby="ph" />
          <span id="ph">Include country code +44</span>
        </fieldset>
      </form>
      <form>
        <fieldset>
          <legend>Preferences</legend>
          <label for="c">المدينة</label>
          <input id="c" name="city" type="text" required />
        </fieldset>
      </form>
    `;

    const snap = scanDocument(document, { originOverride: 'https://intl.example.org' });
    expect(snap.page.formCount).toBe(2);
    expect(snap.taskGraph.steps[0]?.title).toContain('Form 1');
    expect(snap.taskGraph.steps[1]?.title).toContain('Form 2');
    expect(snap.taskGraph.counts.blockingFields).toBe(2);
    expect(snap.taskGraph.counts.optionalFields).toBe(1);
    expect(snap.fields[0]?.constraints.formatHint).toContain('DD/MM/YYYY');
    expect(snap.fields[1]?.constraints.formatHint).toContain('International phone');
  });

  it('flags visible server-side field errors as invalid and redacts echoed personal values', () => {
    document.body.innerHTML = `
      <form>
        <div class="field">
          <label for="em">Email</label>
          <input id="em" name="email" type="email" value="alice@example.org" aria-invalid="true" aria-errormessage="err1" required />
          <span id="err1" class="error">Email alice@example.org is already taken.</span>
        </div>
        <div class="field">
          <label for="ref">Ref</label>
          <input id="ref" name="ref" type="text" value="R123" required />
          <span class="invalid-feedback">Rejected for 4111-1111-1111-1111</span>
        </div>
      </form>
    `;

    const snap = scanDocument(document, { originOverride: 'https://forms.example.org' });
    expect(snap.fields[0]?.status).toBe('invalid');
    expect(snap.fields[0]?.hasVisibleSiteError).toBe(true);
    expect(snap.fields[1]?.status).toBe('invalid');
    expect(snap.taskGraph.counts.blockingFields).toBe(2);
    expect(snap.taskGraph.firstInvalidFieldId).toBe(snap.fields[0]?.fieldId);

    const json = JSON.stringify(snap);
    expect(json).not.toContain('alice@example.org');
    expect(json).not.toContain('4111-1111-1111-1111');
  });

  it('reports speech unsupported gracefully in jsdom without throwing', () => {
    expect(isSpeechSupported()).toBe(false);
    const res = speakSafeText('Full name required', 'en');
    expect(res.started).toBe(false);
  });
});
