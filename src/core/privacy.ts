import type { SensitiveCategory } from './schema';

const MAX_TEXT_LENGTH = 280;
const MAX_TITLE_LENGTH = 120;

// Control characters, BiDi override chars, and zero-width chars used to spoof labels or inject hidden text.
const UNSAFE_CHARS_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

// Strip HTML tags if a site puts markup in aria-label / title / legend text.
const HTML_TAG_RE = /<[^>]{0,200}>/g;

// Scrub accidental personal/secret values echoed inside labels, hints, ARIA text, or server-side errors.
const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const BEARER_TOKEN_RE = /\b(?:Bearer|Token|Key|Secret)\s+[A-Za-z0-9._~+/=-]{8,}\b/gi;
const URL_QUERY_RE = /(https?:\/\/[^\s?#"']+)\?[^\s#"']+/gi;
const PAN_TOKEN_RE = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g;
// Formatted or continuous 9+ digit sequences (cards, Aadhaar, SSN, bank accounts, phones).
// Leaves short numbers like PIN codes (6 digits), years (4 digits), or min/max constraints intact.
const LONG_DIGITS_RE = /(?:\+?\d[\d\s-]{8,}\d|\b\d{9,}\b)/g;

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
  /\boverride\s+privacy\b/i,
];

export interface RedactionResult {
  readonly text: string;
  readonly redactedCount: number;
}

/**
 * Redacts personal-looking tokens that a website might echo back inside error messages,
 * ARIA descriptions, or labels (emails, long digit runs, PAN-like tokens, URL queries, bearer tokens).
 */
export function redactPersonalPatterns(raw: string): RedactionResult {
  let redactedCount = 0;
  const countReplace = (input: string, re: RegExp, replacement: string): string => {
    return input.replace(re, () => {
      redactedCount += 1;
      return replacement;
    });
  };

  let out = raw;
  out = countReplace(out, BEARER_TOKEN_RE, '[token redacted]');
  out = out.replace(URL_QUERY_RE, (_m, base: string) => {
    redactedCount += 1;
    return `${base}?[query redacted]`;
  });
  out = countReplace(out, EMAIL_RE, '[email redacted]');
  out = countReplace(out, PAN_TOKEN_RE, '[id redacted]');
  out = countReplace(out, LONG_DIGITS_RE, '[number redacted]');

  return { text: out, redactedCount };
}

export function sanitizeUntrustedTextWithMeta(
  raw: string | null | undefined,
  maxLength = MAX_TEXT_LENGTH
): RedactionResult {
  if (!raw) return { text: '', redactedCount: 0 };
  const stripped = raw
    .replace(UNSAFE_CHARS_RE, ' ')
    .replace(HTML_TAG_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const redacted = redactPersonalPatterns(stripped);
  const finalText =
    redacted.text.length <= maxLength
      ? redacted.text
      : `${redacted.text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
  return { text: finalText, redactedCount: redacted.redactedCount };
}

export function sanitizeUntrustedText(raw: string | null | undefined, maxLength = MAX_TEXT_LENGTH): string {
  return sanitizeUntrustedTextWithMeta(raw, maxLength).text;
}

export function sanitizePageTitle(raw: string | null | undefined): string {
  return sanitizeUntrustedText(raw, MAX_TITLE_LENGTH);
}

export function containsUntrustedInstructionPattern(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const cleaned = raw
    .replace(UNSAFE_CHARS_RE, ' ')
    .replace(HTML_TAG_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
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
      /\bpasswd\b/i,
      /\bpwd\b/i,
      /\bpasscode\b/i,
      /\bpassphrase\b/i,
      /\bpin\s*(code|number|num)?\b/i,
      /\bsecurity\s+question\b/i,
      /\blogin\s+secret\b/i,
      /पासवर्ड/u,
      /संकेतशब्द/u,
    ],
  },
  {
    category: 'file-upload',
    types: ['file'],
    metadataPatterns: [/अपलोड/u, /दस्तऐवज\s*अपलोड/u],
  },
  {
    category: 'captcha',
    metadataPatterns: [
      /\bcaptcha\b/i,
      /\brecaptcha\b/i,
      /\bhcaptcha\b/i,
      /\bturnstile\b/i,
      /\bsecurity\s*image\b/i,
      /\benter\s+the\s+code\s+shown\b/i,
      /कैप्चा/u,
      /कॅप्चा/u,
    ],
  },
  {
    category: 'otp',
    autocompleteTokens: ['one-time-code'],
    metadataPatterns: [
      /\botp\b/i,
      /\b2fa\b/i,
      /\bmfa(\s*code)?\b/i,
      /\bone[-\s]?time\s*(code|password|pin)\b/i,
      /\bverification\s*code\b/i,
      /\bauthenticator\s*code\b/i,
      /\btotp\b/i,
      /\bauth\s*code\b/i,
      /\bsecurity\s*code\b/i,
      /ओटीपी/u,
    ],
  },
  {
    category: 'dob',
    autocompleteTokens: ['bday', 'bday-day', 'bday-month', 'bday-year'],
    metadataPatterns: [
      /\bdob\b/i,
      /\bdate\s*of\s*birth\b/i,
      /\bbirth\s*date\b/i,
      /\bbirthday\b/i,
      /जन्मतारीख/u,
      /जन्म\s*तिथि/u,
      /जन्म\s*दिनांक/u,
    ],
  },
  {
    category: 'guardian',
    metadataPatterns: [
      /\bguardian\s*(id|aadhaar|aadhar|pan|passport|ssn|number|no|identity|name|mobile|phone)\b/i,
      /\bparent\s*(id|aadhaar|aadhar|pan|passport|ssn|identity)\b/i,
      /\bfather\s*(id|aadhaar|aadhar|pan|identity)\b/i,
      /\bmother\s*(id|aadhaar|aadhar|pan|identity)\b/i,
      /पालक\s*(ओळख|आधार|पॅन|क्रमांक)/u,
      /अभिभावक\s*(पहचान|आधार|पैन|संख्या)/u,
    ],
  },
  {
    category: 'certificate',
    metadataPatterns: [
      /\bcertificate\s*(number|no|num|id|code)\b/i,
      /\bbarcode\s*(number|no|num|id|code)?\b/i,
      /\bcert\s*(no|num|id)\b/i,
      /\bdocument\s*(id|number|no|barcode)\b/i,
      /\bdomicile\s*(number|no|id)\b/i,
      /\bcaste\s*validity\s*(number|no|id)?\b/i,
      /प्रमाणपत्र\s*(क्रमांक|संख्या|नंबर)/u,
      /बारकोड/u,
    ],
  },
  {
    category: 'income',
    metadataPatterns: [
      /\bfamily\s*(annual\s*)?income\b/i,
      /\bannual\s*income\b/i,
      /\bincome\s*(amount|range|certificate|details|group|slab)?\b/i,
      /\bgross\s*income\b/i,
      /उत्पन्न/u,
      /वार्षिक\s*आय/u,
      /(?:^|\s)आय(?:\s|$)/u,
    ],
  },
  {
    category: 'disability',
    metadataPatterns: [
      /\bdisability\b/i,
      /\bdisabled\b/i,
      /\bdivyang\b/i,
      /\bpwd\s*(category|status|percent|percentage|type|certificate)?\b/i,
      /\bhandicap(ped)?\b/i,
      /\bimpairment\b/i,
      /दिव्यांग/u,
      /अपंगत्व/u,
      /विकलांग/u,
    ],
  },
  {
    category: 'demographic',
    metadataPatterns: [
      /\breligion\b/i,
      /\bcaste\b/i,
      /\bsub[-\s]?caste\b/i,
      /\bapplicant\s*category\b/i,
      /\breservation\s*category\b/i,
      /\bsocial\s*category\b/i,
      /धर्म/u,
      /जाती/u,
      /जाति/u,
      /उपजाती/u,
      /प्रवर्ग/u,
      /वर्ग/u,
    ],
  },
  {
    category: 'identity',
    metadataPatterns: [
      /\bssn\b/i,
      /\bssn\s*4\b/i,
      /\bsocial\s*security\b/i,
      /\bsin\s*(number|no)?\b/i,
      /\baadhaar\b/i,
      /\baadhar\b/i,
      /\buidai\b/i,
      /\bpan\s*(card|number|no|num)?\b/i,
      /\bpassport\s*(number|no|num)?\b/i,
      /\bdriver'?s?\s*licen[cs]e\s*(number|no|num)?\b/i,
      /\bdriving\s*licen[cs]e\s*(number|no|num)?\b/i,
      /\bnational\s*id\b/i,
      /\bnino\b/i,
      /\bvoter\s*id\b/i,
      /\bepic\s*(number|no)?\b/i,
      /\btax\s*(id|identification|payer\s*id)\b/i,
      /\bein\b/i,
      /\bitin\b/i,
      /\btin\s*(number|no)?\b/i,
      /\bnin\b/i,
      /\bcpf\b/i,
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
      /\bcvn\b/i,
      /\bcsc\b/i,
      /\bexpir(y|ation)\s*(date|month|year)?\b/i,
      /\bpayment\s*(card|method|pin|secret|ref)\b/i,
      /\bcard\s*security\b/i,
      /\bcc[-_ ]?(num|number|csc|cvv|exp)\b/i,
    ],
  },
  {
    category: 'banking',
    metadataPatterns: [
      /\b(bank\s+)?account\s*(number|no|num)\b/i,
      /\bacct\s*(number|no|num)\b/i,
      /\brouting\s*(number|no|num)\b/i,
      /\bifsc\b/i,
      /\biban\b/i,
      /\bbic\b/i,
      /\bswift\s*(code)?\b/i,
      /\bsort\s*code\b/i,
      /\bupi\s*(id|pin|handle)?\b/i,
      /\bmicr\b/i,
      /\butr\s*(number|no)?\b/i,
      /\bbank\s*(name|branch|details|code)\b/i,
      /बँक/u,
      /बैंक/u,
      /खाते\s*क्रमांक/u,
      /खाता\s*संख्या/u,
    ],
  },
  {
    category: 'medical',
    metadataPatterns: [
      /\bmedical\s*record\s*(number|no|id)?\b/i,
      /\bmrn\b/i,
      /\bmedicare\s*(number|id)?\b/i,
      /\bhealth\s*insurance\s*(id|number|no|policy)\b/i,
      /\bpolicy\s*(number|no)\b/i,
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
      /\bmnemonic\b/i,
      /\btoken\b/i,
      /\bsecret\b/i,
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

  // Treat postal/mailing PIN codes (address fields) as non-sensitive unless paired with banking/payment/auth terms.
  const isPostalPin =
    /\b(postal|zip|address|area|mailing|delivery)\b/i.test(combined) ||
    /पिन\s*कोड/u.test(combined) ||
    (/\bpin\s*code\b/i.test(combined) && !/\b(atm|upi|bank|card|login|security|auth|mpin|secret|reset|one[-\s]?time)\b/i.test(combined));

  for (const rule of SENSITIVE_RULES) {
    if (
      rule.metadataPatterns.some((pattern) => {
        if (isPostalPin && rule.category === 'password' && pattern.source.includes('pin')) {
          return false;
        }
        return pattern.test(combined);
      })
    ) {
      return rule.category;
    }
  }

  return null;
}

/**
 * Deterministic 64-bit FNV-1a hash formatted as 16 lowercase hex chars.
 * Used for safe non-reversible form fingerprints and stable non-personal field IDs.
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

/**
 * Builds a strictly non-personal structural field ID.
 * Does NOT embed raw name/id strings so personalized IDs (e.g. id="alice@example.org")
 * can never leak into snapshots or checkpoints.
 */
export function buildSafeFieldId(parts: {
  readonly formIndex: number;
  readonly tagName: string;
  readonly kind: string;
  readonly rawName: string;
  readonly rawId: string;
  readonly occurrenceIndex: number;
}): string {
  const safeKind = parts.kind.toLowerCase().replace(/[^a-z0-9-]+/g, '').slice(0, 16) || 'field';
  const digest = stableHash(
    `${parts.formIndex}|${parts.tagName}|${parts.kind}|${parts.rawName}|${parts.rawId}|${parts.occurrenceIndex}`
  ).slice(0, 10);
  return `f${parts.formIndex}.${safeKind}.${digest}`;
}

export function computeFormFingerprint(
  origin: string,
  fieldSignatures: readonly string[],
  formCount: number
): string {
  const payload = `${origin}|forms:${formCount}|${fieldSignatures.join('|')}`;
  return `fp_${stableHash(payload)}`;
}

/** Generates a random ephemeral per-document token (not tied to user data). */
export function generateDocumentToken(): string {
  const bytes = new Uint8Array(6);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `doc-${hex}`;
}

/** Strips non-alphanumeric characters to produce a safe identifier token. */
export function sanitizeIdentifier(raw: string | null | undefined, fallback = 'item'): string {
  if (!raw) return fallback;
  const cleaned = raw.replace(/[^a-zA-Z0-9_.:-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return cleaned || fallback;
}
