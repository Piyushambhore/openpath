import {
  buildSafeFieldId,
  classifySensitiveField,
  computeFormFingerprint,
  containsUntrustedInstructionPattern,
  sanitizeIdentifier,
  sanitizeOrigin,
  sanitizePageTitle,
  sanitizeUntrustedTextWithMeta,
} from './privacy';
import {
  MAX_DEPS_PER_FIELD,
  MAX_EVIDENCE_PER_FIELD,
  MAX_SNAPSHOT_FIELDS,
  MAX_UNCERTAINTY_PER_FIELD,
  OPENPATH_SCHEMA_VERSION,
  type FieldConstraints,
  type FieldEvidence,
  type FieldKind,
  type OpenPathSnapshot,
  type PageContextSignals,
  type PrivacySummary,
  type RuleSource,
  type SafeFieldDescriptor,
  type SensitiveCategory,
  type UnsupportedWidgetSummary,
} from './schema';
import { buildTaskGraph } from './taskGraph';
import { deriveFormatHint, evaluateFieldStatus } from './validation';

const CONTROL_SELECTOR = 'input, select, textarea';

const SESSION_EXPIRED_PATTERNS: readonly RegExp[] = [
  /\bsession\s+(has\s+)?expired\b/i,
  /\bsession\s+timed\s*out\b/i,
  /\bplease\s+(log\s*in|sign\s*in)\s+again\b/i,
  /\binactivity\s+timeout\b/i,
  /\byour\s+session\s+ended\b/i,
  /\btoken\s+expired\b/i,
];

const AUTH_CAPTCHA_PATTERNS: readonly RegExp[] = [
  /\bcaptcha\b/i,
  /\brecaptcha\b/i,
  /\bhcaptcha\b/i,
  /\bturnstile\b/i,
  /\bverify\s+you\s+are\s+(human|not\s+a\s+robot)\b/i,
  /\bi'?m\s+not\s+a\s+robot\b/i,
];

export interface ScanOptions {
  /** Optional explicit runtime clock for deterministic tests. */
  readonly now?: () => Date;
  /** Whether to stamp ephemeral data-openpath-key attributes for safe user-triggered focus. */
  readonly stampRuntimeKeys?: boolean;
  readonly registerTarget?: (key: string, element: HTMLElement) => void;
  /** Override origin for tests running in jsdom with about:blank. */
  readonly originOverride?: string;
  /** Ephemeral per-document token attached to snapshot for stale-update protection. */
  readonly documentToken?: string;
}

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isControlElement(el: Element): el is FormControl {
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'select' || tag === 'textarea';
}

function getNormalizedKind(el: FormControl): FieldKind {
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea') return 'textarea';
  if (tag === 'select') return 'select';
  const rawType = (el.getAttribute('type') ?? 'text').trim().toLowerCase();
  switch (rawType) {
    case 'text':
    case 'email':
    case 'tel':
    case 'url':
    case 'number':
    case 'date':
    case 'time':
    case 'datetime-local':
    case 'month':
    case 'week':
    case 'radio':
    case 'checkbox':
    case 'range':
    case 'color':
    case 'search':
      return rawType;
    default:
      return 'unknown';
  }
}

function isHiddenOrInert(el: Element, doc: Document): boolean {
  if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'hidden') {
    return true;
  }
  const view = doc.defaultView;
  let current: Element | null = el;
  let depth = 0;
  while (current && depth < 30) {
    if (current.hasAttribute('hidden')) return true;
    if (current.hasAttribute('inert')) return true;
    if (current.getAttribute('aria-hidden') === 'true') return true;
    const htmlEl = current as HTMLElement;
    if (htmlEl.style) {
      if (htmlEl.style.display === 'none' || htmlEl.style.visibility === 'hidden') {
        return true;
      }
    }
    if (view && typeof view.getComputedStyle === 'function') {
      const style = view.getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return true;
      }
    }
    current = current.parentElement;
    depth += 1;
  }
  return false;
}

function isDisabledControl(el: FormControl): boolean {
  if (el.disabled) return true;
  if (el.hasAttribute('disabled')) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  let current: Element | null = el.parentElement;
  let depth = 0;
  while (current && depth < 10) {
    if (current.tagName.toLowerCase() === 'fieldset' && current.hasAttribute('disabled')) {
      const firstLegend = current.querySelector(':scope > legend');
      if (!firstLegend || !firstLegend.contains(el)) {
        return true;
      }
    }
    current = current.parentElement;
    depth += 1;
  }
  return false;
}

