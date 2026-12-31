# OpenPath Privacy Policy (Draft for v0.2.0 Store Review)

**Effective date:** Draft — update before publishing to any browser store.  
**Project:** OpenPath (MIT-licensed, local-first browser extension).  
**Contact / Support:** `[Replace with maintainer support email or public GitHub Issues URL before publishing]`

> Note: This policy describes OpenPath specifically. It is not a Microsoft or Google privacy statement.

## 1. Summary

OpenPath is a **local-first, offline** browser assistant that helps users read and navigate complex web forms. OpenPath does **not** operate a server, does **not** use paid AI APIs, does **not** collect telemetry, and does **not** transmit data off your device.

## 2. What OpenPath Accesses (On-Device Only)

When **you** explicitly click the OpenPath toolbar icon and click **Scan current page**, OpenPath inspects the active tab's top-level document in memory to extract:

- Visible, enabled, non-sensitive form-field metadata (field type, label, fieldset legend, `aria-describedby` / hint text, required/format constraints, boolean completion status).
- Visible validation error cues, session-timeout banners, CAPTCHA/login notices, and counts of skipped/unsupported elements (hidden, disabled, sensitive, cross-origin frames, custom ARIA/`contenteditable`, open shadow roots).

Honest limit: "on-device" does **not** mean zero page access. OpenPath reads visible non-sensitive page structure locally while you use it. Personal-looking patterns (emails, PAN-like tokens, long digit runs, query strings, bearer tokens) are scrubbed from extracted snippets before display or read-aloud.

## 3. What OpenPath Never Accesses, Collects, or Shares

- Never reads or stores typed form values (only boolean `hasValue` / validation status).
- Never reads password, OTP/2FA, payment/card/CVV, banking/IFSC/IBAN, identity (Aadhaar/PAN/SSN/passport/etc.), medical-record, secret/token, or file-upload fields.
- Never collects browsing history, cookies, raw URL query parameters, or full HTML.
- Never transmits any data to third parties or external servers.
- Never executes remote scripts, auto-types, clicks submit, or makes payments.

## 4. Optional Local Storage

OpenPath stores only two types of local data in your browser's `chrome.storage.local`:

1. **Preferences:** Selected UI/glossary language (`en`, `hi`, or `mr`) and checkpoint opt-in toggle.
2. **Optional Progress Checkpoint (OFF by default):** Only if you explicitly enable it and click **Save checkpoint now**, OpenPath stores:
   - Schema version
   - Origin only (`scheme + host + port` — no path, query, or hash)
   - Non-reversible structural form fingerprint hash
   - Non-personal completed field IDs (never values or labels)
   - Creation, update, and expiry timestamps (default 24 hours; pruned automatically on expiry)

## 5. User Controls & Deletion

- Disable the checkpoint toggle or click **Delete checkpoint** in the **Privacy** tab at any time.
- Uninstalling OpenPath removes all extension-local storage immediately.
- OpenPath never changes your default search engine, homepage, or new-tab page.

## 6. Changes & Contact

Before any public release, host this policy at a stable public HTTPS URL and enter that URL in Partner Center / Chrome Web Store disclosures.
