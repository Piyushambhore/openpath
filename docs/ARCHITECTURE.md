# OpenPath Architecture (v0.1)

## Core Principles

1. **Offline-first deterministic core:** All parsing, privacy filtering, task graphing, validation, checkpointing, and localization live in pure TypeScript modules under `src/core/` with zero runtime network dependencies.
2. **Zero host permissions:** Instead of declaring `content_scripts` on `<all_urls>`, `entrypoints/openpath-content.ts` is built as an **unlisted script** (`openpath-content.js`) and injected on demand via `activeTab` + `scripting.executeScript` when the user clicks **Scan current page**.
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

## Message & Data Flow

```
Side Panel (React, extension origin)
  │  REQUEST_SCAN / REQUEST_HIGHLIGHT / REQUEST_CLEAR_HIGHLIGHT
  ▼
Background Service Worker (MV3)
  │  Verifies sender is an extension page (not a tab/content script)
  │  Checks active tab uses http: or https:
  │  Injects openpath-content.js on user action (allFrames: false)
  ▼
Top-Frame Content Controller (OpenPathDomController)
  │  Runs pure scanDocument() — zero value capture
  │  Debounces MutationObserver (250 ms) & native form events
  │  Highlights/focuses fields ONLY on explicit user command
  ▼
Validated openpath.snapshot.v1 ──► Side Panel (plain React text nodes)
```

## Browser Compatibility

- **Chrome / Edge (primary):** MV3 with `side_panel` (`minimum_chrome_version: 116`) and `activeTab`, `scripting`, `storage`, `sidePanel`.
- **Firefox (compatible architecture):** Conditional WXT manifest uses `sidebar_action`, `browser_specific_settings.gecko`, and `activeTab`, `scripting`, `storage`.
