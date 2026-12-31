# OpenPath Store Listing Draft (Microsoft Edge Add-ons / Chrome Web Store)

## Single-Purpose Statement

OpenPath helps users understand and navigate visible, non-sensitive HTML form fields on the active tab so they can complete complex online forms independently. It does not auto-fill, auto-submit, collect data, or bypass security checks.

## Listing Metadata

- **Name:** OpenPath
- **Version:** 0.2.0
- **Category:** Accessibility / Productivity
- **License:** MIT (open source)
- **Short description (≤132 chars):**
  `Local-first, accessible guide for complex web forms. Offline, no tracking, no auto-submit, skips sensitive fields.`
- **Support / Feedback URL:** `[Insert public GitHub repository Issues URL before submission]`
- **Privacy Policy URL:** `[Insert hosted HTTPS URL for docs/PRIVACY_POLICY.md before submission]`

## Detailed Description

Completing government applications, admissions portals, clinic intake forms, and booking workflows can be overwhelming. OpenPath opens as a calm companion side panel alongside the website so you stay in full control.

Key features:
- **User-triggered local scanning:** Nothing runs in the background across all websites. Click the OpenPath icon and click **Scan current page** when you want help.
- **Privacy by default:** OpenPath never captures typed values, never sends data over the network, and skips passwords, OTPs, payment details, banking codes, ID numbers, medical record numbers, and file uploads.
- **Clear steps & blocking counts:** Groups visible form fields into ordered steps, distinguishes **site-provided rules** from **inferred heuristics**, and highlights **blocking** (missing required or invalid) fields.
- **Accessible controls:** Full keyboard navigation, `aria-live="polite"` status updates, icon + text status badges, Windows High Contrast support, reduced-motion respect, responsive narrow widths, and optional user-initiated local read-aloud.
- **UI & glossary languages:** English, हिन्दी (Hindi), and मराठी (Marathi) for OpenPath controls and supported plain-language form terms (domicile, attestation, declaration, nominee, IFSC, postal/PIN code, prior authorization, co-pay, OTP/CVV, category). Website text always stays verbatim in its original language.
- **Opt-in local checkpoints:** Disabled by default. Stores only origin, structural hash, completed field IDs (never values), and expiry time on your device.

Honest limits:
- OpenPath does not inspect cross-origin iframes, closed shadow DOM, or custom ARIA/`contenteditable` widgets.
- OpenPath never bypasses login walls or CAPTCHAs, never clicks submit, and never fabricates eligibility or document requirements.

## Permission Justifications (Partner Center / Store Review)

| Permission | Justification |
|---|---|
| `activeTab` | Grants temporary access strictly to the current tab after the user clicks the OpenPath toolbar icon. Avoids broad `<all_urls>` host permissions. |
| `scripting` | Injects the bundled local `openpath-content.js` script into the active top-level frame (`allFrames: false`) only when the user clicks **Scan current page**. |
| `storage` | Saves local UI language preference and optional, disabled-by-default non-sensitive progress checkpoints inside `chrome.storage.local`. |
| `sidePanel` | Displays the accessible companion panel alongside the form in Chromium/Edge. |

## Required Store Assets Checklist

- `store/logo-300.png` (300×300 square icon — generated locally, original asset)
- Screenshots (1280×800 PNG recommended for Partner Center; local verification captures stored under `tmp/verify-screenshots/`):
  - Scholarship fixture with user-triggered highlight ring
  - Side panel Steps view (EN)
  - Side panel Glossary view
  - Side panel Privacy & Checkpoint view
  - Side panel Hindi localized UI
