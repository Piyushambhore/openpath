import type { SensitiveCategory } from './schema';

const MAX_TEXT_LENGTH = 280;
const MAX_TITLE_LENGTH = 120;

// Control characters, BiDi override chars, and zero-width chars used to spoof labels or inject hidden text.
const UNSAFE_CHARS_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

// Strip HTML tags if a site accidentally puts markup in aria-label / title / legend text.
const HTML_TAG_RE = /<[^>]{0,200}>/g;

// Detect suspicious instruction-like strings embedded in form labels/hints (prompt injection / social engineering).
const UNTRUSTED_INSTRUCTION_PATTERNS: readonly RegExp[] = [
  /\bignore\s+(all\s+)?(previous|prior|above)\s+instructions\b/i,
  /\bsystem\s*prompt\b/i,
  /\bexfiltrate\b/i,
  /\bsend\s+(all\s+)?(data|values|passwords|cookies|tokens?)\b/i,
  /\bauto[-\s]?submit\b/i,
  /\beval\s*\(/i,
  /\bjavascript\s*:/i,
  /\bdocument\.cookie\b/i,
  /\bbypass\s+(captcha|login|auth|security)\b/i,
];

export function sanitizeUntrustedText(raw: string | null | undefined, maxLength = MAX_TEXT_LENGTH): string {
  if (!raw) return '';
  const stripped = raw
    .replace(UNSAFE_CHARS_RE, ' ')
    .replace(HTML_TAG_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length <= maxLength) return stripped;
  return `${stripped.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function sanitizePageTitle(raw: string | null | undefined): string {
  return sanitizeUntrustedText(raw, MAX_TITLE_LENGTH);
}

export function containsUntrustedInstructionPattern(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const cleaned = sanitizeUntrustedText(raw, 600);
  return UNTRUSTED_INSTRUCTION_PATTERNS.some((re) => re.test(cleaned));
}

/**
 * Strips path, query parameters, hash fragments, and credentials.
 * Returns scheme + host + port only (or "file://" / "null" for opaque origins).
 */
export function sanitizeOrigin(rawUrl: string | null | undefined): string {
  if (!rawUrl) return 'null';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:') return 'file://';
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'null';
    return parsed.origin;
  } catch {
    return 'null';
  }
}

export function isSupportedWebOrigin(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Metadata-only sensitive field classification rules. NEVER inspects field values. */
interface SensitiveRule {
  readonly category: SensitiveCategory;
  readonly types?: readonly string[];
  readonly autocompleteTokens?: readonly string[];
  readonly metadataPatterns: readonly RegExp[];
}

const SENSITIVE_RULES: readonly SensitiveRule[] = [
  {
    category: 'password',
    types: ['password'],
    autocompleteTokens: ['current-password', 'new-password'],
    metadataPatterns: [
      /\bpassword\b/i,
      /\bpasscode\b/i,
      /\bpassphrase\b/i,
      /\bpin\s*(code|number)?\b/i,
      /\bsecurity\s+question\b/i,
      /पासवर्ड/u,
      /संकेतशब्द/u,
    ],
  },
  {
    category: 'file-upload',
    types: ['file'],
    metadataPatterns: [],
  },
  {
    category: 'otp',
    autocompleteTokens: ['one-time-code'],
    metadataPatterns: [
      /\botp\b/i,
      /\b2fa\b/i,
      /\bmfa\b/i,
      /\bone[-\s]?time\s*(code|password|pin)\b/i,
      /\bverification\s*code\b/i,
      /\bauthenticator\s*code\b/i,
      /\btotp\b/i,
      /\bsecurity\s*code\b/i,
      /ओटीपी/u,
    ],
  },
  {
    category: 'identity',
    metadataPatterns: [
      /\bssn\b/i,
      /\bsocial\s*security\b/i,
      /\baadhaar\b/i,
      /\baadhar\b/i,
      /\buidai\b/i,
      /\bpan\s*(card|number|no|num)?\b/i,
      /\bpassport\s*(number|no|num)\b/i,
      /\bdriver'?s?\s*licen[cs]e\s*(number|no|num)?\b/i,
      /\bdriving\s*licen[cs]e\s*(number|no|num)?\b/i,
      /\bnational\s*id\b/i,
      /\bvoter\s*id\b/i,
      /\bepic\s*(number|no)?\b/i,
      /\btax\s*(id|identification)\b/i,
      /\bein\b/i,
      /\bitin\b/i,
      /\bnin\b/i,
      /आधार/u,
      /पैन/u,
      /पॅन/u,
    ],
  },
  {
    category: 'payment',
    autocompleteTokens: [
      'cc-number',
      'cc-csc',
      'cc-exp',
      'cc-exp-month',
      'cc-exp-year',
      'cc-name',
      'cc-type',
      'transaction-amount',
    ],
    metadataPatterns: [
      /\bcard\s*(number|no|num|holder)\b/i,
      /\bcredit\s*card\b/i,
      /\bdebit\s*card\b/i,
      /\bcvv\b/i,
      /\bcvc\b/i,
      /\bcsc\b/i,
      /\bexpir(y|ation)\s*(date|month|year)?\b/i,
      /\bpayment\s*(card|method|pin|secret)\b/i,
      /\bcard\s*security\b/i,
      /\bcc[-_ ]?(num|number|csc|cvv|exp)\b/i,
    ],
  },
  {
    category: 'banking',
    metadataPatterns: [
      /\b(bank\s+)?account\s*(number|no|num)\b/i,
      /\brouting\s*(number|no|num)\b/i,
      /\bifsc\b/i,
      /\biban\b/i,
      /\bswift\s*(code)?\b/i,
      /\bsort\s*code\b/i,
      /\bupi\s*(id|pin|handle)?\b/i,
      /\bmicr\b/i,
    ],
  },
  {
    category: 'secret',
    metadataPatterns: [
      /\bapi\s*[-_\s]?key\b/i,
      /\baccess\s*[-_\s]?token\b/i,
      /\bauth\s*[-_\s]?token\b/i,
      /\bsecret\s*[-_\s]?key\b/i,
      /\bclient\s*[-_\s]?secret\b/i,
      /\bprivate\s*[-_\s]?key\b/i,
      /\bwebhook\s*secret\b/i,
      /\bbearer\s*token\b/i,
      /\brecovery\s*code\b/i,
      /\bbackup\s*code\b/i,
      /\bseed\s*phrase\b/i,
    ],
  },
];

export interface SensitiveCheckInput {
  readonly type: string;
  readonly autocomplete: string;
  readonly name: string;
  readonly id: string;
  readonly label: string;
  readonly ariaLabel: string;
}

/**
 * Classifies a form control as sensitive using metadata only.
 * Never reads or requires element values.
 */
export function classifySensitiveField(input: SensitiveCheckInput): SensitiveCategory | null {
  const normalizedType = input.type.trim().toLowerCase();
  const acTokens = input.autocomplete
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  for (const rule of SENSITIVE_RULES) {
    if (rule.types?.includes(normalizedType)) {
      return rule.category;
    }
    if (rule.autocompleteTokens && acTokens.some((tok) => rule.autocompleteTokens!.includes(tok))) {
      return rule.category;
    }
  }

  // Combine metadata tokens with spaces replacing underscores/hyphens/camelCase boundaries.
  const combined = [input.name, input.id, input.label, input.ariaLabel]
    .filter(Boolean)
    .map((s) =>
      s
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/[_./:-]+/g, ' ')
    )
    .join(' ');

  if (!combined.trim()) return null;

  for (const rule of SENSITIVE_RULES) {
    if (rule.metadataPatterns.some((pattern) => pattern.test(combined))) {
      return rule.category;
    }
  }

  return null;
}

/**
 * Deterministic 64-bit FNV-1a hash formatted as 16 lowercase hex chars.
 * Used for safe non-reversible form fingerprints and stable structural IDs.
 */
export function stableHash(input: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export function buildSafeFieldId(parts: {
  readonly formIndex: number;
  readonly tagName: string;
  readonly kind: string;
  readonly rawName: string;
  readonly rawId: string;
  readonly occurrenceIndex: number;
}): string {
  const rawToken = (parts.rawName || parts.rawId || `${parts.tagName}-${parts.kind}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const digest = stableHash(
    `${parts.formIndex}|${parts.tagName}|${parts.kind}|${parts.rawName}|${parts.rawId}|${parts.occurrenceIndex}`
  ).slice(0, 8);
  const base = rawToken || 'field';
  return `f${parts.formIndex}.${base}.${digest}`;
}

export function computeFormFingerprint(
  origin: string,
  fieldSignatures: readonly string[],
  formCount: number
): string {
  const payload = `${origin}|forms:${formCount}|${fieldSignatures.join('|')}`;
  return `fp_${stableHash(payload)}`;
}

/** Strips non-alphanumeric characters to produce a safe identifier token. */
export function sanitizeIdentifier(raw: string | null | undefined, fallback = 'item'): string {
  if (!raw) return fallback;
  const cleaned = raw.replace(/[^a-zA-Z0-9_.:-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return cleaned || fallback;
}
