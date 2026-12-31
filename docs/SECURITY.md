# OpenPath Security & Privacy Model (v0.1)

## Minimal Permissions

OpenPath v0.1 requests only:
- `activeTab` — access strictly to the current tab after a user gesture.
- `scripting` — inject `openpath-content.js` on user-triggered scan (`allFrames: false`).
- `storage` — local preferences and optional opt-in checkpoints (`chrome.storage.local`).
- `sidePanel` (Chrome/Edge) — accessible companion panel.

Explicitly **not** requested:
- `<all_urls>` or broad `host_permissions`
- `history`, `cookies`, `tabs`, `webRequest`, `clipboardRead`
- Remote scripts or network APIs

## Sensitive Field Deny Rules

Before inspecting any control's completion state (`.value` or `.checked`), `classifySensitiveField()` checks metadata only (`type`, `autocomplete`, `name`, `id`, `label`, `aria-label`, `legend`) across English and Devanagari keywords:

- **password:** `type="password"`, `current-password`/`new-password`, password/passcode/PIN/पासवर्ड/संकेतशब्द
- **file-upload:** `type="file"`
- **otp:** `one-time-code`, OTP/2FA/MFA/TOTP/verification code/ओटीपी
- **payment:** `cc-*`, card number, credit/debit card, CVV/CVC/CSC, expiry date
- **banking:** account number, routing number, IFSC, IBAN, SWIFT, UPI, MICR
- **identity:** SSN, social security, Aadhaar/UIDAI, PAN, passport, driver's license, voter ID, tax ID, आधार/पैन/पॅन
- **secret:** API key, access/auth/bearer token, client secret, private key, recovery/backup code, seed phrase

Hidden (`type="hidden"`, `hidden`, `inert`, `aria-hidden="true"`, `display:none`, `visibility:hidden`) and disabled fields are skipped before reading any state.

## Untrusted Website Content

- All website text is sanitized (control chars, BiDi override chars, zero-width chars, and embedded HTML tags removed; length capped).
- Labels, hints, and alerts are rendered strictly as plain React text nodes (no `dangerouslySetInnerHTML`, no `eval`, no `Function`).
- Instruction-like strings (e.g., prompt-injection attempts referencing `ignore previous instructions`, `exfiltrate`, `auto-submit`, `document.cookie`, `bypass captcha`) set `untrustedInstructionFlag: true` and trigger a visible warning banner.

## Message Sender & Origin Guards

- Background commands accept senders only when `sender.id === chrome.runtime.id`, `!sender.tab`, and `sender.url` begins with `chrome.runtime.getURL('')`.
- Content snapshots are accepted only from top-level frame (`frameId === 0`), matching extension ID, matching sender URL origin, and passing `validateOpenPathSnapshot()`.
- Snapshots carrying forbidden keys (`value`, `rawValue`, `files`, `password`) or `privacy.valuesCaptured !== false` are rejected outright.
- Highlight commands validate `runtimeKey` strictly against `/^op-\d+-[a-f0-9]{8}$/`.

## Opt-In Checkpoint Privacy

- Disabled by default.
- Allowed keys only: `schemaVersion`, `origin` (scheme+host+port, no path/query/hash), `formFingerprint` (FNV-1a hash), `completedFieldIds` (structural IDs, no values), `createdAt`, `updatedAt`, `expiresAt`.
- Unexpected keys cause immediate rejection and removal from storage.
- Expired checkpoints are pruned on startup and on load.
- Resume always rescans the live page and never trusts saved state to mark missing or invalid fields complete.

## CSP & Zero Network

Extension pages use `script-src 'self'; object-src 'self'; base-uri 'self';` with zero external fonts, scripts, analytics, or network calls.