function isButtonLikeInput(el: FormControl): boolean {
  if (!(el instanceof HTMLInputElement)) return false;
  const type = el.type.trim().toLowerCase();
  return type === 'submit' || type === 'button' || type === 'reset' || type === 'image';
}

// Avoid materializing whole subtrees or copying editable text into evidence.
function metadataText(root: Element, max = 400): string {
  const skip = 'input,select,textarea,script,style,output,[hidden],[inert],[aria-hidden="true"],[contenteditable],[role="textbox"],[role="combobox"]';
  if (root.closest(skip)) return '';
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: node => node.nodeType === 1 && (node as Element).matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  let text = '';
  for (let i = 0; i < 240 && text.length < max; i++) {
    const node = walker.nextNode();
    if (!node) break;
    if (node.nodeType === 3) text += (node.nodeValue ?? '').slice(0, max - text.length);
  }
  return text;
}

function getTextFromIdList(
  doc: Document,
  idList: string | null,
  onRedacted: (n: number) => void,
  maxLength = 240
): string {
  if (!idList) return '';
  const parts: string[] = [];
  for (const rawId of idList.split(/\s+/)) {
    const id = rawId.trim();
    if (!id) continue;
    const node = doc.getElementById(id);
    if (node) {
      const res = sanitizeUntrustedTextWithMeta(metadataText(node), maxLength);
      onRedacted(res.redactedCount);
      if (res.text) parts.push(res.text);
    }
  }
  const combined = sanitizeUntrustedTextWithMeta(parts.join(' '), maxLength);
  onRedacted(combined.redactedCount);
  return combined.text;
}

