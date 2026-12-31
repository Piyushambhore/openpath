import { scanDocument } from '@openpath/core/parser';
import { generateDocumentToken, sanitizeOrigin } from '@openpath/core/privacy';
import type { OpenPathSnapshot } from '@openpath/core/schema';

const HIGHLIGHT_ATTR = 'data-openpath-highlight';
const OVERLAY_ID = 'openpath-highlight-overlay';
const STYLE_ID = 'openpath-highlight-style';

const DEBOUNCE_MS = 250;

function affectsForm(record: MutationRecord): boolean {
  if (record.type === 'characterData') {
    return Boolean(record.target.parentElement?.closest('label,legend,form,[role="alert"],[id],.hint,.error'));
  }
  if (record.type === 'attributes' && (record.attributeName === 'class' || record.attributeName === 'style')) {
    const el = record.target as Element;
    const selector = 'form,input,select,textarea,label,legend,[role="alert"],[aria-invalid],.error,.hint';
    return el.matches(selector) || !!el.closest('form') || !!el.querySelector(selector);
  }
  return record.type !== 'childList' || [...record.addedNodes, ...record.removedNodes].some(
    node => !(node instanceof Element && node.id === OVERLAY_ID)
  );
}

export interface DomControllerOptions {
  readonly onSnapshot: (snapshot: OpenPathSnapshot) => void;
  readonly debounceMs?: number;
  readonly onClear?: () => void;
  readonly onError?: () => void;
}

/**
 * Runtime content controller.
 * - Binds scans to an ephemeral per-document token to reject cross-navigation stale highlights.
 * - Debounces MutationObserver updates for dynamic SPA forms.
 * - Listens to native form events (input, change, invalid, reset).
 * - Highlights and focuses fields ONLY when explicitly triggered by the user.
 * - Never writes field values, never clicks buttons, never submits forms.
 */
export class OpenPathDomController {
  private readonly doc: Document;
  private readonly onSnapshot: (snapshot: OpenPathSnapshot) => void;
  private readonly debounceMs: number;
  private readonly documentToken: string;
  private observer: MutationObserver | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private currentHighlightedEl: HTMLElement | null = null;
  private active = false;
  private readonly targets = new Map<string, HTMLElement>();
  private readonly onClear?: () => void;
  private readonly onError?: () => void;
  private badge?: HTMLElement;
  private style?: HTMLElement;

  private readonly handleFormActivity = (): void => {
    this.scheduleScan();
  };

