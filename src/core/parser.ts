import {
  buildSafeFieldId,
  classifySensitiveField,
  computeFormFingerprint,
  containsUntrustedInstructionPattern,
  sanitizeIdentifier,
  sanitizeOrigin,
  sanitizePageTitle,
  sanitizeUntrustedText,
} from './privacy';
import {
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
} from './schema';
import { buildTaskGraph } from './taskGraph';
import { deriveFormatHint, evaluateFieldStatus } from './validation';

const MAX_FIELDS = 300;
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
  /** Override origin for tests running in jsdom with about:blank. */
  readonly originOverride?: string;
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

function getTextFromIdList(doc: Document, idList: string | null): string {
  if (!idList) return '';
  const parts: string[] = [];
  for (const rawId of idList.split(/\s+/)) {
    const id = rawId.trim();
    if (!id) continue;
    const node = doc.getElementById(id);
    if (node) {
      const text = sanitizeUntrustedText(node.textContent);
      if (text) parts.push(text);
    }
  }
  return sanitizeUntrustedText(parts.join(' '));
}

function findExplicitLabels(doc: Document, el: FormControl): string[] {
  const results: string[] = [];
  const rawId = el.getAttribute('id');
  if (rawId) {
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(rawId)
        : rawId.replace(/["\\]/g, '\\$&');
    const labels = doc.querySelectorAll(`label[for="${escaped}"]`);
    labels.forEach((lbl) => {
      const text = sanitizeUntrustedText(lbl.textContent);
      if (text) results.push(text);
    });
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel) {
    // Clone label text without embedded select option lists to avoid bloated names.
    const clone = wrappingLabel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('select, textarea, input, script, style').forEach((n) => n.remove());
    const text = sanitizeUntrustedText(clone.textContent);
    if (text && !results.includes(text)) {
      results.push(text);
    }
  }
  return results;
}

function findFieldsetLegend(el: Element): string {
  const fs = el.closest('fieldset');
  if (!fs) return '';
  const legend = fs.querySelector(':scope > legend');
  return legend ? sanitizeUntrustedText(legend.textContent, 120) : '';
}

function findNearestSectionHeading(el: Element): string {
  const container = el.closest('section, fieldset, [role="group"], [role="region"], form');
  if (container) {
    const legend = container.querySelector(':scope > legend');
    if (legend) {
      const txt = sanitizeUntrustedText(legend.textContent, 120);
      if (txt) return txt;
    }
    const heading = container.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > [role="heading"]');
    if (heading) {
      const txt = sanitizeUntrustedText(heading.textContent, 120);
      if (txt) return txt;
    }
  }
  return 'Form fields';
}

function findInlineHint(el: Element): string {
  const parent = el.closest('.field, .form-group, .form-row, .input-group, div, p');
  if (!parent) return '';
  const hintNode = parent.querySelector('.hint, .help, .help-text, .field-hint, .error, [data-hint], small');
  if (hintNode && !hintNode.contains(el)) {
    return sanitizeUntrustedText(hintNode.textContent, 200);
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

function detectCrossOriginFrames(doc: Document, pageOrigin: string): number {
  const frames = doc.querySelectorAll('iframe, frame');
  let crossOriginCount = 0;
  frames.forEach((frame) => {
    const src = frame.getAttribute('src')?.trim();
    if (!src || src === 'about:blank' || src.startsWith('about:')) {
      return;
    }
    try {
      const resolved = new URL(src, pageOrigin !== 'null' ? pageOrigin : 'http://localhost');
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        crossOriginCount += 1;
        return;
      }
      if (pageOrigin === 'null' || resolved.origin !== pageOrigin) {
        crossOriginCount += 1;
      }
    } catch {
      crossOriginCount += 1;
    }
  });
  return crossOriginCount;
}

function detectSessionAndAuthSignals(doc: Document): {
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
    const text = sanitizeUntrustedText(node.textContent, 240);
    if (!text) return;
    if (!sessionExpiredDetected && SESSION_EXPIRED_PATTERNS.some((re) => re.test(text))) {
      sessionExpiredDetected = true;
      sessionExpiredEvidence = text;
    }
    if (!authOrCaptchaDetected && AUTH_CAPTCHA_PATTERNS.some((re) => re.test(text))) {
      authOrCaptchaDetected = true;
    }
  });

  // Also check top-level visible body text briefly if no alert nodes were used.
  if (!sessionExpiredDetected && doc.body) {
    const bodyHead = sanitizeUntrustedText(doc.body.textContent?.slice(0, 1200) ?? '', 800);
    if (SESSION_EXPIRED_PATTERNS.some((re) => re.test(bodyHead))) {
      sessionExpiredDetected = true;
      sessionExpiredEvidence = 'Page text indicates your session may have expired.';
    }
    if (!authOrCaptchaDetected && AUTH_CAPTCHA_PATTERNS.some((re) => re.test(bodyHead))) {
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
  } else if (/\*\s*$|\(\s*required\s*\)|\brequired\b|आवश्यक/i.test(`${labelText} ${hintText}`)) {
    // Conservative heuristic: only mark inferred when site visibly says required or asterisk.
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
    formatHint: deriveFormatHint(el, kind),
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
 * never reads values from sensitive/hidden/disabled/upload fields.
 */
export function scanDocument(doc: Document, options: ScanOptions = {}): OpenPathSnapshot {
  const now = options.now ?? (() => new Date());
  const stampRuntimeKeys = options.stampRuntimeKeys ?? true;
  const pageOrigin = options.originOverride
    ? sanitizeOrigin(options.originOverride)
    : sanitizeOrigin(doc.location?.href ?? doc.URL ?? '');

  const forms = Array.from(doc.querySelectorAll('form')).filter((f) => !isHiddenOrInert(f, doc));
  const formIndexMap = new Map<Element, number>();
  forms.forEach((form, idx) => formIndexMap.set(form, idx));

  const allControls = Array.from(doc.querySelectorAll(CONTROL_SELECTOR)).filter(isControlElement);
  const duplicateIds = detectDuplicateIds(doc);

  let excludedHiddenCount = 0;
  let excludedDisabledCount = 0;
  let excludedSensitiveCount = 0;
  let untrustedInstructionWarnings = 0;
  const excludedByCategory: Partial<Record<SensitiveCategory, number>> = {};

  const fields: SafeFieldDescriptor[] = [];
  const processedRadioGroups = new Set<string>();
  const occurrenceCounts = new Map<string, number>();
  const rawIdToFieldId = new Map<string, string>();
  const rawNameToFieldId = new Map<string, string>();
  const rawControlDependencyAttrs: { fieldIndex: number; attrDependsOn?: string; containerId?: string }[] = [];
  const fingerprintTokens: string[] = [];

  // Map controls that declare aria-controls / data-controls -> target element IDs.
  const controllerToTargetIds = new Map<string, string[]>();

  let hasSubmitControl = Boolean(
    doc.querySelector('button[type="submit"], input[type="submit"], form button:not([type])')
  );

  for (const el of allControls) {
    if (fields.length >= MAX_FIELDS) break;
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
    const ariaLabel = sanitizeUntrustedText(el.getAttribute('aria-label'), 160);
    const ariaLabelledBy = getTextFromIdList(doc, el.getAttribute('aria-labelledby'));
    const explicitLabels = findExplicitLabels(doc, el);
    const legend = findFieldsetLegend(el);

    // Check sensitivity using metadata ONLY before ever touching `.value` or `.checked`.
    const sensitiveCategory = classifySensitiveField({
      type: rawType,
      autocomplete: rawAutocomplete,
      name: rawName,
      id: rawId,
      label: [...explicitLabels, ariaLabelledBy, legend].filter(Boolean).join(' '),
      ariaLabel,
    });

    if (sensitiveCategory) {
      excludedSensitiveCount += 1;
      excludedByCategory[sensitiveCategory] = (excludedByCategory[sensitiveCategory] ?? 0) + 1;
      fingerprintTokens.push(`excluded:${sensitiveCategory}`);
      // Ensure no runtime focus handle is left on sensitive controls.
      if (stampRuntimeKeys && el.hasAttribute('data-openpath-key')) {
        el.removeAttribute('data-openpath-key');
      }
      continue;
    }

    const enclosingForm = el.closest('form');
    const formIndex = enclosingForm ? (formIndexMap.get(enclosingForm) ?? 0) : 0;

    // Collapse radio buttons sharing the same form + name into one logical field.
    let radioGroupChecked: boolean | undefined;
    let groupKey: string | undefined;
    if (kind === 'radio' && rawName) {
      groupKey = `f${formIndex}:radio:${sanitizeIdentifier(rawName)}`;
      if (processedRadioGroups.has(groupKey)) {
        continue;
      }
      processedRadioGroups.add(groupKey);
      const groupMembers = allControls.filter(
        (candidate): candidate is HTMLInputElement =>
          candidate instanceof HTMLInputElement &&
          candidate.type.toLowerCase() === 'radio' &&
          candidate.name === rawName &&
          candidate.closest('form') === enclosingForm &&
          !isHiddenOrInert(candidate, doc) &&
          !isDisabledControl(candidate)
      );
      radioGroupChecked = groupMembers.some((m) => m.checked);
    }

    // Build evidence & accessible label with uncertainty tracking.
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
        evidence.push({ text: lbl, source: 'label', ruleSource: 'site-provided' });
      });
      if (explicitLabels.length > 1) {
        labelUncertain = true;
        uncertaintyNotes.push('Multiple conflicting <label> elements point to this field.');
      }
    }

    if (kind === 'radio' && legend) {
      label = legend;
      evidence.unshift({ text: legend, source: 'fieldset-legend', ruleSource: 'site-provided' });
    } else if (legend) {
      evidence.push({ text: legend, source: 'fieldset-legend', ruleSource: 'site-provided' });
    }

    const describedBy = getTextFromIdList(doc, el.getAttribute('aria-describedby'));
    if (describedBy) {
      evidence.push({ text: describedBy, source: 'aria-describedby', ruleSource: 'site-provided' });
    }

    const inlineHint = findInlineHint(el);
    if (inlineHint && inlineHint !== describedBy) {
      evidence.push({ text: inlineHint, source: 'inline-hint', ruleSource: 'inferred' });
    }

    const placeholder = sanitizeUntrustedText(el.getAttribute('placeholder'), 120);
    if (!label && placeholder) {
      label = placeholder;
      labelUncertain = true;
      uncertaintyNotes.push('No formal label found; using placeholder text (may disappear while typing).');
      evidence.push({ text: placeholder, source: 'placeholder', ruleSource: 'inferred' });
    }

    if (!label) {
      label = `Unlabeled ${kind} field`;
      labelUncertain = true;
      uncertaintyNotes.push('No accessible label found. Check the site instructions carefully.');
      evidence.push({ text: 'No label detected in DOM', source: 'none', ruleSource: 'inferred' });
    }

    if (rawId && duplicateIds.has(rawId)) {
      labelUncertain = true;
      uncertaintyNotes.push('Duplicate HTML id detected on this page; label association may be unreliable.');
    }

    if (kind === 'unknown') {
      labelUncertain = true;
      uncertaintyNotes.push('Unrecognized input type; check expected format on the site.');
    }

    // Check for conflicting required cues (e.g. label says "optional" while input has required).
    const combinedCueText = `${label} ${describedBy} ${inlineHint}`;
    const hasNativeReq = el.required || el.hasAttribute('required') || el.getAttribute('aria-required') === 'true';
    if (hasNativeReq && /\boptional\b|वैकल्पिक|ऐच्छिक/i.test(combinedCueText)) {
      uncertaintyNotes.push('Conflicting cues: field is marked required by HTML, but visible text says optional.');
    }

    const untrustedFlag = containsUntrustedInstructionPattern(
      [label, describedBy, inlineHint, legend].filter(Boolean).join(' ')
    );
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
    if (stampRuntimeKeys) {
      el.setAttribute('data-openpath-key', runtimeKey);
    }

    const constraints = buildConstraints(el, kind, label, `${describedBy} ${inlineHint}`);
    if (constraints.formatHint) {
      evidence.push({
        text: constraints.formatHint,
        source: 'constraint',
        ruleSource: constraints.requiredSource === 'site-provided' ? 'site-provided' : 'inferred',
      });
    }

    const outcome = evaluateFieldStatus(el, kind, constraints, radioGroupChecked);
    const section = legend || findNearestSectionHeading(el);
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
        : kind === 'radio' && rawName
          ? allControls.filter(
              (c) =>
                c instanceof HTMLInputElement &&
                c.type.toLowerCase() === 'radio' &&
                c.name === rawName &&
                c.closest('form') === enclosingForm
            ).length
          : undefined;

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
      uncertaintyNotes,
      kind,
      section,
      optionCount,
      constraints,
      status: outcome.status,
      statusReason: outcome.reason,
      hasValue: outcome.hasValue,
      evidence,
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

    // Also match direct field aria-controls targeting this field's own id.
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
      dependsOn: Array.from(deps),
    };
  });

  const crossOriginFrameCount = detectCrossOriginFrames(doc, pageOrigin);
  const { sessionExpiredDetected, sessionExpiredEvidence, authOrCaptchaDetected } =
    detectSessionAndAuthSignals(doc);

  const page: PageContextSignals = {
    origin: pageOrigin,
    pageTitle: sanitizePageTitle(doc.title),
    documentLang: sanitizeUntrustedText(doc.documentElement?.getAttribute('lang') || 'unknown', 16) || 'unknown',
    formFingerprint: computeFormFingerprint(pageOrigin, fingerprintTokens, Math.max(forms.length, 1)),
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
    untrustedInstructionWarnings,
  };

  const taskGraph = buildTaskGraph(resolvedFields);

  return {
    schemaVersion: OPENPATH_SCHEMA_VERSION,
    scannedAt: now().toISOString(),
    page,
    fields: resolvedFields,
    taskGraph,
    privacy,
  };
}
