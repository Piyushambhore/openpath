import { OPENPATH_MESSAGE_NAMESPACE as namespace, validateContentEvent, isValidDocumentToken } from '../core/messages';
import { isSupportedWebOrigin, sanitizeOrigin } from '../core/privacy';
import type { OpenPathSnapshot } from '../core/schema';

export type GuideError = 'permission-needed' | 'unsupported-page' | 'stale-tab' | 'injection' | 'connection' | 'invalid-data';

interface Callbacks {
  snapshot: (snapshot: OpenPathSnapshot) => void;
  error: (reason: GuideError) => void;
  highlight: (shown: boolean, failed: boolean) => void;
}

// One session per mounted panel. No shared last-focused window or worker state.
// Each connection ends on tab switch, navigation, panel close or replacement.
export class GuideSession {
  private port?: chrome.runtime.Port;
  private token?: string;
  private origin = '';
  private tabId?: number;
  private windowId?: number;
  private closed = false;
  private timer?: ReturnType<typeof setTimeout>;
  private action = 0;

  constructor(private readonly callbacks: Callbacks) {}

  private activated = (info: chrome.tabs.TabActiveInfo) => {
    if (info.windowId === this.windowId && info.tabId !== this.tabId) this.fail('stale-tab');
  };

  private updated = (id: number, change: chrome.tabs.TabChangeInfo) => {
    if (id === this.tabId && (change.status === 'loading' || change.url)) this.fail('stale-tab');
  };

  private removed = (id: number) => {
    if (id === this.tabId) this.fail('stale-tab');
  };

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    chrome.tabs.onActivated.removeListener(this.activated);
    chrome.tabs.onUpdated.removeListener(this.updated);
    chrome.tabs.onRemoved.removeListener(this.removed);
    chrome.tabs.onDetached.removeListener(this.removed);
    this.port?.disconnect();
  }

  private fail(reason: GuideError) {
    if (this.closed) return;
    this.close();
    this.callbacks.error(reason);
  }

  private async stillActive() {
    const [tab] = await chrome.tabs.query({ active: true, windowId: this.windowId });
    return !this.closed && tab?.id === this.tabId && tab?.windowId === this.windowId &&
      sanitizeOrigin(tab?.url) === this.origin;
  }

  async start() {
    let stage: GuideError = 'connection';
    try {
      const { id: windowId } = await chrome.windows.getCurrent();
      if (this.closed) return;
      if (windowId === undefined || windowId < 0) return this.fail('stale-tab');
      this.windowId = windowId;
      chrome.tabs.onActivated.addListener(this.activated);
      chrome.tabs.onUpdated.addListener(this.updated);
      chrome.tabs.onRemoved.addListener(this.removed);
      chrome.tabs.onDetached.addListener(this.removed);
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      if (this.closed) return;
      if (tab?.id === undefined || tab.windowId !== windowId) return this.fail('stale-tab');
      if (!tab.url) return this.fail('permission-needed');
      if (!isSupportedWebOrigin(tab.url)) return this.fail('unsupported-page');
      this.tabId = tab.id;
      this.origin = sanitizeOrigin(tab.url);
      stage = 'injection';
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [0] }, files: ['openpath-content.js'],
      });
      if (this.closed) return;
      if (!frame || frame.frameId !== 0) return this.fail('injection');
      stage = 'connection';
      if (!(await this.stillActive())) return this.fail('stale-tab');
      const port = chrome.tabs.connect(tab.id, {
        name: namespace, ...(frame.documentId ? { documentId: frame.documentId } : { frameId: 0 }),
      });
      this.port = port;
      this.timer = setTimeout(() => this.fail('connection'), 8000);
      port.onDisconnect.addListener(() => {
        void chrome.runtime.lastError;
        this.fail(this.token ? 'stale-tab' : 'connection');
      });
      port.onMessage.addListener(this.receive);
    } catch {
      this.fail(stage);
    }
  }

  private receive = (message: unknown) => {
    if (this.closed) return;
    if (message && typeof message === 'object' && 'type' in message && message.type === 'HIGHLIGHT_RESULT') {
      if ('action' in message && message.action === this.action && 'shown' in message) {
        this.callbacks.highlight(message.shown === true, 'failed' in message && message.failed === true);
      }
      return;
    }
    const event = validateContentEvent(message);
    if (event?.type !== 'SNAPSHOT_UPDATED' || !isValidDocumentToken(event.documentToken) ||
        event.documentToken !== event.snapshot.page.documentToken) return this.fail('invalid-data');
    if (event.tabOrigin !== this.origin || (this.token && event.documentToken !== this.token)) {
      return this.fail('stale-tab');
    }
    clearTimeout(this.timer);
    this.token = event.documentToken;
    this.callbacks.snapshot(event.snapshot);
  };

  async highlight(runtimeKey?: string) {
    if (this.closed || !this.port || !this.token) return;
    const action = ++this.action;
    try {
      if (!(await this.stillActive())) return this.fail('stale-tab');
      if (this.action !== action) return;
      this.port.postMessage({
        namespace, action, type: runtimeKey ? 'HIGHLIGHT_FIELD' : 'CLEAR_HIGHLIGHT',
        expectedOrigin: this.origin, expectedDocumentToken: this.token, runtimeKey,
      });
    } catch {
      this.fail('connection');
    }
  }
}