  private readonly handleInvalid = (): void => {
    this.scheduleScan();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.currentHighlightedEl) {
      this.clearHighlight();
    }
  };

  constructor(doc: Document, options: DomControllerOptions) {
    this.doc = doc;
    this.onClear = options.onClear;
    this.onError = options.onError;
    this.onSnapshot = options.onSnapshot;
    this.debounceMs = options.debounceMs ?? DEBOUNCE_MS;
    this.documentToken = generateDocumentToken();
  }

  getDocumentToken(): string {
    return this.documentToken;
  }

  start(): OpenPathSnapshot {
    if (!this.active) {
      this.active = true;
      this.doc.addEventListener('input', this.handleFormActivity, true);
      this.doc.addEventListener('change', this.handleFormActivity, true);
      this.doc.addEventListener('invalid', this.handleInvalid, true);
      this.doc.addEventListener('reset', this.handleFormActivity, true);
      this.doc.addEventListener('keydown', this.handleKeyDown, true);
      this.startObserver();
    }
    return this.scanNow();
  }

  scanNow(): OpenPathSnapshot {
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
    this.targets.clear();
    const snapshot = scanDocument(this.doc, {
      stampRuntimeKeys: false,
      registerTarget: (key, el) => this.targets.set(key, el),
      documentToken: this.documentToken,
    });
    if (this.currentHighlightedEl && !Array.from(this.targets.values()).includes(this.currentHighlightedEl)) this.clearHighlight();
    this.onSnapshot(snapshot);
    return snapshot;
  }

  highlightField(
    runtimeKey: string,
    guard?: { expectedOrigin?: string; expectedDocumentToken?: string }
  ): boolean {
    if (guard?.expectedDocumentToken && guard.expectedDocumentToken !== this.documentToken) {
      return false;
    }
    if (guard?.expectedOrigin) {
      const currentOrigin = sanitizeOrigin(this.doc.location?.href ?? this.doc.URL ?? '');
      if (currentOrigin !== guard.expectedOrigin) {
        return false;
      }
    }

    const target = this.targets.get(runtimeKey);
    if (!this.active || !target?.isConnected || target.ownerDocument !== this.doc ||
        target.matches(':disabled, [type="password" i], [type="file" i], [type="hidden" i]') ||
        target.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    // Revalidate if the page changed between the scan and the user's click.
    if (this.debounceTimer !== null || this.observer?.takeRecords().some(affectsForm)) {
      this.scanNow();
      if (this.targets.get(runtimeKey) !== target) return false;
    }
    if (this.currentHighlightedEl === target && this.doc.activeElement === target) return true;
    if (this.currentHighlightedEl) this.clearHighlight();
    this.ensureHighlightStyles();

    target.setAttribute(HIGHLIGHT_ATTR, 'true');
    this.currentHighlightedEl = target;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    }

    if (typeof target.focus === 'function') {
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
    }

    this.showStatusBadge(target);
    return true;
  }

  clearHighlight(): void {
    if (this.currentHighlightedEl) {
      this.currentHighlightedEl.removeAttribute(HIGHLIGHT_ATTR);
      this.currentHighlightedEl = null;
    }
    this.badge?.remove();
    this.badge = undefined;
    this.onClear?.();
  }

  destroy(): void {
    this.active = false;
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    this.clearHighlight();
    this.doc.removeEventListener('input', this.handleFormActivity, true);
    this.doc.removeEventListener('change', this.handleFormActivity, true);
    this.doc.removeEventListener('invalid', this.handleInvalid, true);
    this.doc.removeEventListener('reset', this.handleFormActivity, true);
    this.doc.removeEventListener('keydown', this.handleKeyDown, true);
    this.style?.remove();
    this.targets.clear();
  }

  private scheduleScan(): void {
    if (!this.active) return;
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      if (this.active) {
        try { this.scanNow(); } catch { this.onError?.(); }
      }
    }, this.debounceMs);
  }

  private startObserver(): void {
    if (typeof MutationObserver === 'undefined' || !this.doc.body) return;
    this.observer = new MutationObserver((mutations) => {
      if (mutations.some(affectsForm)) this.scheduleScan();
    });

    this.observer.observe(this.doc.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
      attributeFilter: ['type', 'name', 'id', 'autocomplete', 'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-disabled', 'inert', 'min', 'max', 'minlength', 'maxlength', 'pattern', 'hidden', 'disabled', 'required', 'aria-required', 'aria-invalid', 'aria-hidden', 'style', 'class'],
    });
  }

  private ensureHighlightStyles(): void {
    if (this.style?.isConnected) return;
    const style = this.doc.createElement('style');
    this.style = style;
    style.id = STYLE_ID;
    style.textContent = `
      [${HIGHLIGHT_ATTR}="true"] {
        outline: 3px solid #0b6c76 !important;
        outline-offset: 3px !important;
        box-shadow: 0 0 0 6px rgba(244, 183, 64, 0.55) !important;
        border-radius: 4px !important;
      }
      #${OVERLAY_ID} {
        position: fixed;
        bottom: 12px;
        right: 12px;
        left: auto;
        z-index: 2147483647;
        background: #0b4f57;
        color: #ffffff;
        font: 600 12.5px/1.35 system-ui, -apple-system, sans-serif;
        padding: 8px 13px;
        border-radius: 12px;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
        pointer-events: none;
        max-width: min(280px, calc(100vw - 24px));
        overflow-wrap: anywhere;
        text-align: left;
      }
      @media (forced-colors: active) {
        [${HIGHLIGHT_ATTR}="true"] {
          outline: 3px solid Highlight !important;
          box-shadow: none !important;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        [${HIGHLIGHT_ATTR}="true"] {
          transition: none !important;
        }
      }
    `;
    (this.doc.head || this.doc.documentElement).appendChild(style);
  }

  private showStatusBadge(target: HTMLElement): void {
    const badge = this.doc.createElement('div');
    this.badge = badge;
    badge.id = OVERLAY_ID;
    badge.setAttribute('role', 'status');
    badge.setAttribute('aria-live', 'polite');
    const tag = target.tagName.toLowerCase();
    badge.textContent = `OpenPath focused ${tag} (Esc to clear)`;
    (this.doc.body || this.doc.documentElement).appendChild(badge);
  }
}
