import {
  MAX_SNAPSHOT_BYTES,
  isFiniteNonNegInt,
  isPlainObject,
  isValidOriginString,
  validateOpenPathSnapshot,
  type OpenPathSnapshot,
} from './schema';

export const OPENPATH_MESSAGE_NAMESPACE = 'openpath.v1' as const;

export type ContentCommandMessage =
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'SCAN_NOW';
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'HIGHLIGHT_FIELD';
      readonly runtimeKey: string;
      readonly expectedOrigin?: string;
      readonly expectedDocumentToken?: string;
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'CLEAR_HIGHLIGHT';
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'PING';
    };

export type ContentEventMessage =
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'SNAPSHOT_UPDATED';
      readonly tabOrigin: string;
      readonly tabId?: number;
      readonly documentToken?: string;
      readonly snapshot: OpenPathSnapshot;
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'ACTIVE_TAB_CHANGED';
      readonly reason: 'activated' | 'navigated' | 'worker-restarted' | 'closed';
      readonly tabId?: number;
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'PONG';
    };

export type SidePanelCommandMessage =
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'REQUEST_SCAN';
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'REQUEST_HIGHLIGHT';
      readonly runtimeKey: string;
      readonly expectedOrigin: string;
      readonly expectedTabId?: number;
      readonly expectedDocumentToken?: string;
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'REQUEST_CLEAR_HIGHLIGHT';
      readonly expectedOrigin?: string;
      readonly expectedTabId?: number;
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'GET_ACTIVE_TAB_STATE';
    };

export interface SenderContext {
  readonly id?: string;
  readonly url?: string;
  readonly origin?: string;
  readonly tabId?: number;
  readonly frameId?: number;
}

const RUNTIME_KEY_RE = /^op-\d+-[a-f0-9]{8}$/;
const DOC_TOKEN_RE = /^doc-[a-f0-9]{12}$/;

export function isValidRuntimeKey(value: unknown): value is string {
  return typeof value === 'string' && RUNTIME_KEY_RE.test(value);
}

export function isValidDocumentToken(value: unknown): value is string {
  return typeof value === 'string' && DOC_TOKEN_RE.test(value);
}

function isWithinSizeLimit(raw: unknown): boolean {
  try {
    return JSON.stringify(raw).length <= MAX_SNAPSHOT_BYTES;
  } catch {
    return false;
  }
}

/**
 * Verifies a message came from this extension itself and rejects cross-extension
 * or nested iframe senders.
 */
export function isTrustedExtensionSender(
  sender: SenderContext,
  expectedExtensionId: string
): boolean {
  if (!expectedExtensionId) return false;
  if (sender.id !== expectedExtensionId) return false;
  if (sender.frameId !== undefined && sender.frameId !== 0) {
    return false;
  }
  return true;
}

/**
 * Validates that a snapshot emitted by a content script matches the sender tab's origin.
 */
export function isSenderOriginMatchingSnapshot(
  sender: SenderContext,
  snapshotOrigin: string
): boolean {
  if (!isValidOriginString(snapshotOrigin)) return false;
  if (!sender.url) return false;
  try {
    const parsed = new URL(sender.url);
    if (parsed.protocol === 'file:') {
      return snapshotOrigin === 'file://';
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.origin === snapshotOrigin;
  } catch {
    return false;
  }
}

export function validateContentCommand(raw: unknown): ContentCommandMessage | null {
  if (!isPlainObject(raw) || !isWithinSizeLimit(raw)) return null;
  if (raw.namespace !== OPENPATH_MESSAGE_NAMESPACE) return null;
  if (raw.type === 'SCAN_NOW' || raw.type === 'CLEAR_HIGHLIGHT' || raw.type === 'PING') {
    return { namespace: OPENPATH_MESSAGE_NAMESPACE, type: raw.type };
  }
  if (raw.type === 'HIGHLIGHT_FIELD' && isValidRuntimeKey(raw.runtimeKey)) {
    if (raw.expectedOrigin !== undefined && (typeof raw.expectedOrigin !== 'string' || !isValidOriginString(raw.expectedOrigin))) {
      return null;
    }
    if (raw.expectedDocumentToken !== undefined && !isValidDocumentToken(raw.expectedDocumentToken)) {
      return null;
    }
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'HIGHLIGHT_FIELD',
      runtimeKey: raw.runtimeKey,
      expectedOrigin: raw.expectedOrigin as string | undefined,
      expectedDocumentToken: raw.expectedDocumentToken as string | undefined,
    };
  }
  return null;
}

