import { defineUnlistedScript } from 'wxt/sandbox';
import { OPENPATH_MESSAGE_NAMESPACE as namespace, validateContentCommand } from '@openpath/core/messages';
import { OpenPathDomController } from '@openpath/extension/domController';

declare global {
  interface Window {
    __openPathListener?: boolean;
  }
}

export default defineUnlistedScript(() => {
  if (window !== window.top || window.__openPathListener) return;
  window.__openPathListener = true;
  let endPrevious: (() => void) | undefined;

  chrome.runtime.onConnect.addListener((port) => {
    const sender = port.sender;
    if (port.name !== namespace || sender?.id !== chrome.runtime.id ||
        sender.tab || sender.url?.split('#')[0] !== chrome.runtime.getURL('sidepanel.html')) {
      port.disconnect();
      return;
    }
    endPrevious?.();
    let ended = false;
    let action = 0;
    const controller = new OpenPathDomController(document, {
      onSnapshot(snapshot) {
        port.postMessage({
          namespace, type: 'SNAPSHOT_UPDATED', tabOrigin: location.origin,
          documentToken: snapshot.page.documentToken, snapshot,
        });
      },
      onError: failScan,
      onClear() {
        if (!ended) port.postMessage({ type: 'HIGHLIGHT_RESULT', action, shown: false });
      },
    });

    function failScan() {
      if (ended) return;
      port.postMessage({ type: 'SCAN_FAILED' });
      end();
    }
    function end() {
      if (ended) return;
      ended = true;
      controller.destroy();
      window.removeEventListener('pagehide', end);
      port.disconnect();
      endPrevious = undefined;
    }
    endPrevious = end;
    window.addEventListener('pagehide', end);
    port.onDisconnect.addListener(end);
    port.onMessage.addListener((raw) => {
      const command = validateContentCommand(raw);
      if (ended || !command || !Number.isSafeInteger(raw.action) || raw.action <= action ||
          raw.expectedOrigin !== location.origin || raw.expectedDocumentToken !== controller.getDocumentToken()) return;
      action = raw.action;
      if (command.type === 'CLEAR_HIGHLIGHT') controller.clearHighlight();
      if (command.type === 'HIGHLIGHT_FIELD') {
        let shown: boolean;
        try { shown = controller.highlightField(command.runtimeKey, command); } catch { return failScan(); }
        port.postMessage({ type: 'HIGHLIGHT_RESULT', action, shown, failed: !shown });
      }
    });
    try {
      controller.start();
    } catch {
      failScan();
    }
  });
});
