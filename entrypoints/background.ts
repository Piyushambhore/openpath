import { defineBackground } from 'wxt/sandbox';
import {
  OPENPATH_MESSAGE_NAMESPACE,
  isSenderOriginMatchingSnapshot,
  isTrustedExtensionSender,
  validateContentEvent,
  validateSidePanelCommand,
  type ContentCommandMessage,
} from '@openpath/core/messages';
import { isSupportedWebOrigin, sanitizeOrigin } from '@openpath/core/privacy';
import { pruneExpiredCheckpoints } from '@openpath/extension/storage';

const CONTENT_SCRIPT_PATH = 'openpath-content.js';

function notifyPanel(reason: 'activated' | 'navigated' | 'worker-restarted' | 'closed', tabId?: number): void {
  void chrome.runtime
    .sendMessage({
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'ACTIVE_TAB_CHANGED',
      reason,
      tabId,
    })
    .catch(() => {
      // Side panel may not be open; ignore benign delivery error.
    });
}

async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

function isExtensionPageSender(sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id) return false;
  if (sender.tab) return false;
  if (!sender.url) return false;
  const expectedPrefix = chrome.runtime.getURL('');
  return sender.url.startsWith(expectedPrefix);
}

async function ensureContentScriptInjected(tabId: number): Promise<void> {
  try {
    const ping = await chrome.tabs.sendMessage(tabId, {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'PING',
    } satisfies ContentCommandMessage);
    if (ping && typeof ping === 'object' && 'type' in ping && ping.type === 'PONG') {
      return;
    }
  } catch {
    // Not yet injected; proceed with user-triggered activeTab injection.
  }

  await chrome.scripting.executeScript({
    target: { tabId, allFrames: false },
    files: [CONTENT_SCRIPT_PATH],
  });
}

interface ActiveTabActionResult {
  readonly ok: boolean;
  readonly errorCode?: 'no-tab' | 'unsupported-page' | 'permission-needed' | 'tab-changed' | 'origin-mismatch' | 'reach-failed';
  readonly error?: string;
  readonly tabId?: number;
  readonly tabOrigin?: string;
  readonly documentToken?: string;
  readonly snapshot?: unknown;
}

async function handleScanRequest(): Promise<ActiveTabActionResult> {
  const tab = await getActiveTab();
  if (!tab?.id) {
    return { ok: false, errorCode: 'no-tab', error: 'No active browser tab found.' };
  }
  if (!tab.url) {
    return {
      ok: false,
      errorCode: 'permission-needed',
      error: 'Click the OpenPath toolbar icon on this tab to grant temporary activeTab access, then scan again.',
    };
  }
  if (!isSupportedWebOrigin(tab.url)) {
    return {
      ok: false,
      errorCode: 'unsupported-page',
      error: 'OpenPath only inspects standard http:// or https:// pages.',
    };
  }

  const tabId = tab.id;
  const tabOrigin = sanitizeOrigin(tab.url);

  try {
    await ensureContentScriptInjected(tabId);
    const response = await chrome.tabs.sendMessage(tabId, {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'SCAN_NOW',
    } satisfies ContentCommandMessage);

    if (response && typeof response === 'object' && 'snapshot' in response) {
      const candidate = response as {
        ok?: boolean;
        tabOrigin?: string;
        documentToken?: string;
        snapshot?: unknown;
      };
      if (candidate.tabOrigin && candidate.tabOrigin !== tabOrigin) {
        return {
          ok: false,
          errorCode: 'origin-mismatch',
          error: 'Tab origin changed during scan. Please rescan.',
        };
      }
      return {
        ok: Boolean(candidate.ok),
        tabId,
        tabOrigin,
        documentToken: candidate.documentToken,
        snapshot: candidate.snapshot,
      };
    }
    return { ok: false, errorCode: 'reach-failed', error: 'Page did not return a valid snapshot.' };
  } catch {
    return {
      ok: false,
      errorCode: 'permission-needed',
      error: 'Click the OpenPath toolbar icon on this tab to grant activeTab access, then click Scan.',
    };
  }
}

async function handleHighlightRequest(params: {
  runtimeKey: string;
  expectedOrigin: string;
  expectedTabId?: number;
  expectedDocumentToken?: string;
}): Promise<ActiveTabActionResult> {
  const tab = await getActiveTab();
  if (!tab?.id) {
    return { ok: false, errorCode: 'no-tab', error: 'No active browser tab found.' };
  }
  if (params.expectedTabId !== undefined && tab.id !== params.expectedTabId) {
    return {
      ok: false,
      errorCode: 'tab-changed',
      error: 'Active tab changed. Rescan before highlighting a field.',
    };
  }
  if (!tab.url) {
    return {
      ok: false,
      errorCode: 'permission-needed',
      error: 'Click the OpenPath toolbar icon on this tab to restore access, then rescan.',
    };
  }
  const currentOrigin = sanitizeOrigin(tab.url);
  if (currentOrigin !== params.expectedOrigin) {
    return {
      ok: false,
      errorCode: 'origin-mismatch',
      error: 'Page origin changed. Rescan before highlighting a field.',
    };
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'HIGHLIGHT_FIELD',
      runtimeKey: params.runtimeKey,
      expectedOrigin: params.expectedOrigin,
      expectedDocumentToken: params.expectedDocumentToken,
    } satisfies ContentCommandMessage);
    return { ok: Boolean(response && (response as { ok?: boolean }).ok), tabId: tab.id, tabOrigin: currentOrigin };
  } catch {
    return {
      ok: false,
      errorCode: 'reach-failed',
      error: 'Could not reach this page. Rescan after reload.',
    };
  }
}