const VALID_CHANGE_REASONS = new Set(['activated', 'navigated', 'worker-restarted', 'closed']);

export function validateContentEvent(raw: unknown): ContentEventMessage | null {
  if (!isPlainObject(raw) || !isWithinSizeLimit(raw)) return null;
  if (raw.namespace !== OPENPATH_MESSAGE_NAMESPACE) return null;
  if (raw.type === 'PONG') {
    return { namespace: OPENPATH_MESSAGE_NAMESPACE, type: 'PONG' };
  }
  if (raw.type === 'ACTIVE_TAB_CHANGED') {
    if (typeof raw.reason !== 'string' || !VALID_CHANGE_REASONS.has(raw.reason)) return null;
    if (raw.tabId !== undefined && !isFiniteNonNegInt(raw.tabId)) return null;
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'ACTIVE_TAB_CHANGED',
      reason: raw.reason as 'activated' | 'navigated' | 'worker-restarted' | 'closed',
      tabId: raw.tabId as number | undefined,
    };
  }
  if (raw.type === 'SNAPSHOT_UPDATED') {
    if (typeof raw.tabOrigin !== 'string' || !isValidOriginString(raw.tabOrigin)) return null;
    if (raw.tabId !== undefined && !isFiniteNonNegInt(raw.tabId)) return null;
    if (raw.documentToken !== undefined && !isValidDocumentToken(raw.documentToken)) return null;
    const snapshot = validateOpenPathSnapshot(raw.snapshot);
    if (!snapshot || snapshot.page.origin !== raw.tabOrigin) return null;
    if (raw.documentToken && snapshot.page.documentToken && snapshot.page.documentToken !== raw.documentToken) {
      return null;
    }
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'SNAPSHOT_UPDATED',
      tabOrigin: raw.tabOrigin,
      tabId: raw.tabId as number | undefined,
      documentToken: raw.documentToken as string | undefined,
      snapshot,
    };
  }
  return null;
}

export function validateSidePanelCommand(raw: unknown): SidePanelCommandMessage | null {
  if (!isPlainObject(raw) || !isWithinSizeLimit(raw)) return null;
  if (raw.namespace !== OPENPATH_MESSAGE_NAMESPACE) return null;
  if (raw.type === 'REQUEST_SCAN' || raw.type === 'GET_ACTIVE_TAB_STATE') {
    return { namespace: OPENPATH_MESSAGE_NAMESPACE, type: raw.type };
  }
  if (raw.type === 'REQUEST_CLEAR_HIGHLIGHT') {
    if (raw.expectedOrigin !== undefined && (typeof raw.expectedOrigin !== 'string' || !isValidOriginString(raw.expectedOrigin))) {
      return null;
    }
    if (raw.expectedTabId !== undefined && !isFiniteNonNegInt(raw.expectedTabId)) {
      return null;
    }
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'REQUEST_CLEAR_HIGHLIGHT',
      expectedOrigin: raw.expectedOrigin as string | undefined,
      expectedTabId: raw.expectedTabId as number | undefined,
    };
  }
  if (raw.type === 'REQUEST_HIGHLIGHT' && isValidRuntimeKey(raw.runtimeKey)) {
    if (typeof raw.expectedOrigin !== 'string' || !isValidOriginString(raw.expectedOrigin)) {
      return null;
    }
    if (raw.expectedTabId !== undefined && !isFiniteNonNegInt(raw.expectedTabId)) {
      return null;
    }
    if (raw.expectedDocumentToken !== undefined && !isValidDocumentToken(raw.expectedDocumentToken)) {
      return null;
    }
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'REQUEST_HIGHLIGHT',
      runtimeKey: raw.runtimeKey,
      expectedOrigin: raw.expectedOrigin,
      expectedTabId: raw.expectedTabId as number | undefined,
      expectedDocumentToken: raw.expectedDocumentToken as string | undefined,
    };
  }
  return null;
}
