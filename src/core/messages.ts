import {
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
      readonly snapshot: OpenPathSnapshot;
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
    }
  | {
      readonly namespace: typeof OPENPATH_MESSAGE_NAMESPACE;
      readonly type: 'REQUEST_CLEAR_HIGHLIGHT';
    };

export interface SenderContext {
  readonly id?: string;
  readonly url?: string;
  readonly origin?: string;
  readonly tabId?: number;
  readonly frameId?: number;
}

const RUNTIME_KEY_RE = /^op-\d+-[a-f0-9]{8}$/;

export function isValidRuntimeKey(value: unknown): value is string {
  return typeof value === 'string' && RUNTIME_KEY_RE.test(value);
}

/**
 * Verifies a message came from this extension itself (for background/sidepanel messages)
 * and rejects cross-extension or arbitrary webpage senders.
 */
export function isTrustedExtensionSender(
  sender: SenderContext,
  expectedExtensionId: string
): boolean {
  if (!expectedExtensionId) return false;
  if (sender.id !== expectedExtensionId) return false;
  if (sender.frameId !== undefined && sender.frameId !== 0) {
    // Only top-frame content scripts are supported (cross-origin iframes rejected).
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
  if (!isPlainObject(raw)) return null;
  if (raw.namespace !== OPENPATH_MESSAGE_NAMESPACE) return null;
  if (raw.type === 'SCAN_NOW' || raw.type === 'CLEAR_HIGHLIGHT' || raw.type === 'PING') {
    return raw as ContentCommandMessage;
  }
  if (raw.type === 'HIGHLIGHT_FIELD' && isValidRuntimeKey(raw.runtimeKey)) {
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'HIGHLIGHT_FIELD',
      runtimeKey: raw.runtimeKey,
    };
  }
  return null;
}

export function validateContentEvent(raw: unknown): ContentEventMessage | null {
  if (!isPlainObject(raw)) return null;
  if (raw.namespace !== OPENPATH_MESSAGE_NAMESPACE) return null;
  if (raw.type === 'PONG') {
    return { namespace: OPENPATH_MESSAGE_NAMESPACE, type: 'PONG' };
  }
  if (raw.type === 'SNAPSHOT_UPDATED') {
    if (typeof raw.tabOrigin !== 'string' || !isValidOriginString(raw.tabOrigin)) return null;
    const snapshot = validateOpenPathSnapshot(raw.snapshot);
    if (!snapshot || snapshot.page.origin !== raw.tabOrigin) return null;
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'SNAPSHOT_UPDATED',
      tabOrigin: raw.tabOrigin,
      snapshot,
    };
  }
  return null;
}

export function validateSidePanelCommand(raw: unknown): SidePanelCommandMessage | null {
  if (!isPlainObject(raw)) return null;
  if (raw.namespace !== OPENPATH_MESSAGE_NAMESPACE) return null;
  if (raw.type === 'REQUEST_SCAN' || raw.type === 'REQUEST_CLEAR_HIGHLIGHT') {
    return raw as SidePanelCommandMessage;
  }
  if (raw.type === 'REQUEST_HIGHLIGHT' && isValidRuntimeKey(raw.runtimeKey)) {
    return {
      namespace: OPENPATH_MESSAGE_NAMESPACE,
      type: 'REQUEST_HIGHLIGHT',
      runtimeKey: raw.runtimeKey,
    };
  }
  return null;
}
