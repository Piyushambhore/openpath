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

async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

function isExtensionPageSender(sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id) return false;
  if (sender.tab) return false; // Must come from an extension page (side panel), not a webpage content script.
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

async function sendToActiveTab(
  command: ContentCommandMessage,
  options: { injectIfMissing: boolean }
): Promise<{ ok: boolean; error?: string; tabOrigin?: string; snapshot?: unknown }> {
  const tab = await getActiveTab();
  if (!tab?.id) {
    return { ok: false, error: 'No active browser tab found.' };
  }
  if (!isSupportedWebOrigin(tab.url)) {
    return {
      ok: false,
      error: 'OpenPath only inspects standard http:// or https:// pages (not browser internal pages).',
    };
  }

  const tabOrigin = sanitizeOrigin(tab.url);

  try {
    if (options.injectIfMissing) {
      await ensureContentScriptInjected(tab.id);
    }
    const response = await chrome.tabs.sendMessage(tab.id, command);
    if (command.type === 'SCAN_NOW' && response && typeof response === 'object' && 'snapshot' in response) {
      const candidate = response as { ok?: boolean; tabOrigin?: string; snapshot?: unknown };
      if (candidate.tabOrigin && candidate.tabOrigin !== tabOrigin) {
        return { ok: false, error: 'Tab origin changed during scan. Please rescan.' };
      }
      return { ok: Boolean(candidate.ok), tabOrigin, snapshot: candidate.snapshot };
    }
    return { ok: Boolean(response && (response as { ok?: boolean }).ok), tabOrigin };
  } catch {
    return {
      ok: false,
      error: 'Could not reach the page script. Click the OpenPath toolbar icon on this tab, then click Scan.',
    };
  }
}

export default defineBackground(() => {
  // Open side panel when user clicks the OpenPath toolbar icon (also grants activeTab).
  if (typeof chrome !== 'undefined' && chrome.sidePanel?.setPanelBehavior) {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {
      // Older Chromium builds without setPanelBehavior fall back to action.onClicked below.
    });
  }

  if (typeof chrome !== 'undefined' && chrome.action?.onClicked && chrome.sidePanel?.open) {
    chrome.action.onClicked.addListener((tab) => {
      if (tab.windowId !== undefined) {
        void chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
      }
    });
  }

  // Prune any expired local checkpoints on startup.
  void pruneExpiredCheckpoints().catch(() => {});

  chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    // 1) Commands coming strictly from our own Side Panel extension page.
    const panelCmd = validateSidePanelCommand(message);
    if (panelCmd) {
      if (!isExtensionPageSender(sender)) {
        sendResponse({ ok: false, error: 'Rejected untrusted message sender.' });
        return false;
      }

      if (panelCmd.type === 'REQUEST_SCAN') {
        void sendToActiveTab(
          { namespace: OPENPATH_MESSAGE_NAMESPACE, type: 'SCAN_NOW' },
          { injectIfMissing: true }
        ).then(sendResponse);
        return true;
      }

      if (panelCmd.type === 'REQUEST_HIGHLIGHT') {
        void sendToActiveTab(
          {
            namespace: OPENPATH_MESSAGE_NAMESPACE,
            type: 'HIGHLIGHT_FIELD',
            runtimeKey: panelCmd.runtimeKey,
          },
          { injectIfMissing: false }
        ).then(sendResponse);
        return true;
      }

      if (panelCmd.type === 'REQUEST_CLEAR_HIGHLIGHT') {
        void sendToActiveTab(
          { namespace: OPENPATH_MESSAGE_NAMESPACE, type: 'CLEAR_HIGHLIGHT' },
          { injectIfMissing: false }
        ).then(sendResponse);
        return true;
      }
    }

    // 2) Live snapshot updates coming from top-frame injected content script.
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
      // Snapshot already passes strict runtime schema validation and origin check.
      // Let side panel receive it directly via runtime.onMessage (broadcast).
      return false;
    }

    return false;
  });
});
