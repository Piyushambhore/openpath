# OpenPath Testing & Verification

## Automated Test Suite (Vitest + jsdom)

Run all unit, privacy, messaging, i18n, resilience, and fixture smoke tests:

```bash
npm test
```

Covered areas:
- `tests/privacy.test.ts` — sensitive category classification (EN + Devanagari), origin stripping, untrusted text sanitization, injection warnings, deterministic hashes.
- `tests/parser.test.ts` — guarantees `.value` getters on password/OTP/card inputs are **never called**; hidden/disabled/sensitive counts; missing/duplicate/conflicting label uncertainty; radio grouping; cross-origin iframe and expired-session detection.
- `tests/taskGraph.test.ts` — step ordering, repeated groups, completion counts, next required field, explicit `aria-controls` dependency edges.
- `tests/checkpoint.test.ts` — value-free & param-free record generation, expiry enforcement, tampered-record rejection, live-scan resume reconciliation.
- `tests/messages.test.ts` — extension ID, top-frame, origin-match, runtime-key, and forbidden-key schema validation.
- `tests/i18n.test.ts` — complete EN/HI/MR strings, non-translation disclaimer, multilingual glossary matching.
- `tests/resilience.test.ts` — debounced `MutationObserver`, zero auto-submit, zero field mutation, user-action-only highlight/focus.
- `tests/fixtures-smoke.test.ts` — parses all 10 synthetic fixture pages and verifies zero secret leakage.

## Build Verification

```bash
npm run typecheck
npm run build
npm run build:firefox
```

## Real Unpacked Chromium Verification

```bash
npm run verify:chromium
```

Launches Chromium in an **isolated temporary user profile** (never touches the user's normal browser profile), loads `.output/chrome-mv3`, serves local synthetic fixtures on `127.0.0.1`, verifies:
1. Extension loads cleanly with expected minimal manifest permissions (no `<all_urls>`, no `history`, no `cookies`).
2. Zero external network requests during extension load and fixture scanning.
3. Side panel renders cleanly and executes interactive Scan / Tab switching / Language switch / Highlight actions.
4. No typed sensitive values appear in `chrome.storage.local` or snapshots.
5. No automatic form submission occurs.
6. Captures screenshots of fixture + side panel for manual review.
