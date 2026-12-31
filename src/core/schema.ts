export const OPENPATH_SCHEMA_VERSION = 'openpath.snapshot.v1' as const;
export const OPENPATH_CHECKPOINT_VERSION = 'openpath.checkpoint.v1' as const;
export const MAX_SNAPSHOT_FIELDS = 300;
export const MAX_SNAPSHOT_BYTES = 262_144;
export const MAX_EVIDENCE_PER_FIELD = 6;
export const MAX_UNCERTAINTY_PER_FIELD = 6;
export const MAX_DEPS_PER_FIELD = 10;

export type FieldStatus = 'valid' | 'missing' | 'invalid' | 'unknown';

export type RuleSource = 'site-provided' | 'inferred';

export type SupportedLocale = 'en' | 'hi' | 'mr';

export type SensitiveCategory =
  | 'password'
  | 'otp'
  | 'captcha'
  | 'payment'
  | 'identity'
  | 'banking'
  | 'demographic'
  | 'income'
  | 'disability'
  | 'certificate'
  | 'dob'
  | 'guardian'
  | 'medical'
  | 'secret'
  | 'file-upload';

export type FieldKind =
  | 'text'
  | 'email'
  | 'tel'
  | 'url'
  | 'number'
  | 'date'
  | 'time'
  | 'datetime-local'
  | 'month'
  | 'week'
  | 'textarea'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'range'
  | 'color'
  | 'search'
  | 'unknown';

export interface FieldEvidence {
  readonly text: string;
  readonly source:
    | 'label'
    | 'aria-label'
    | 'aria-labelledby'
    | 'fieldset-legend'
    | 'aria-describedby'
    | 'aria-errormessage'
    | 'inline-hint'
    | 'section-heading'
    | 'constraint'
    | 'placeholder'
    | 'title'
    | 'none';
  readonly ruleSource: RuleSource;
}

export interface FieldConstraints {
  readonly required: boolean;
  readonly requiredSource: RuleSource | 'none';
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly min?: string;
  readonly max?: string;
  readonly step?: string;
  readonly hasPattern: boolean;
  readonly inputMode?: string;
  readonly formatHint?: string;
}

export interface SafeFieldDescriptor {
  /** Stable, non-personal structural identifier (never contains raw user text or raw IDs). */
  readonly fieldId: string;
  /** Group key for radio groups. */
  readonly groupKey?: string;
  /** Index within the enclosing form (0-based). */
  readonly formIndex: number;
  /** DOM visual/source order index (0-based). */
  readonly order: number;
  /** Accessible name derived from label / aria / legend with personal-pattern redaction. */
  readonly label: string;
  /** True when the field has no reliable label or conflicting labels. */
  readonly labelUncertain: boolean;
  /** Explicit human-readable uncertainty notes when metadata is missing or conflicting. */
  readonly uncertaintyNotes: readonly string[];
  /** Normalized control type. */
  readonly kind: FieldKind;
  /** Safe group heading (e.g. fieldset legend or nearest heading). */
  readonly section: string;
  /** Number of visible non-placeholder choices (never selected value text). */
  readonly optionCount?: number;
  /** Required/format constraints with provenance. */
  readonly constraints: FieldConstraints;
  /** Current verification state. Never includes raw typed values. */
  readonly status: FieldStatus;
  /** Non-value explanation of current status (e.g. "Required field is empty"). */
  readonly statusReason: string;
  /** True if a visible field-scoped site error message was detected. */
  readonly hasVisibleSiteError?: boolean;
  /** Whether the user has entered any value (boolean only — never the value itself). */
  readonly hasValue: boolean;
  /** Evidence snippets tied to actual visible site text (sanitized & redacted). */
  readonly evidence: readonly FieldEvidence[];
  /** Detected rule provenance summary. */
  readonly ruleSource: RuleSource;
  /** Safe IDs of fields that appear to govern this field's visibility or requirement. */
  readonly dependsOn: readonly string[];
  /** Safe key for repeated rows (e.g., education entry #1, #2). */
  readonly repeatGroupKey?: string;
  /** 1-based repeat instance number when detected. */
  readonly repeatIndex?: number;
  /** Ephemeral runtime selector token stamped only during live session. */
  readonly runtimeKey: string;
  /** Warning if site text contains untrusted instruction-like patterns. */
  readonly untrustedInstructionFlag: boolean;
}

export interface UnsupportedWidgetSummary {
  readonly contenteditable: number;
  readonly ariaTextbox: number;
  readonly ariaCombobox: number;
  readonly ariaCheckbox: number;
  readonly ariaRadio: number;
}

export interface PrivacySummary {
  readonly valuesCaptured: false;
  readonly excludedHiddenCount: number;
  readonly excludedDisabledCount: number;
  readonly excludedSensitiveCount: number;
  readonly excludedByCategory: Readonly<Partial<Record<SensitiveCategory, number>>>;
  readonly crossOriginFrameCount: number;
  readonly sameOriginFrameCount?: number;
  readonly shadowRootCount?: number;
  readonly unsupportedWidgetCount?: number;
  readonly unsupportedWidgets?: UnsupportedWidgetSummary;
  readonly redactedPatternCount?: number;
  readonly untrustedInstructionWarnings: number;
}

