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
- `tests/fixtures-smoke.test.ts` — parses the synthetic fixture pages and verifies zero secret leakage.

## Build Verification

```bash
npm run typecheck
npm run build
npm run build:firefox
```

## Chromium verification on Windows

Run npm run verify:chromium for the synthetic rendering, privacy and layout suite. Its fixture port simulates panel messages and cannot establish a native toolbar grant.

After building, run each of the following in turn.

    npm run verify:chromium -- --native
    npm run verify:chromium -- --native --edge

In the disposable profile on the practice form, pin OpenPath if needed. Click the real toolbar button, Start guiding me and Show me where. Each invocation checks the initial lack of URL access, the disabled automatic panel toggle and actual focus and highlighting on the practice input. It times out after three minutes. Do not submit the form.

Also check the public Selenium web form, private field exclusions, a new tab, localized help, validation and review, and the SPA conditional fixture. Use simulated answers only in local fixtures. The Firefox build requires separate native testing.
