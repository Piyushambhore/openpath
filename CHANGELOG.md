# Changelog

## 0.2.3

- Restore temporary tab access through the native Chrome and Edge toolbar action. Separate missing access, unsupported pages, injection failures and disconnected guides.
- Keep guidance tied to the panel window and top document. Stop observers on disconnect and reject stale highlights.
- Refine onboarding, progress, narrow layouts, review and English, Hindi and Marathi recovery messages.
- Bound metadata scans, avoid duplicate initial scans, group radio inputs by form and name, and load speech only on request with a verified local voice.
- Add native toolbar verification, regression coverage and manifest checks for both release archives.

## 0.2.0 (Release Candidate)

### Security & Privacy Hardening
- Bound live scans and highlight actions to `(tabId, origin, documentToken)`. Background worker clears stale side panel snapshots immediately on tab switch, navigation, tab close, or MV3 worker restart.
- Added `redactPersonalPatterns()` to scrub email addresses, PAN-like tokens, URL query strings, bearer tokens, and long digit runs (9+ digits) from extracted labels, ARIA descriptions, hints, titles, and visible server-side error snippets.
- Switched `buildSafeFieldId()` to non-personal structural hashes (`f{form}.{kind}.{digest}`) so raw IDs/names containing user identifiers never leak.
- Expanded metadata-only sensitive-field classification (`pwd`, `passwd`, `cvn`, `iban`, `bic`, `acct`, `sin`, `tin`, `nino`, `mrn`, `medicare`, `policy number`, `utr`, `token`, `secret`, `mnemonic`).
- Added strict message byte-size limit (`256 KB`), array bounds, forbidden-field-key guards, and `ACTIVE_TAB_CHANGED` validation.
- Reported unsupported custom widgets (`contenteditable`, ARIA `textbox`/`combobox`/`checkbox`/`radio`) and open shadow roots honestly without reading their contents.

### UX, Accessibility & Form Coverage
- Added calm 3-step first-run onboarding and explicit panel recovery states (`idle`, `loading`, `ready`, `stale-tab`, `permission-needed`, `unsupported-page`, `worker-restarted`, `error`).
- Distinguished **Blocking** (`missing required + invalid`), **Optional**, and **Skipped** counts clearly.
- Added field search box + status filters inside **All fields**.
- Added optional local **Read aloud** / **Stop** using browser `window.speechSynthesis` (user-initiated only, redacted text only, language fallback notice for EN/HI/MR).
- Added visible server-side validation error detection (`aria-errormessage`, `.error`, `.invalid-feedback`, `[role="alert"]`).
- Added multi-form section prefixes (`Form 1 · ...`, `Form 2 · ...`) and international date/phone format hints.
- Added Windows High Contrast (`@media (forced-colors: active)`) and responsive layout rules verified at 320 px, 420 px, and 600 px widths.

### Fixtures, Release & Store Readiness
- Added 4 synthetic fixtures (`malicious-canary.html`, `international-formats.html`, `server-errors.html`, `nested-iframes.html`) — 14 fixtures total.
- Added release packager (`scripts/package-release.mjs`) with root `manifest.json` zip verification and SHA-256 checksums, plus isolated preview launcher (`scripts/open-isolated-preview.mjs`).
- Added Microsoft Edge Add-ons store readiness docs: `PRIVACY_POLICY.md`, `STORE_LISTING.md`, `SECURITY_AUDIT_V02.md`, `INSTALL_AND_FEEDBACK.md`, and `MANUAL_VERIFICATION.md`.

## 0.1.0
- Initial local-first WXT MV3 extension, deterministic core modules, React side panel, EN/HI/MR glossary/UI, opt-in checkpoint, 10 synthetic fixtures, and reusable `skills/openpath/SKILL.md`.