export interface PageContextSignals {
  /** Origin only (scheme + host + port). Never contains path, query, hash, or credentials. */
  readonly origin: string;
  /** Sanitized, redacted document title (max 120 chars, no query params). */
  readonly pageTitle: string;
  /** Detected HTML lang attribute (normalized short code). */
  readonly documentLang: string;
  /** Non-reversible structural fingerprint (no values, no HTML, no URL query). */
  readonly formFingerprint: string;
  /** Ephemeral per-document token to prevent cross-navigation stale updates. */
  readonly documentToken?: string;
  /** Number of visible forms scanned. */
  readonly formCount: number;
  /** True if visible text signals an expired/timed-out session. */
  readonly sessionExpiredDetected: boolean;
  /** Visible session warning snippet (sanitized & redacted). */
  readonly sessionExpiredEvidence?: string;
  /** True if CAPTCHA / login challenge UI appears present. */
  readonly authOrCaptchaDetected: boolean;
  /** True if there are cross-origin iframes that OpenPath cannot inspect. */
  readonly hasCrossOriginFrames: boolean;
  /** True if a submit control exists (OpenPath never clicks it). */
  readonly hasSubmitControl: boolean;
}

export interface TaskStep {
  readonly stepId: string;
  readonly title: string;
  readonly order: number;
  readonly formIndex: number;
  readonly fieldIds: readonly string[];
  readonly requiredCount: number;
  readonly completedRequiredCount: number;
  readonly missingRequiredCount: number;
  readonly invalidCount: number;
  readonly unknownCount: number;
  readonly blockingCount: number;
  readonly isRepeatedGroup: boolean;
  readonly ruleSource: RuleSource;
  readonly evidenceSummary: readonly string[];
}

export interface TaskGraphCounts {
  readonly totalFields: number;
  readonly requiredFields: number;
  readonly optionalFields: number;
  readonly completedRequired: number;
  readonly missingRequired: number;
  readonly invalidFields: number;
  readonly invalidRequiredFields: number;
  readonly unknownRequiredFields: number;
  readonly blockingFields: number;
  readonly unknownFields: number;
  readonly validFields: number;
}

export interface TaskGraph {
  readonly steps: readonly TaskStep[];
  readonly counts: TaskGraphCounts;
  readonly nextRequiredFieldId: string | null;
  readonly firstInvalidFieldId: string | null;
  readonly orderedFieldIds: readonly string[];
  readonly dependencyEdges: readonly { readonly from: string; readonly to: string; readonly source: RuleSource }[];
  readonly manualReviewSections: readonly string[];
  readonly allVisibleRequiredComplete: boolean;
}

export interface OpenPathSnapshot {
  readonly schemaVersion: typeof OPENPATH_SCHEMA_VERSION;
  readonly scannedAt: string;
  readonly page: PageContextSignals;
  readonly fields: readonly SafeFieldDescriptor[];
  readonly taskGraph: TaskGraph;
  readonly privacy: PrivacySummary;
}

export interface CheckpointRecord {
  readonly schemaVersion: typeof OPENPATH_CHECKPOINT_VERSION;
  readonly origin: string;
  readonly formFingerprint: string;
  readonly completedFieldIds: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly expiresAt: string;
}

export interface CheckpointSettings {
  readonly optInEnabled: boolean;
  readonly ttlHours: number;
}

export interface GlossaryEntry {
  readonly id: string;
  readonly matchTerms: readonly string[];
  readonly term: Readonly<Record<SupportedLocale, string>>;
  readonly plainDefinition: Readonly<Record<SupportedLocale, string>>;
  readonly exampleNote: Readonly<Record<SupportedLocale, string>>;
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isFiniteNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const VALID_FIELD_STATUSES = new Set<string>(['valid', 'missing', 'invalid', 'unknown']);
const VALID_RULE_SOURCES = new Set<string>(['site-provided', 'inferred']);
const VALID_LOCALES = new Set<string>(['en', 'hi', 'mr']);
const ALLOWED_SNAPSHOT_KEYS = new Set([
  'schemaVersion',
  'scannedAt',
  'page',
  'fields',
  'taskGraph',
  'privacy',
]);
const FORBIDDEN_FIELD_KEYS = new Set([
  'value',
  'rawValue',
  'defaultValue',
  'files',
  'password',
  'innerHTML',
  'outerHTML',
  'rawName',
  'rawId',
]);

export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === 'string' && VALID_LOCALES.has(value);
}

export function isValidOriginString(origin: string): boolean {
  if (origin === 'null' || origin === 'file://') return true;
  if (origin.length > 255) return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.origin === origin && parsed.pathname === '/' && parsed.search === '' && parsed.hash === '';
  } catch {
    return false;
  }
}

