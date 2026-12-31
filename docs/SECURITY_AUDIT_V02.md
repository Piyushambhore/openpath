# OpenPath v0.2.0 Security & Code Audit Report

## Independent Audit of v0.1 (`6b312a7`) & Fixes Applied

| ID | Severity | Finding in v0.1 | Fix in v0.2.0 |
|---|---|---|---|
| A1 | High | Side panel accepted any `SNAPSHOT_UPDATED` broadcast regardless of active tab or navigation, risking stale snapshots or highlighting the wrong tab. | Bound snapshots to `(tabId, origin, documentToken)`. Background emits `ACTIVE_TAB_CHANGED` on `onActivated`, `onUpdated`, `onRemoved`, and startup. `REQUEST_HIGHLIGHT` enforces matching `tabId`, `origin`, and `documentToken`. |
| A2 | High | Visible labels, hints, ARIA descriptions, and error messages could echo personalized values (emails, card digits, PAN, query tokens, bearer tokens). | Added `redactPersonalPatterns()` inside `sanitizeUntrustedTextWithMeta()`, incrementing `privacy.redactedPatternCount` while keeping extracted snippets scrubbed. |
| A3 | High | `buildSafeFieldId()` embedded raw `name`/`id` prefixes, which could leak personalized identifiers (e.g. `id="user@example.org"`). | Changed to non-personal structural hashes (`f{form}.{kind}.{10-hex-digest}`). |
| A4 | Medium | Message validation lacked a total byte cap, array length bounds, forbidden-key checks, and `ACTIVE_TAB_CHANGED` validation. | Enforced `MAX_SNAPSHOT_BYTES = 262_144`, `MAX_EVIDENCE_PER_FIELD = 6`, `MAX_UNCERTAINTY_PER_FIELD = 6`, `MAX_DEPS_PER_FIELD = 10`, forbidden-key rejection, and strict `documentToken` validation. |
| A5 | Medium | Ambiguous/abbreviated sensitive field names (`pwd`, `passwd`, `cvn`, `iban`, `mrn`, `sin`, `token`, `secret`) were not all classified conservatively. | Expanded `classifySensitiveField()` rules and added `medical` category. |
| A6 | Medium | Custom `contenteditable`/ARIA widgets, open shadow roots, and visible server-side errors were either silent or unflagged. | Added metadata-only counters (`unsupportedWidgetCount`, `shadowRootCount`, `sameOriginFrameCount`) and field-scoped server-side error detection without reading user-entered content. |
| A7 | Low | Duplicate `* *` required asterisk when site label already ended with `*`. | Suppressed duplicate asterisk in `entrypoints/sidepanel/App.tsx`. |

## Honest Boundaries & Limits

- On-device inspection still reads visible, non-sensitive page structure in memory while scanning. Zero data leaves the device.
- Cross-origin iframes, closed shadow DOM, and custom ARIA/`contenteditable` widgets are **not** inspected.
- Same-origin iframes are counted (`sameOriginFrameCount`), not recursively traversed in v0.2.0.
- `redactPersonalPatterns()` reduces accidental echo risk using deterministic regexes, not a mathematical guarantee against arbitrary free-text secrets embedded by a website in labels.
- Optional `Read aloud` uses the browser's local `speechSynthesis` API; OS voice availability varies by platform and language (Marathi may fall back to Hindi or default voice).

## `npm audit` Dependency Assessment (2026-12-31)

- **Production runtime dependencies (`prod: 3` — `react`, `react-dom`, `scheduler`):** **0 vulnerabilities.**
- **Dev/build/test dependencies (`dev: 617`):** **19 advisories** (4 moderate, 9 high, 6 critical) across transitive dev tooling:
  - `wxt` (`0.19.29`, fix `wxt@0.21.5` semver-major): `giget`, `linkedom`, `minimatch`, `domutils`, `htmlparser2`, `tar`, `tmp`, `web-ext-run`, `fx-runner`, `node-notifier`, `adm-zip`, `shell-quote`, `uuid`.
  - `vitest` (`3.2.7`, fix `vitest@5.1.2` semver-major): `@vitest/mocker`, `tinypool`.
  - `jsdom` (`26.0.0`, fix `jsdom@29.1.1` semver-major): `parse5`.
- **Production impact:** **None** of those 19 dev-only packages are bundled into `.output/chrome-mv3/` or `.output/firefox-mv2/`. We intentionally did **not** run `npm audit fix --force` to avoid unverified major-version churn in the RC. Recommended follow-up before v1.0: upgrade `wxt`, `vitest`, and `jsdom` on a dedicated branch with full regression testing.

## Licensing Check

- OpenPath source code: **MIT**.
- Runtime dependencies: `react`, `react-dom`, `scheduler` (**MIT**).
- Icons and screenshots: generated originally in this repository (`scripts/generate-icons.mjs` and local synthetic fixtures). No AGPL or copied third-party brand assets.