function findExplicitLabels(doc: Document, el: FormControl, onRedacted: (n: number) => void): string[] {
  const results: string[] = [];
  const rawId = el.getAttribute('id');
  if (rawId) {
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(rawId)
        : rawId.replace(/["\\]/g, '\\$&');
    const labels = doc.querySelectorAll(`label[for="${escaped}"]`);
    labels.forEach((lbl) => {
      const res = sanitizeUntrustedTextWithMeta(metadataText(lbl), 160);
      onRedacted(res.redactedCount);
      if (res.text) results.push(res.text);
    });
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel) {
    const res = sanitizeUntrustedTextWithMeta(metadataText(wrappingLabel), 160);
    onRedacted(res.redactedCount);
    if (res.text && !results.includes(res.text)) {
      results.push(res.text);
    }
  }
  return results;
}

function findFieldsetLegend(el: Element, onRedacted: (n: number) => void): string {
  const fs = el.closest('fieldset');
  if (!fs) return '';
  const legend = fs.querySelector(':scope > legend');
  if (!legend) return '';
  const res = sanitizeUntrustedTextWithMeta(metadataText(legend), 120);
  onRedacted(res.redactedCount);
  return res.text;
}

function findNearestSectionHeading(el: Element, onRedacted: (n: number) => void): string {
  const container = el.closest('section, fieldset, [role="group"], [role="region"], form');
  if (container) {
    const legend = container.querySelector(':scope > legend');
    if (legend) {
      const res = sanitizeUntrustedTextWithMeta(metadataText(legend), 120);
      onRedacted(res.redactedCount);
      if (res.text) return res.text;
    }
    const heading = container.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > [role="heading"]');
    if (heading) {
      const res = sanitizeUntrustedTextWithMeta(metadataText(heading), 120);
      onRedacted(res.redactedCount);
      if (res.text) return res.text;
    }
  }
  return 'Form fields';
}

function findInlineHint(el: Element, onRedacted: (n: number) => void): string {
  const parent = el.closest('.field, .form-group, .form-row, .input-group, div, p');
  if (!parent) return '';
  const hintNode = parent.querySelector('.hint, .help, .help-text, .field-hint, [data-hint], small');
  if (hintNode && !hintNode.contains(el)) {
    const res = sanitizeUntrustedTextWithMeta(metadataText(hintNode), 200);
    onRedacted(res.redactedCount);
    return res.text;
  }
  return '';
}

function findVisibleSiteError(doc: Document, el: FormControl, onRedacted: (n: number) => void): string {
  // 1) Explicit aria-errormessage (only meaningful when aria-invalid="true" or visible).
  const errId = el.getAttribute('aria-errormessage');
  if (errId) {
    const errNode = doc.getElementById(errId.trim());
    if (errNode && !isHiddenOrInert(errNode, doc)) {
      const res = sanitizeUntrustedTextWithMeta(metadataText(errNode), 200);
      onRedacted(res.redactedCount);
      if (res.text) return 'Check the error on the website.';
    }
  }

  // 2) Visible field-scoped server-side error element.
  const fieldContainer = el.closest('.field, .form-group, .form-row, .input-group');
  if (fieldContainer) {
    const errNode = fieldContainer.querySelector(
      '.error, .field-error, .invalid-feedback, .server-error, [data-error], [role="alert"]'
    );
    if (errNode && !errNode.contains(el) && !isHiddenOrInert(errNode, doc)) {
      const res = sanitizeUntrustedTextWithMeta(metadataText(errNode), 200);
      onRedacted(res.redactedCount);
      if (res.text) return 'Check the error on the website.';
    }
  }
  return '';
}

function detectRepeatedGroup(el: Element): { key?: string; index?: number } {
  const repeatContainer = el.closest('[data-repeat-group], [data-repeat-index], .repeat-item, .repeated-row');
  if (!repeatContainer) return {};
  const explicitKey = repeatContainer.getAttribute('data-repeat-group');
  const explicitIdx = repeatContainer.getAttribute('data-repeat-index');
  const parent = repeatContainer.parentElement;

  const baseKey = sanitizeIdentifier(
    explicitKey || repeatContainer.getAttribute('class')?.split(/\s+/).find((c) => c.includes('repeat')) || 'repeat-group'
  );

  if (explicitIdx && /^\d+$/.test(explicitIdx)) {
    return { key: baseKey, index: Number(explicitIdx) };
  }

  if (parent) {
    const siblings = Array.from(parent.children).filter(
      (child) =>
        child.getAttribute('data-repeat-group') === explicitKey ||
        (explicitKey === null && child.classList.contains('repeat-item')) ||
        (explicitKey === null && child.classList.contains('repeated-row'))
    );
    const idx = siblings.indexOf(repeatContainer);
    if (idx >= 0) {
      return { key: baseKey, index: idx + 1 };
    }
  }

  return { key: baseKey, index: 1 };
}

function detectFrames(doc: Document, pageOrigin: string): { crossOriginFrameCount: number; sameOriginFrameCount: number } {
  const frames = doc.querySelectorAll('iframe, frame');
  let crossOriginFrameCount = 0;
  let sameOriginFrameCount = 0;

  frames.forEach((frame) => {
    const src = frame.getAttribute('src')?.trim();
    if (!src || src === 'about:blank' || src.startsWith('about:')) {
      return;
    }
    try {
      const resolved = new URL(src, pageOrigin !== 'null' ? pageOrigin : 'http://localhost');
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        crossOriginFrameCount += 1;
        return;
      }
      if (pageOrigin === 'null' || resolved.origin !== pageOrigin) {
        crossOriginFrameCount += 1;
      } else {
        sameOriginFrameCount += 1;
      }
    } catch {
      crossOriginFrameCount += 1;
    }
  });

  return { crossOriginFrameCount, sameOriginFrameCount };
}

function detectUnsupportedWidgets(doc: Document): { total: number; summary: UnsupportedWidgetSummary } {
  let contenteditable = 0;
  let ariaTextbox = 0;
  let ariaCombobox = 0;
  let ariaCheckbox = 0;
  let ariaRadio = 0;

  // Never read .textContent or values of custom widgets — count metadata only.
  doc.querySelectorAll('[contenteditable="true"], [contenteditable=""]').forEach((el) => {
    if (!isHiddenOrInert(el, doc)) contenteditable += 1;
  });
  doc.querySelectorAll('[role="textbox"]').forEach((el) => {
    if (!isControlElement(el) && !isHiddenOrInert(el, doc)) ariaTextbox += 1;
  });
  doc.querySelectorAll('[role="combobox"]').forEach((el) => {
    if (!isControlElement(el) && !isHiddenOrInert(el, doc)) ariaCombobox += 1;
  });
  doc.querySelectorAll('[role="checkbox"]').forEach((el) => {
    if (!isControlElement(el) && !isHiddenOrInert(el, doc)) ariaCheckbox += 1;
  });
  doc.querySelectorAll('[role="radio"]').forEach((el) => {
    if (!isControlElement(el) && !isHiddenOrInert(el, doc)) ariaRadio += 1;
  });

  return {
    total: contenteditable + ariaTextbox + ariaCombobox + ariaCheckbox + ariaRadio,
    summary: { contenteditable, ariaTextbox, ariaCombobox, ariaCheckbox, ariaRadio },
  };
}

function detectOpenShadowRoots(doc: Document): number {
  let count = 0;
  const elements = doc.createTreeWalker(doc, NodeFilter.SHOW_ELEMENT);
  for (let i = 0; i < 2500; i++) {
    const element = elements.nextNode() as Element | null;
    if (!element) break;
    if (element.shadowRoot) count++;
  }
  return count;
}

function detectSessionAndAuthSignals(
  doc: Document,
  onRedacted: (n: number) => void
): {
  sessionExpiredDetected: boolean;
  sessionExpiredEvidence?: string;
  authOrCaptchaDetected: boolean;
} {
  const candidates = doc.querySelectorAll(
    '[role="alert"], .alert, .error, .warning, .session-expired, .banner, .captcha, .g-recaptcha, .h-captcha, .cf-turnstile, main h1, main h2, form p, body > header'
  );

  let sessionExpiredDetected = false;
  let sessionExpiredEvidence: string | undefined;
  let authOrCaptchaDetected = Boolean(
    doc.querySelector('.g-recaptcha, .h-captcha, .cf-turnstile, iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"]')
  );

  candidates.forEach((node) => {
    if (isHiddenOrInert(node, doc)) return;
    const res = sanitizeUntrustedTextWithMeta(metadataText(node), 240);
    onRedacted(res.redactedCount);
    const text = res.text;
    if (!text) return;
    if (!sessionExpiredDetected && SESSION_EXPIRED_PATTERNS.some((re) => re.test(text))) {
      sessionExpiredDetected = true;
      sessionExpiredEvidence = 'Page text indicates your session may have expired.';
    }
    if (!authOrCaptchaDetected && AUTH_CAPTCHA_PATTERNS.some((re) => re.test(text))) {
      authOrCaptchaDetected = true;
    }
  });

  if (!sessionExpiredDetected && doc.body) {
    const bodyHead = sanitizeUntrustedTextWithMeta(metadataText(doc.body, 1200), 800);
    onRedacted(bodyHead.redactedCount);
    if (SESSION_EXPIRED_PATTERNS.some((re) => re.test(bodyHead.text))) {
      sessionExpiredDetected = true;
      sessionExpiredEvidence = 'Page text indicates your session may have expired.';
    }
    if (!authOrCaptchaDetected && AUTH_CAPTCHA_PATTERNS.some((re) => re.test(bodyHead.text))) {
      authOrCaptchaDetected = true;
    }
  }

  return { sessionExpiredDetected, sessionExpiredEvidence, authOrCaptchaDetected };
}

function parseNumericAttr(el: Element, name: string): number | undefined {
  const raw = el.getAttribute(name);
  if (raw === null || raw.trim() === '') return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function buildConstraints(el: FormControl, kind: FieldKind, labelText: string, hintText: string): FieldConstraints {
  const hasNativeRequired = el.required || el.hasAttribute('required');
  const hasAriaRequired = el.getAttribute('aria-required') === 'true';

  let required = false;
  let requiredSource: RuleSource | 'none' = 'none';
  if (hasNativeRequired || hasAriaRequired) {
    required = true;
    requiredSource = 'site-provided';
  } else if (/\*\s*$|\(\s*required\s*\)|\brequired\b|आवश्यक/iu.test(`${labelText} ${hintText}`)) {
    required = true;
    requiredSource = 'inferred';
  }

  return {
    required,
    requiredSource,
    minLength: parseNumericAttr(el, 'minlength'),
    maxLength: parseNumericAttr(el, 'maxlength'),
    min: el.getAttribute('min') ?? undefined,
    max: el.getAttribute('max') ?? undefined,
    step: el.getAttribute('step') ?? undefined,
    hasPattern: el instanceof HTMLInputElement && el.hasAttribute('pattern'),
    inputMode: el.getAttribute('inputmode') ?? undefined,
    formatHint: deriveFormatHint(el, kind, hintText),
  };
}

function detectDuplicateIds(doc: Document): Set<string> {
  const counts = new Map<string, number>();
  doc.querySelectorAll('[id]').forEach((node) => {
    const id = node.getAttribute('id');
    if (!id) return;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  });
  const duplicates = new Set<string>();
  counts.forEach((count, id) => {
    if (count > 1) duplicates.add(id);
  });
  return duplicates;
}

/**
 * Pure deterministic DOM scan.
 * Never modifies values, never clicks buttons, never submits forms,
 * never reads values from sensitive/hidden/disabled/upload/contenteditable fields.
 */
export function scanDocument(doc: Document, options: ScanOptions = {}): OpenPathSnapshot {
  const now = options.now ?? (() => new Date());
  const stampRuntimeKeys = options.stampRuntimeKeys ?? true;
  const pageOrigin = options.originOverride
    ? sanitizeOrigin(options.originOverride)
    : sanitizeOrigin(doc.location?.href ?? doc.URL ?? '');

  let redactedPatternCount = 0;
  const trackRedacted = (count: number) => {
    redactedPatternCount += count;
  };

  if (doc.getElementsByTagName('*').length > 50000) throw new RangeError('Page exceeds scan limit');
  const forms = Array.from(doc.querySelectorAll('form')).filter((f) => !isHiddenOrInert(f, doc));
  const formIndexMap = new Map<Element, number>();
  forms.forEach((form, idx) => formIndexMap.set(form, idx));
  const multiForm = forms.length > 1;

  const controls = doc.querySelectorAll(CONTROL_SELECTOR);
  if (controls.length > 3000) throw new RangeError('Form exceeds control limit');
  const allControls = Array.from(controls).filter(isControlElement);
  const duplicateIds = detectDuplicateIds(doc);
  const radioGroups = new Map<HTMLFormElement | null, Map<string, HTMLInputElement[]>>();
  for (const control of allControls) {
    if (!(control instanceof HTMLInputElement) || control.type !== 'radio' || !control.name) continue;
    const groups = radioGroups.get(control.form) ?? new Map<string, HTMLInputElement[]>();
    const members = groups.get(control.name) ?? [];
    members.push(control);
    groups.set(control.name, members);
    radioGroups.set(control.form, groups);
  }

  let excludedHiddenCount = 0;
  let excludedDisabledCount = 0;
  let excludedSensitiveCount = 0;
  let untrustedInstructionWarnings = 0;
  const excludedByCategory: Partial<Record<SensitiveCategory, number>> = {};
  const manualReviewSectionSet = new Set<string>();

  const fields: SafeFieldDescriptor[] = [];
  const processedRadioGroups = new Set<string>();
  const occurrenceCounts = new Map<string, number>();
  const rawIdToFieldId = new Map<string, string>();
  const rawNameToFieldId = new Map<string, string>();
  const rawControlDependencyAttrs: { fieldIndex: number; attrDependsOn?: string; containerId?: string }[] = [];
  const fingerprintTokens: string[] = [];
  const controllerToTargetIds = new Map<string, string[]>();

  let hasSubmitControl = Boolean(
    doc.querySelector('button[type="submit"], input[type="submit"], form button:not([type])')
  );

  for (const el of allControls) {
    if (fields.length >= MAX_SNAPSHOT_FIELDS) throw new RangeError('Form exceeds field limit');
    if (isButtonLikeInput(el)) {
      if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'submit') {
        hasSubmitControl = true;
      }
      continue;
    }

    if (isHiddenOrInert(el, doc)) {
      excludedHiddenCount += 1;
      continue;
    }

    if (isDisabledControl(el)) {
      excludedDisabledCount += 1;
      continue;
    }

    const kind = getNormalizedKind(el);
    const rawType = (el.getAttribute('type') ?? el.tagName.toLowerCase()).trim().toLowerCase();
    const rawAutocomplete = el.getAttribute('autocomplete') ?? '';
    const rawName = el.getAttribute('name') ?? '';
    const rawId = el.getAttribute('id') ?? '';
    const ariaLabelMeta = sanitizeUntrustedTextWithMeta(el.getAttribute('aria-label'), 160);
    trackRedacted(ariaLabelMeta.redactedCount);
    const ariaLabel = ariaLabelMeta.text;
    const ariaLabelledBy = getTextFromIdList(doc, el.getAttribute('aria-labelledby'), trackRedacted, 160);
    const explicitLabels = findExplicitLabels(doc, el, trackRedacted);
    const legend = findFieldsetLegend(el, trackRedacted);

    // Check sensitivity using metadata ONLY before ever touching `.value` or `.checked`.
    const sensitiveCategory = classifySensitiveField({
      type: rawType,
      autocomplete: rawAutocomplete,
      name: rawName,
      id: rawId,
      label: [...explicitLabels, ariaLabelledBy, legend, el.getAttribute('placeholder'), el.getAttribute('title')].filter(Boolean).join(' '),
      ariaLabel,
    });

    if (sensitiveCategory) {
      excludedSensitiveCount += 1;
      excludedByCategory[sensitiveCategory] = (excludedByCategory[sensitiveCategory] ?? 0) + 1;
      const reviewSection = legend || findNearestSectionHeading(el, trackRedacted);
      if (reviewSection) {
        manualReviewSectionSet.add(reviewSection.slice(0, 120));
      }
      fingerprintTokens.push(`excluded:${sensitiveCategory}`);
      if (stampRuntimeKeys && el.hasAttribute('data-openpath-key')) {
        el.removeAttribute('data-openpath-key');
      }
      continue;
    }

    const enclosingForm = el.form;
    const formIndex = enclosingForm ? (formIndexMap.get(enclosingForm) ?? 0) : 0;

    // Collapse radio buttons sharing the same form + name into one logical field.
    let radioGroupChecked: boolean | undefined;
    let groupKey: string | undefined;
    let radioCount: number | undefined;
    let radioRequired = false;
    if (kind === 'radio' && rawName) {
      const identity = JSON.stringify([enclosingForm ? formIndex : -1, rawName]);
      if (processedRadioGroups.has(identity)) continue;
      processedRadioGroups.add(identity);
      groupKey = 'f' + formIndex + ':radio:' + processedRadioGroups.size;
      const groupMembers = radioGroups.get(enclosingForm)?.get(rawName)?.filter(
        member => !isHiddenOrInert(member, doc) && !isDisabledControl(member)
      ) ?? [];
      radioCount = groupMembers.length;
      radioGroupChecked = groupMembers.some(member => member.checked);
      radioRequired = groupMembers.some(member => member.required || member.getAttribute('aria-required') === 'true');
    }

    const evidence: FieldEvidence[] = [];
    const uncertaintyNotes: string[] = [];
    let label = '';
    let labelUncertain = false;

    if (ariaLabelledBy) {
      label = ariaLabelledBy;
      evidence.push({ text: ariaLabelledBy, source: 'aria-labelledby', ruleSource: 'site-provided' });
    } else if (ariaLabel) {
      label = ariaLabel;
      evidence.push({ text: ariaLabel, source: 'aria-label', ruleSource: 'site-provided' });
    }

    if (explicitLabels.length > 0) {
      const firstLabel = explicitLabels[0]!;
      if (!label) {
        label = firstLabel;
      } else if (label.toLowerCase() !== firstLabel.toLowerCase()) {
        labelUncertain = true;
        uncertaintyNotes.push('ARIA label and visible <label> differ.');
      }
      explicitLabels.forEach((lbl) => {
        if (evidence.length < MAX_EVIDENCE_PER_FIELD) {
          evidence.push({ text: lbl, source: 'label', ruleSource: 'site-provided' });
        }
      });
      if (explicitLabels.length > 1) {
        labelUncertain = true;
        uncertaintyNotes.push('Multiple conflicting <label> elements point to this field.');
      }
    }

    if (kind === 'radio' && legend) {
      label = legend;
      evidence.unshift({ text: legend, source: 'fieldset-legend', ruleSource: 'site-provided' });
    } else if (legend && evidence.length < MAX_EVIDENCE_PER_FIELD) {
      evidence.push({ text: legend, source: 'fieldset-legend', ruleSource: 'site-provided' });
    }

    const describedBy = getTextFromIdList(doc, el.getAttribute('aria-describedby'), trackRedacted, 200);
    if (describedBy && evidence.length < MAX_EVIDENCE_PER_FIELD) {
      evidence.push({ text: describedBy, source: 'aria-describedby', ruleSource: 'site-provided' });
    }

    const visibleSiteError = findVisibleSiteError(doc, el, trackRedacted);
    if (visibleSiteError && evidence.length < MAX_EVIDENCE_PER_FIELD) {
      evidence.push({ text: visibleSiteError, source: 'aria-errormessage', ruleSource: 'site-provided' });
    }

    const inlineHint = findInlineHint(el, trackRedacted);
    if (inlineHint && inlineHint !== describedBy && inlineHint !== visibleSiteError && evidence.length < MAX_EVIDENCE_PER_FIELD) {
      evidence.push({ text: inlineHint, source: 'inline-hint', ruleSource: 'inferred' });
    }

    const placeholderMeta = sanitizeUntrustedTextWithMeta(el.getAttribute('placeholder'), 120);
    trackRedacted(placeholderMeta.redactedCount);
    if (!label && placeholderMeta.text) {
      label = placeholderMeta.text;
      labelUncertain = true;
      uncertaintyNotes.push('No formal label found; using placeholder text (may disappear while typing).');
      if (evidence.length < MAX_EVIDENCE_PER_FIELD) {
        evidence.push({ text: placeholderMeta.text, source: 'placeholder', ruleSource: 'inferred' });
      }
    }

    const titleMeta = sanitizeUntrustedTextWithMeta(el.getAttribute('title'), 120);
    trackRedacted(titleMeta.redactedCount);
    if (!label && titleMeta.text) {
      label = titleMeta.text;
      labelUncertain = true;
      uncertaintyNotes.push('No formal label found; using title attribute.');
      if (evidence.length < MAX_EVIDENCE_PER_FIELD) {
        evidence.push({ text: titleMeta.text, source: 'title', ruleSource: 'inferred' });
      }
    }

    if (!label) {
      label = `Unlabeled ${kind} field`;
      labelUncertain = true;
      uncertaintyNotes.push('No accessible label found. Check the site instructions carefully.');
      if (evidence.length < MAX_EVIDENCE_PER_FIELD) {
        evidence.push({ text: 'No label detected in DOM', source: 'none', ruleSource: 'inferred' });
      }
    }

    if (rawId && duplicateIds.has(rawId)) {
      labelUncertain = true;
      uncertaintyNotes.push('Duplicate HTML id detected on this page; label association may be unreliable.');
    }

    if (kind === 'unknown') {
      labelUncertain = true;
      uncertaintyNotes.push('Unrecognized input type; check expected format on the site.');
    }

    const combinedCueText = `${label} ${describedBy} ${inlineHint}`;
    const hasNativeReq = el.required || el.hasAttribute('required') || el.getAttribute('aria-required') === 'true';
    if (hasNativeReq && /\boptional\b|वैकल्पिक|ऐच्छिक/iu.test(combinedCueText)) {
      uncertaintyNotes.push('Conflicting cues: field is marked required by HTML, but visible text says optional.');
    }

    // Check raw unredacted label/hints for untrusted instruction-like patterns.
    const rawCheckText = [
      el.getAttribute('aria-label') ?? '',
      explicitLabels.join(' '),
      describedBy,
      inlineHint,
      legend,
    ].join(' ');
    const untrustedFlag = containsUntrustedInstructionPattern(rawCheckText);
    if (untrustedFlag) {
      untrustedInstructionWarnings += 1;
      uncertaintyNotes.push('Visible text looks like an embedded instruction. OpenPath treats it as untrusted data.');
    }

    const occKey = `${formIndex}:${rawName || rawId || kind}`;
    const occurrenceIndex = occurrenceCounts.get(occKey) ?? 0;
    occurrenceCounts.set(occKey, occurrenceIndex + 1);

    const fieldId = buildSafeFieldId({
      formIndex,
      tagName: el.tagName.toLowerCase(),
      kind,
      rawName,
      rawId,
      occurrenceIndex,
    });

    const runtimeKey = `op-${fields.length + 1}-${fieldId.slice(-8)}`;
    options.registerTarget?.(runtimeKey, el);
    if (stampRuntimeKeys) {
      el.setAttribute('data-openpath-key', runtimeKey);
    }

    const baseConstraints = buildConstraints(el, kind, label, `${describedBy} ${inlineHint}`);
    const constraints = radioRequired ? { ...baseConstraints, required: true, requiredSource: 'site-provided' as const } : baseConstraints;
    if (constraints.formatHint && evidence.length < MAX_EVIDENCE_PER_FIELD) {
      evidence.push({
        text: constraints.formatHint,
        source: 'constraint',
        ruleSource: constraints.requiredSource === 'site-provided' ? 'site-provided' : 'inferred',
      });
    }

    const outcome = evaluateFieldStatus(el, kind, constraints, radioGroupChecked, Boolean(visibleSiteError));
    const baseSection = legend || findNearestSectionHeading(el, trackRedacted);
    const section = multiForm ? `Form ${formIndex + 1} · ${baseSection}` : baseSection;
    const repeatInfo = detectRepeatedGroup(el);

    const ruleSource: RuleSource =
      labelUncertain && evidence.every((e) => e.ruleSource === 'inferred')
        ? 'inferred'
        : constraints.requiredSource === 'inferred'
          ? 'inferred'
          : evidence.some((e) => e.ruleSource === 'site-provided')
            ? 'site-provided'
            : 'inferred';

    const optionCount =
      el instanceof HTMLSelectElement
        ? Array.from(el.options).filter((opt) => !opt.disabled && opt.value.trim() !== '').length
        : radioCount;

    if (rawId) rawIdToFieldId.set(rawId, fieldId);
    if (rawName) rawNameToFieldId.set(rawName, fieldId);

    const ariaControls = el.getAttribute('aria-controls') ?? el.getAttribute('data-controls');
    if (ariaControls) {
      const targets = ariaControls.split(/\s+/).map((s) => s.trim()).filter(Boolean);
      if (targets.length > 0) {
        controllerToTargetIds.set(fieldId, targets);
      }
    }

    const attrDependsOn = el.getAttribute('data-depends-on') ?? undefined;
    const conditionalContainer = el.closest('[data-visible-when], [data-conditional-on]');
    const containerId = conditionalContainer?.getAttribute('id') ?? undefined;
    const containerDep =
      conditionalContainer?.getAttribute('data-visible-when') ??
      conditionalContainer?.getAttribute('data-conditional-on') ??
      undefined;

    rawControlDependencyAttrs.push({
      fieldIndex: fields.length,
      attrDependsOn: attrDependsOn ?? containerDep,
      containerId,
    });

    fingerprintTokens.push(`${formIndex}:${kind}:${constraints.required ? 'r' : 'o'}:${fieldId}`);

    fields.push({
      fieldId,
      groupKey,
      formIndex,
      order: fields.length,
      label,
      labelUncertain,
      uncertaintyNotes: uncertaintyNotes.slice(0, MAX_UNCERTAINTY_PER_FIELD),
      kind,
      section: section.slice(0, 120),
      optionCount,
      constraints,
      status: outcome.status,
      statusReason: outcome.reason,
      hasVisibleSiteError: Boolean(visibleSiteError),
      hasValue: outcome.hasValue,
      evidence: evidence.slice(0, MAX_EVIDENCE_PER_FIELD),
      ruleSource,
      dependsOn: [],
      repeatGroupKey: repeatInfo.key,
      repeatIndex: repeatInfo.index,
      runtimeKey,
      untrustedInstructionFlag: untrustedFlag,
    });
  }

  // Second pass: resolve explicit dependencies without leaking values.
  const resolvedFields: SafeFieldDescriptor[] = fields.map((field, idx) => {
    const deps = new Set<string>();
    const info = rawControlDependencyAttrs[idx];

    if (info?.attrDependsOn) {
      for (const token of info.attrDependsOn.split(/[\s,]+/)) {
        const clean = token.trim().split('=')[0]?.trim();
        if (!clean) continue;
        const target = rawIdToFieldId.get(clean) ?? rawNameToFieldId.get(clean);
        if (target && target !== field.fieldId) {
          deps.add(target);
        }
      }
    }

    if (info?.containerId) {
      controllerToTargetIds.forEach((targets, controllerFieldId) => {
        if (targets.includes(info.containerId!) && controllerFieldId !== field.fieldId) {
          deps.add(controllerFieldId);
        }
      });
    }

    const ownRawIdEntry = Array.from(rawIdToFieldId.entries()).find(([, fId]) => fId === field.fieldId);
    if (ownRawIdEntry) {
      controllerToTargetIds.forEach((targets, controllerFieldId) => {
        if (targets.includes(ownRawIdEntry[0]) && controllerFieldId !== field.fieldId) {
          deps.add(controllerFieldId);
        }
      });
    }

    if (deps.size === 0) return field;
    return {
      ...field,
      dependsOn: Array.from(deps).slice(0, MAX_DEPS_PER_FIELD),
    };
  });

  const { crossOriginFrameCount, sameOriginFrameCount } = detectFrames(doc, pageOrigin);
  const unsupported = detectUnsupportedWidgets(doc);
  const shadowRootCount = detectOpenShadowRoots(doc);
  const { sessionExpiredDetected, sessionExpiredEvidence, authOrCaptchaDetected } =
    detectSessionAndAuthSignals(doc, trackRedacted);

  const page: PageContextSignals = {
    origin: pageOrigin,
    pageTitle: sanitizePageTitle(doc.title),
    documentLang: sanitizeUntrustedTextWithMeta(doc.documentElement?.getAttribute('lang') || 'unknown', 16).text || 'unknown',
    formFingerprint: computeFormFingerprint(pageOrigin, fingerprintTokens, Math.max(forms.length, 1)),
    documentToken: options.documentToken,
    formCount: forms.length,
    sessionExpiredDetected,
    sessionExpiredEvidence,
    authOrCaptchaDetected,
    hasCrossOriginFrames: crossOriginFrameCount > 0,
    hasSubmitControl,
  };

  const privacy: PrivacySummary = {
    valuesCaptured: false,
    excludedHiddenCount,
    excludedDisabledCount,
    excludedSensitiveCount,
    excludedByCategory,
    crossOriginFrameCount,
    sameOriginFrameCount,
    shadowRootCount,
    unsupportedWidgetCount: unsupported.total,
    unsupportedWidgets: unsupported.summary,
    redactedPatternCount,
    untrustedInstructionWarnings,
  };

  const baseGraph = buildTaskGraph(resolvedFields);
  const taskGraph = {
    ...baseGraph,
    manualReviewSections: Array.from(manualReviewSectionSet),
  };

  return {
    schemaVersion: OPENPATH_SCHEMA_VERSION,
    scannedAt: now().toISOString(),
    page,
    fields: resolvedFields,
    taskGraph,
    privacy,
  };
}
