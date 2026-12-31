import { describe, expect, it, vi } from 'vitest';
import {
  OPENPATH_MESSAGE_NAMESPACE,
  validateContentCommand,
  validateContentEvent,
  validateSidePanelCommand,
} from '@openpath/core/messages';
import { scanDocument } from '@openpath/core/parser';
import { classifySensitiveField, redactPersonalPatterns } from '@openpath/core/privacy';
import { MAX_SNAPSHOT_BYTES } from '@openpath/core/schema';
import { OpenPathDomController } from '@openpath/extension/domController';

describe('v0.2 security & privacy audit', () => {
  it('redacts emails, PAN tokens, URL query strings, bearer tokens, and long digit runs', () => {
    const raw =
      'Error for alice.real@example.org card 4111-2222-3333-4444 pan ABCDE1234F see https://a.example/x?secret=CANARY Bearer MYSECRETTOKEN99';
    const res = redactPersonalPatterns(raw);

    expect(res.redactedCount).toBeGreaterThanOrEqual(4);
    expect(res.text).not.toContain('alice.real@example.org');
    expect(res.text).not.toContain('4111-2222-3333-4444');
    expect(res.text).not.toContain('ABCDE1234F');
    expect(res.text).not.toContain('CANARY');
    expect(res.text).not.toContain('MYSECRETTOKEN99');
  });

  it('never leaks canary strings inside IDs, names, labels, descriptions, or values', () => {
    document.body.innerHTML = `
      <form>
        <div class="field">
          <label for="canary.user@example.org">User (last canary.user@example.org)</label>
          <input id="canary.user@example.org" name="canary_secret_name_token" type="text" value="CANARY_VAL_1" aria-describedby="d" />
          <span id="d" class="hint">Link https://x.test/r?token=CANARY_Q Bearer CANARY_BEARER_8888</span>
        </div>
        <div class="field">
          <label for="mrn">Medical Record Number</label>
          <input id="mrn" name="mrn" type="text" value="CANARY_MRN_99" />
        </div>
        <div class="field">
          <label for="pwd">Acct Pwd</label>
          <input id="pwd" name="acct_pwd" type="text" value="CANARY_PWD_77" />
        </div>
        <div contenteditable="true">CANARY_CE_TEXT</div>
        <div role="combobox" aria-label="Custom Combo">CANARY_COMBO</div>
      </form>
    `;

    const mrnEl = document.getElementById('mrn') as HTMLInputElement;
    const pwdEl = document.getElementById('pwd') as HTMLInputElement;
    const mrnSpy = vi.spyOn(mrnEl, 'value', 'get');
    const pwdSpy = vi.spyOn(pwdEl, 'value', 'get');

    const snap = scanDocument(document, { originOverride: 'https://audit.example.test' });
    const serialized = JSON.stringify(snap);

    expect(mrnSpy).not.toHaveBeenCalled();
    expect(pwdSpy).not.toHaveBeenCalled();
    expect(snap.privacy.excludedByCategory.medical).toBe(1);
    expect(snap.privacy.excludedByCategory.password).toBe(1);
    expect(snap.privacy.unsupportedWidgetCount).toBe(2);
    expect((snap.privacy.redactedPatternCount ?? 0)).toBeGreaterThanOrEqual(2);

    for (const canary of [
      'canary.user@example.org',
      'canary_secret_name_token',
      'CANARY_VAL_1',
      'CANARY_Q',
      'CANARY_BEARER_8888',
      'CANARY_MRN_99',
      'CANARY_PWD_77',
      'CANARY_CE_TEXT',
      'CANARY_COMBO',
    ]) {
      expect(serialized).not.toContain(canary);
    }
  });

  it('classifies ambiguous/abbreviated sensitive names conservatively', () => {
    expect(
      classifySensitiveField({ type: 'text', autocomplete: '', name: 'user_pwd', id: '', label: '', ariaLabel: '' })
    ).toBe('password');
    expect(
      classifySensitiveField({ type: 'text', autocomplete: '', name: 'mrn_id', id: '', label: '', ariaLabel: '' })
    ).toBe('medical');
    expect(
      classifySensitiveField({ type: 'text', autocomplete: '', name: 'cvn', id: '', label: '', ariaLabel: '' })
    ).toBe('payment');
    expect(
      classifySensitiveField({ type: 'text', autocomplete: '', name: 'iban', id: '', label: '', ariaLabel: '' })
    ).toBe('banking');
    expect(
      classifySensitiveField({ type: 'text', autocomplete: '', name: 'auth_token', id: '', label: '', ariaLabel: '' })
    ).toBe('secret');
    expect(
      classifySensitiveField({ type: 'text', autocomplete: '', name: 'sin_num', id: '', label: '', ariaLabel: '' })
    ).toBe('identity');
  });

  it('rejects oversized messages, unknown message types, and mismatched documentToken highlights', () => {
    const huge = {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'SCAN_NOW',
      junk: 'x'.repeat(MAX_SNAPSHOT_BYTES + 100),
    };
    expect(validateContentCommand(huge)).toBeNull();
    expect(validateSidePanelCommand({ namespace: OPENPATH_MESSAGE_NAMESPACE, type: 'AUTO_SUBMIT' })).toBeNull();
    expect(
      validateContentEvent({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'ACTIVE_TAB_CHANGED',
        reason: 'bogus',
      })
    ).toBeNull();
    expect(
      validateContentEvent({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'ACTIVE_TAB_CHANGED',
        reason: 'activated',
        tabId: 4,
      })
    ).not.toBeNull();

    document.body.innerHTML = `<form><label for="x">City</label><input id="x" name="city" type="text" /></form>`;
    const ctrl = new OpenPathDomController(document, { onSnapshot: () => {} });
    const snap = ctrl.start();
    const key = snap.fields[0]!.runtimeKey;

    // Wrong documentToken must be refused (prevents stale cross-navigation highlight).
    expect(
      ctrl.highlightField(key, {
        expectedDocumentToken: 'doc-000000000000',
      })
    ).toBe(false);

    // Matching documentToken succeeds.
    expect(
      ctrl.highlightField(key, {
        expectedDocumentToken: ctrl.getDocumentToken(),
      })
    ).toBe(true);
    ctrl.destroy();
  });
});
