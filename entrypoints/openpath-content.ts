import { defineUnlistedScript } from 'wxt/sandbox';
import {
  OPENPATH_MESSAGE_NAMESPACE,
  isTrustedExtensionSender,
  validateContentCommand,
} from '@openpath/core/messages';
import { sanitizeOrigin } from '@openpath/core/privacy';
import type { OpenPathSnapshot } from '@openpath/core/schema';
import { OpenPathDomController } from '@openpath/extension/domController';

declare global {
  interface Window {
    __openPathController?: OpenPathDomController;
  }
}

export default defineUnlistedScript(() => {
  // Only operate in top-level frame; cross-origin iframes are never injected or inspected.
  if (window !== window.top) {
    return;
  }

  // Idempotent guard: reuse existing controller if user clicks Scan again on same document.
  if (window.__openPathController) {
    window.__openPathController.scanNow();
    return;
  }

  const sendSnapshot = (snapshot: OpenPathSnapshot): void => {
    const tabOrigin = sanitizeOrigin(window.location.href);
    void chrome.runtime
      .sendMessage({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'SNAPSHOT_UPDATED',
        tabOrigin,
        documentToken: snapshot.page.documentToken,
        snapshot,
      })
      .catch(() => {
        // Side panel may be closed; ignore benign delivery error.
      });
  };

  const controller = new OpenPathDomController(document, {
    onSnapshot: sendSnapshot,
    debounceMs: 250,
  });
  window.__openPathController = controller;

  chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (
      !isTrustedExtensionSender(
        { id: sender.id, url: sender.url, frameId: sender.frameId },
        chrome.runtime.id
      )
    ) {
      return false;
    }

    const command = validateContentCommand(message);
    if (!command) {
      return false;
    }

    switch (command.type) {
      case 'PING':
        sendResponse({
          namespace: OPENPATH_MESSAGE_NAMESPACE,
          type: 'PONG',
        });
        return false;
      case 'SCAN_NOW': {
        const snapshot = controller.scanNow();
        sendResponse({
          ok: true,
          tabOrigin: sanitizeOrigin(window.location.href),
          documentToken: controller.getDocumentToken(),
          snapshot,
        });
        return false;
      }
      case 'HIGHLIGHT_FIELD': {
        const focused = controller.highlightField(command.runtimeKey, {
          expectedOrigin: command.expectedOrigin,
          expectedDocumentToken: command.expectedDocumentToken,
        });
        sendResponse({ ok: focused });
        return false;
      }
      case 'CLEAR_HIGHLIGHT': {
        controller.clearHighlight();
        sendResponse({ ok: true });
        return false;
      }
    }
  });

  window.addEventListener('pagehide', () => {
    controller.destroy();
    delete window.__openPathController;
  });

  controller.start();
});
