# OpenPath Roadmap

OpenPath is a **universal**, free, MIT-licensed, local-first browser guide for completing complex web forms independently. Generic semantic form guidance is always primary; optional site adapters (such as the historical MahaDBT reference adapter) remain read-only examples and never define the core product.

## Completed / In Review

- **v0.1.0** — Local-first WXT MV3 foundation, strict TypeScript core (`schema`, `privacy`, `parser`, `taskGraph`, `validation`, `checkpoint`, `i18n`, `messages`), minimal `activeTab` + `scripting` + `storage` + `sidePanel` permissions, 10 synthetic fixtures, and reusable `skills/openpath/SKILL.md`.
- **v0.2.0-pilot** *(published prerelease tag on GitHub)* — Calm one-step side panel redesign (`Start guiding me`, `Show me where`, `More`), tab/origin/`documentToken` isolation, personal-pattern redaction, Windows High Contrast & 320/420 px layouts, static GitHub Pages site, and least-privilege CI (fixed lockfile in `78309ab`).
- **v0.2.2** *(local review branch `feat/v0.2.2-universal-guide` — not yet pushed/published)* — Universal Intelligent Form Guide:
  - Locale-aware deterministic EN/HI/MR guidance with fictional-only examples and source attribution.
  - Strict completion invariants (`completedRequired === requiredFields`, zero invalid/unknown required, honest partial completion when skipped/unsupported items remain).
  - Universal fixtures covering employment, admissions, scholarships, booking, healthcare intake, public services, dummy checkout, international addresses, dynamic SPA, multi-form, no-form, malicious canary, and practice onboarding — plus one optional MahaDBT-style fixture/adapter.
  - Extended sensitive metadata checks across EN/HI/MR with value getter-trap tests (postal PIN codes remain guided; auth/ATM/UPI PINs skipped).
  - Hardened local-only Web Speech controller (local voices only, speed 0.75–1.5×, pause, resume, stop, safe Firefox-friendly restart).
  - Selected-text / word explanation using original offline glossary (no ARASAAC, no Wiktionary, no copied assets).
  - Release packager verifies every manifest & HTML-referenced asset exists inside the ZIP and asserts zero `web_accessible_resources`.

## Planned Stages (Not Yet Shipped)

- **v0.3.0 — Optional Accessible Reading & Explain-Selection**
  - Text-only reading comfort helper (line spacing, font size, calm contrast view) and inline explain-selection drawer without replacing or mutating website forms.
- **v0.4.0 — Focus Ruler & Expanded Original Local Vocabulary**
  - Optional keyboard-controlled reading ruler / step spotlight and a larger original EN/HI/MR civic/form glossary (authored strictly under MIT, zero third-party NC/SA assets).
- **v0.5.0 — Optional Local Profiles (Preference-Only Export)**
  - Export/import accessibility & language preferences only (no form values, no URLs, no history, no cloud sync).
- **v0.6.0 — Cross-Browser & Accessibility Evidence Pilot**
  - Automated CI browser checks (Chromium + Firefox), manual NVDA/Narrator/VoiceOver audit log, and opt-in feedback round with real users on non-sensitive practice forms.
- **v1.0.0 — Verified Store Readiness**
  - Hosted HTTPS privacy policy, finalized support channel, resolved dev-dependency major upgrades, and verified Microsoft Edge Add-ons / Chrome Web Store / Firefox AMO submissions.