export function validateCheckpointRecord(raw: unknown): CheckpointRecord | null {
  if (!isPlainObject(raw)) return null;
  if (raw.schemaVersion !== OPENPATH_CHECKPOINT_VERSION) return null;
  if (typeof raw.origin !== 'string' || !isValidOriginString(raw.origin)) return null;
  if (typeof raw.formFingerprint !== 'string' || !/^fp_[a-f0-9]{16}$/.test(raw.formFingerprint)) return null;
  if (!Array.isArray(raw.completedFieldIds) || raw.completedFieldIds.length > MAX_SNAPSHOT_FIELDS) return null;
  for (const id of raw.completedFieldIds) {
    if (typeof id !== 'string' || id.length === 0 || id.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(id)) {
      return null;
    }
  }
  if (typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) return null;
  if (typeof raw.updatedAt !== 'string' || Number.isNaN(Date.parse(raw.updatedAt))) return null;
  if (typeof raw.expiresAt !== 'string' || Number.isNaN(Date.parse(raw.expiresAt))) return null;

  // Reject any unexpected keys that might carry form values, labels, URLs, or HTML.
  const allowedKeys = new Set([
    'schemaVersion',
    'origin',
    'formFingerprint',
    'completedFieldIds',
    'createdAt',
    'updatedAt',
    'expiresAt',
  ]);
  for (const key of Object.keys(raw)) {
    if (!allowedKeys.has(key)) return null;
  }

  return {
    schemaVersion: OPENPATH_CHECKPOINT_VERSION,
    origin: raw.origin,
    formFingerprint: raw.formFingerprint,
    completedFieldIds: [...raw.completedFieldIds] as string[],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    expiresAt: raw.expiresAt,
  };
}

export function validateOpenPathSnapshot(raw: unknown): OpenPathSnapshot | null {
  if (!isPlainObject(raw)) return null;
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_SNAPSHOT_KEYS.has(key)) return null;
  }
  if (raw.schemaVersion !== OPENPATH_SCHEMA_VERSION) return null;
  if (typeof raw.scannedAt !== 'string' || Number.isNaN(Date.parse(raw.scannedAt))) return null;
  if (!isPlainObject(raw.page) || !isPlainObject(raw.privacy) || !isPlainObject(raw.taskGraph)) return null;
  if (raw.privacy.valuesCaptured !== false) return null;
  if (!isFiniteNonNegInt(raw.privacy.excludedHiddenCount)) return null;
  if (!isFiniteNonNegInt(raw.privacy.excludedDisabledCount)) return null;
  if (!isFiniteNonNegInt(raw.privacy.excludedSensitiveCount)) return null;
  if (!isFiniteNonNegInt(raw.privacy.crossOriginFrameCount)) return null;
  if (!isFiniteNonNegInt(raw.privacy.untrustedInstructionWarnings)) return null;
  if (typeof raw.page.origin !== 'string' || !isValidOriginString(raw.page.origin)) return null;
  if (typeof raw.page.formFingerprint !== 'string' || !/^fp_[a-f0-9]{16}$/.test(raw.page.formFingerprint)) {
    return null;
  }
  if (raw.page.documentToken !== undefined && (typeof raw.page.documentToken !== 'string' || !/^doc-[a-f0-9]{12}$/.test(raw.page.documentToken))) {
    return null;
  }
  if (!Array.isArray(raw.fields) || raw.fields.length > MAX_SNAPSHOT_FIELDS) return null;

  try {
    if (JSON.stringify(raw).length > MAX_SNAPSHOT_BYTES) return null;
  } catch {
    return null;
  }

  for (const field of raw.fields) {
    if (!isPlainObject(field)) return null;
    for (const forbidden of FORBIDDEN_FIELD_KEYS) {
      if (forbidden in field) return null;
    }
    if (!isNonEmptyString(field.fieldId) || field.fieldId.length > 64) return null;
    if (!isNonEmptyString(field.runtimeKey) || !/^op-\d+-[a-f0-9]{8}$/.test(field.runtimeKey)) return null;
    if (typeof field.label !== 'string' || field.label.length > 280) return null;
    if (typeof field.status !== 'string' || !VALID_FIELD_STATUSES.has(field.status)) return null;
    if (typeof field.ruleSource !== 'string' || !VALID_RULE_SOURCES.has(field.ruleSource)) return null;
    if (typeof field.hasValue !== 'boolean') return null;
    if (!Array.isArray(field.evidence) || field.evidence.length > MAX_EVIDENCE_PER_FIELD) return null;
    if (!Array.isArray(field.uncertaintyNotes) || field.uncertaintyNotes.length > MAX_UNCERTAINTY_PER_FIELD) return null;
    if (!Array.isArray(field.dependsOn) || field.dependsOn.length > MAX_DEPS_PER_FIELD) return null;
  }

  if (!Array.isArray(raw.taskGraph.steps) || !isPlainObject(raw.taskGraph.counts)) return null;

  return raw as unknown as OpenPathSnapshot;
}
