import { describe, expect, it } from 'vitest';
import {
  OPENPATH_MESSAGE_NAMESPACE,
  isSenderOriginMatchingSnapshot,
  isTrustedExtensionSender,
  validateContentCommand,
  validateContentEvent,
  validateSidePanelCommand,
} from '@openpath/core/messages';
import { scanDocument } from '@openpath/core/parser';

describe('message sender, origin, and schema validation', () => {
  it('accepts only matching extension ID and top-level frame', () => {
    expect(isTrustedExtensionSender({ id: 'ext-1', frameId: 0 }, 'ext-1')).toBe(true);
    expect(isTrustedExtensionSender({ id: 'evil-ext', frameId: 0 }, 'ext-1')).toBe(false);
    expect(isTrustedExtensionSender({ id: 'ext-1', frameId: 2 }, 'ext-1')).toBe(false);
    expect(isTrustedExtensionSender({ id: undefined, frameId: 0 }, 'ext-1')).toBe(false);
  });

  it('requires sender URL origin to match snapshot origin', () => {
    expect(
      isSenderOriginMatchingSnapshot({ url: 'https://portal.example.org/step1?x=1' }, 'https://portal.example.org')
    ).toBe(true);
    expect(
      isSenderOriginMatchingSnapshot({ url: 'https://evil.example.net/step1' }, 'https://portal.example.org')
    ).toBe(false);
    expect(
      isSenderOriginMatchingSnapshot({ url: 'chrome://settings' }, 'https://portal.example.org')
    ).toBe(false);
  });

  it('validates command runtimeKey shape strictly', () => {
    expect(
      validateContentCommand({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'HIGHLIGHT_FIELD',
        runtimeKey: 'op-1-abcdef12',
      })
    ).not.toBeNull();
    expect(
      validateContentCommand({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'HIGHLIGHT_FIELD',
        runtimeKey: '"] , input[type=password',
      })
    ).toBeNull();
    expect(
      validateSidePanelCommand({
        namespace: 'wrong',
        type: 'REQUEST_SCAN',
      })
    ).toBeNull();
  });

  it('rejects snapshots containing raw value properties or mismatched tabOrigin', () => {
    document.body.innerHTML = `<form><label for="a">Name</label><input id="a" name="name" type="text" /></form>`;
    const snap = scanDocument(document, { originOverride: 'https://safe.example.org' });

    expect(
      validateContentEvent({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'SNAPSHOT_UPDATED',
        tabOrigin: 'https://safe.example.org',
        snapshot: snap,
      })
    ).not.toBeNull();

    // Mismatched origin rejected.
    expect(
      validateContentEvent({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'SNAPSHOT_UPDATED',
        tabOrigin: 'https://spoof.example.net',
        snapshot: snap,
      })
    ).toBeNull();

    // Injected `value` property rejected.
    const poisoned = {
      ...snap,
      fields: snap.fields.map((f) => ({ ...f, value: 'LEAKED' })),
    };
    expect(
      validateContentEvent({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'SNAPSHOT_UPDATED',
        tabOrigin: 'https://safe.example.org',
        snapshot: poisoned,
      })
    ).toBeNull();
  });
});
