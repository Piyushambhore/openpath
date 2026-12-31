# OpenPath Privacy Policy

Applies to OpenPath 0.2.3. For support, use [GitHub Issues](https://github.com/Piyushambhore/openpath/issues) without including personal data.

## 1. Summary

OpenPath is a **local-first, offline** browser assistant that helps users read and navigate complex web forms. OpenPath does **not** operate a server, does **not** use paid AI APIs, does **not** collect telemetry, and does **not** transmit data off your device.

## 2. What OpenPath Accesses (On-Device Only)

When **you** explicitly click the OpenPath toolbar icon and click **Start guiding me**, OpenPath inspects the active tab's top-level document in memory to extract:

- Visible, enabled, non-sensitive form-field metadata (field type, label, fieldset legend, `aria-describedby` / hint text, required/format constraints, boolean completion status).
- Visible validation error cues, session-timeout banners, CAPTCHA/login notices, and counts of skipped/unsupported elements (hidden, disabled, sensitive, cross-origin frames, custom ARIA/`contenteditable`, open shadow roots).

For controls classified as non-sensitive, the extension checks emptiness, length, selection and browser validity on the page. The guide receives status and metadata. Raw input values stay out of snapshots, messages and saved progress. Labels and hints are website text. Pattern filters can miss personal information embedded in that text.

The extension checks the current tab URL locally for web page access and retains only the origin in the scan. Temporary access follows the browser’s activeTab rules. Changing tabs, navigating or closing the panel stops live guidance. Read-aloud requires a voice the browser identifies as local.

## 3. What OpenPath skips

OpenPath uses control type, autocomplete and other metadata to skip recognized password, OTP, payment, banking, identity, medical-record, secret and file-upload inputs. Classification may miss unusual or mislabeled controls. Review private fields yourself. The guide does not inspect embedded frames, send information to a server, submit forms or make purchases.

## 4. Optional Local Storage

OpenPath stores only two types of local data in your browser's `chrome.storage.local`:

1. **Preferences:** Selected UI/glossary language (`en`, `hi`, or `mr`) and checkpoint opt-in toggle.
2. **Optional Progress Checkpoint (OFF by default):** Only if you explicitly enable it and click **Save checkpoint now**, OpenPath stores:
   - Schema version
   - Origin only (`scheme + host + port` — no path, query, or hash)
   - Structural form fingerprint
   - Non-personal completed field IDs (never values or labels)
   - Creation, update, and expiry timestamps (default 24 hours; checked on access and worker startup)

## 5. User Controls & Deletion

- Use **More → Save progress** to delete the checkpoint for the current form.
- Uninstalling OpenPath removes the extension’s local storage.