export default defineBackground(() => {
  if (typeof chrome !== 'undefined' && chrome.sidePanel?.setPanelBehavior) {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }

  if (typeof chrome !== 'undefined' && chrome.action?.onClicked && chrome.sidePanel?.open) {
    chrome.action.onClicked.addListener((tab) => {
      if (tab.windowId !== undefined) {
        void chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
      }
    });
  }

  // Tell any open side panel when the user switches tabs, navigates, or closes the tab.
  if (typeof chrome !== 'undefined' && chrome.tabs?.onActivated) {
    chrome.tabs.onActivated.addListener((activeInfo) => {
      notifyPanel('activated', activeInfo.tabId);
    });
  }
  if (typeof chrome !== 'undefined' && chrome.tabs?.onUpdated) {
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (tab.active && (changeInfo.status === 'loading' || changeInfo.url)) {
        notifyPanel('navigated', tabId);
      }
    });
  }
  if (typeof chrome !== 'undefined' && chrome.tabs?.onRemoved) {
    chrome.tabs.onRemoved.addListener((tabId) => {
      notifyPanel('closed', tabId);
    });
  }

  void pruneExpiredCheckpoints().catch(() => {});
  notifyPanel('worker-restarted');

  chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    const panelCmd = validateSidePanelCommand(message);
    if (panelCmd) {
      if (!isExtensionPageSender(sender)) {
        sendResponse({ ok: false, error: 'Rejected untrusted message sender.' });
        return false;
      }

      if (panelCmd.type === 'GET_ACTIVE_TAB_STATE') {
        void getActiveTab().then((tab) => {
          sendResponse({
            ok: true,
            tabId: tab?.id ?? null,
            hasUrlAccess: Boolean(tab?.url),
            supportedOrigin: isSupportedWebOrigin(tab?.url),
            tabOrigin: tab?.url ? sanitizeOrigin(tab.url) : null,
          });
        });
        return true;
      }

      if (panelCmd.type === 'REQUEST_SCAN') {
        void handleScanRequest().then(sendResponse);
        return true;
      }

      if (panelCmd.type === 'REQUEST_HIGHLIGHT') {
        void handleHighlightRequest({
          runtimeKey: panelCmd.runtimeKey,
          expectedOrigin: panelCmd.expectedOrigin,
          expectedTabId: panelCmd.expectedTabId,
          expectedDocumentToken: panelCmd.expectedDocumentToken,
        }).then(sendResponse);
        return true;
      }

      if (panelCmd.type === 'REQUEST_CLEAR_HIGHLIGHT') {
        void getActiveTab().then(async (tab) => {
          if (!tab?.id) {
            sendResponse({ ok: false });
            return;
          }
          if (panelCmd.expectedTabId !== undefined && tab.id !== panelCmd.expectedTabId) {
            sendResponse({ ok: false });
            return;
          }
          if (panelCmd.expectedOrigin && tab.url && sanitizeOrigin(tab.url) !== panelCmd.expectedOrigin) {
            sendResponse({ ok: false });
            return;
          }
          try {
            const resp = await chrome.tabs.sendMessage(tab.id, {
              namespace: OPENPATH_MESSAGE_NAMESPACE,
              type: 'CLEAR_HIGHLIGHT',
            } satisfies ContentCommandMessage);
            sendResponse({ ok: Boolean(resp && (resp as { ok?: boolean }).ok) });
          } catch {
            sendResponse({ ok: false });
          }
        });
        return true;
      }
    }

    const contentEvent = validateContentEvent(message);
    if (contentEvent && contentEvent.type === 'SNAPSHOT_UPDATED') {
      if (
        !isTrustedExtensionSender(
          { id: sender.id, url: sender.url, frameId: sender.frameId, tabId: sender.tab?.id },
          chrome.runtime.id
        )
      ) {
        return false;
      }
      if (
        !isSenderOriginMatchingSnapshot(
          { url: sender.url, frameId: sender.frameId },
          contentEvent.snapshot.page.origin
        )
      ) {
        return false;
      }
      // Re-emit with authoritative sender tabId so side panel ignores updates from background tabs.
      if (sender.tab?.id !== undefined && contentEvent.tabId === undefined) {
        void chrome.runtime
          .sendMessage({
            ...contentEvent,
            tabId: sender.tab.id,
          })
          .catch(() => {});
      }
      return false;
    }

    return false;
  });
});
