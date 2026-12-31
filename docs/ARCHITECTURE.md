# OpenPath Architecture (v0.2.3)

## Core Principles

1. **Offline-first deterministic core:** All parsing, privacy filtering, task graphing, validation, checkpointing, and localization live in pure TypeScript modules under `src/core/` with zero runtime network dependencies.
2. **Zero host permissions:** Instead of declaring `content_scripts` on `<all_urls>`, `entrypoints/openpath-content.ts` is built as an **unlisted script** (`openpath-content.js`) and injected on demand via `activeTab` + `scripting.executeScript` when the user clicks **Start guiding me**.
3. **Strict separation of concerns:**
   - `src/core/schema.ts`: Versioned types (`openpath.snapshot.v1`, `openpath.checkpoint.v1`) and strict runtime validators.
   - `src/core/privacy.ts`: Untrusted text sanitization, origin-only URL stripping, metadata-only sensitive-field classification, deterministic FNV-1a fingerprinting, and prompt-injection pattern detection.
   - `src/core/validation.ts`: Status checks (`valid`, `missing`, `invalid`, `unknown`) without returning typed values.
   - `src/core/parser.ts`: Visible/enabled DOM extraction, label/legend/aria resolution, duplicate-ID and conflict detection, radio grouping, cross-origin iframe detection, session-expiry and CAPTCHA detection.
   - `src/core/taskGraph.ts`: Conservative step ordering, repeated-group detection, explicit dependency edges, progress counts, and `nextRequiredFieldId`.
   - `src/core/checkpoint.ts`: Opt-in non-sensitive checkpoint creation, expiry checks, and strict live-scan reconciliation.
   - `src/core/messages.ts`: Typed message contracts with sender ID, top-frame, origin-match, and runtime-key validation.
   - `src/core/i18n.ts`: `en` / `hi` / `mr` UI strings and curated plain-language glossary (never fakes arbitrary translation).
   - `src/core/aiAdapter.ts`: Disabled-by-default future adapter interface only.

## Message and data flow

1. The worker explicitly disables automatic panel toggling. Its action listener opens the panel synchronously in the clicked window, preserving the browser’s temporary tab grant.
2. Start opens a GuideSession in the panel. It queries its own window, checks for an HTTP(S) grant, injects only into frame 0, rechecks the active tab and connects to the injected document.
3. A single controller sends an initial snapshot and debounces updates for 250 ms. It uses a private map of elements for explicit highlight requests. The panel validates each snapshot, origin and token. The content listener checks the extension sender, panel URL, action sequence and document identity.
4. Switching tabs, moving a tab, navigating, closing the panel or rescanning tears down the old connection and observer. Worker sleep does not interrupt the connection. Form snapshots are never broadcast to other panels.

## Browser Compatibility

- **Chrome / Edge (primary):** MV3 with `side_panel` (`minimum_chrome_version: 116`) and `activeTab`, `scripting`, `storage`, `sidePanel`.
- **Firefox (build only, runtime unverified):** Conditional WXT manifest uses `sidebar_action`, `browser_specific_settings.gecko`, and `activeTab`, `scripting`, `storage`.
