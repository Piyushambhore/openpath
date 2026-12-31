# OpenPath v0.2.3 (Release Candidate)

Free, local-first, accessible browser assistant for completing complex web forms independently — government portals, admissions, bookings, clinic intake, and everyday online workflows.

OpenPath works **alongside** existing websites as a calm, deterministic guide. It is **not** a chatbot, **not** an autonomous submitter, and **not** a cloud service.

> **Status:** v0.2.3 Release Candidate (local only — not published to browser stores). See [CHANGELOG.md](./CHANGELOG.md), [PRIVACY_POLICY.md](./docs/PRIVACY_POLICY.md), [STORE_LISTING.md](./docs/STORE_LISTING.md), [SECURITY_AUDIT_V02.md](./docs/SECURITY_AUDIT_V02.md), [INSTALL_AND_FEEDBACK.md](./docs/INSTALL_AND_FEEDBACK.md), and [MANUAL_VERIFICATION.md](./docs/MANUAL_VERIFICATION.md).

## What OpenPath Does

- **User-triggered inspection:** Scans visible, enabled, non-sensitive form fields on the active tab when you click **Start guiding me**.
- **Privacy by default:** Zero typed values captured. Recognized hidden, disabled, password, OTP/2FA, payment/card/CVV, banking/IFSC, identity (Aadhaar/PAN/SSN/passport), secret/API-key, and file-upload fields are skipped without reading their values.
- **Conservative task graph:** Preserves site ordering, groups sections and repeated rows, links explicit dependencies (`aria-controls`, `data-visible-when`), and distinguishes **Site-provided rule** from **Inferred heuristic**.
- **Honest uncertainty:** Flags missing labels, duplicate IDs, placeholder-only fields, conflicting required cues, expired sessions, login/CAPTCHA challenges, and cross-origin iframes.
- **Accessible side panel:** Keyboard-navigable tabs, `aria-live="polite"` announcements, high-contrast status badges (icon + text, never color alone), `prefers-reduced-motion`, and user-action-only **Highlight & focus**.
- **UI & glossary localization:** English (`en`), हिन्दी (`hi`), and मराठी (`mr`) for OpenPath controls and supported plain-language glossary terms (domicile, attestation, declaration, nominee, IFSC, PIN code, prior auth, co-pay, OTP/CVV, category). Website text stays verbatim in its original language.
- **Opt-in local checkpoint:** Disabled by default. Stores only origin, structural fingerprint, verified-valid field IDs (never values, raw URL params, or HTML), timestamps, and expiry. Resuming always rescans the live page.

## What OpenPath Never Does

- Never asks for `<all_urls>`, `history`, `cookies`, or remote executable scripts.
- Never captures or stores typed form values, passwords, payment details, OTPs, IDs, or uploaded files.
- Never auto-types, clicks submit, bypasses login/CAPTCHA, or makes payments.
- Never executes instructions found inside website text.
- Never calls external AI APIs, servers, or telemetry endpoints.

## Project Structure

```
src/core/            Pure TypeScript deterministic modules (schema, privacy, parser, taskGraph, validation, checkpoint, i18n, messages, aiAdapter)
src/extension/       Runtime DOM controller (debounced MutationObserver + highlight) and local storage wrapper
entrypoints/         WXT MV3 background worker, runtime-injected unlisted content script, React side panel
fixtures/            Synthetic local HTML test pages (zero real personal data)
skills/openpath/     Reusable agent skill (SKILL.md + versioned openpath-snapshot.v1.json schema)
scripts/             Local fixture server, icon generator, and isolated Chromium verification script
tests/               Vitest + jsdom unit, privacy, resilience, messaging, i18n, and fixture tests
docs/                Architecture, Security, and Testing documentation
```

## Quick Start

```bash
npm install
npm run typecheck
npm test
npm run build
npm run build:firefox
```

### Load Unpacked in Chrome or Edge (Developer Mode)

1. Run `npm run build`.
2. Open `chrome://extensions` (or `edge://extensions`) in a **separate test profile**.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select:
   - `D:\openpath\.output\chrome-mv3`
5. Open a synthetic fixture page via `npm run fixtures` (`http://127.0.0.1:4173/index.html`).
6. Click the **OpenPath** toolbar icon to open the side panel, then click **Start guiding me**.

### Firefox Build (runtime unverified)

Run `npm run build:firefox`. The generated bundle is written to `.output/firefox-mv2` (or `.output/firefox-mv3` depending on WXT target) using `sidebar_action` and no broad host permissions.

## License

MIT — see [LICENSE](./LICENSE).
