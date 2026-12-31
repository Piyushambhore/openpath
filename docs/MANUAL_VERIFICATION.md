# Manual Native Toolbar & Side Panel Verification Runbook

Automated Playwright tests cannot physically click the native Chrome/Edge browser toolbar icon or open Chrome's native side-panel frame reliably without altering browser security policies. Use this reproducible checklist inside an **isolated test profile** to verify the exact end-to-end user gesture before any public pilot.

## Setup (Never Touch Normal Profile)

1. Terminal 1: `npm run fixtures` (serves `http://127.0.0.1:4173/index.html`).
2. Terminal 2: `npm run preview:isolated` (opens a brand-new temp Chromium profile pointed at the fixtures hub).
3. In that isolated browser window:
   - Open `chrome://extensions` (or `edge://extensions`).
   - Enable **Developer mode**.
   - Click **Load unpacked** → select `D:\openpath\.output\chrome-mv3`.
   - Pin **OpenPath** in the toolbar.

## Checklist

- [ ] **First-run onboarding:** Click the OpenPath toolbar icon on `http://127.0.0.1:4173/scholarship.html`. Confirm the **native side panel** opens showing the 3-step onboarding card and `Offline · No values captured`.
- [ ] **Real `activeTab` scan:** Click **Scan current page**. Confirm 9 fields, 8 required, 1 complete, 7 blocking (`missing required`), and `Full Name *` has no duplicate asterisk.
- [ ] **User-action highlight & keyboard:** Click **Next required field: Contact Email \***. Confirm the email input scrolls into view with the teal/amber focus ring and pill `OpenPath focused input (Esc to clear)`. Press `Esc` and verify highlight disappears. Confirm zero auto-submit.
- [ ] **Dynamic SPA update:** Open `spa-conditional.html`, scan, change **Applicant Type** to `Transfer Applicant`, and confirm **Previous College Name** appears automatically after ~250 ms without losing focus.
- [ ] **Tab switch isolation:** Open `address.html` in a second tab and switch to it. Confirm the side panel **immediately clears** the stale scholarship snapshot and shows `Tab or page changed`. Confirm clicking **Scan current page** inspects `address.html` cleanly.
- [ ] **Cross-origin navigation:** Navigate the active tab to a different origin (e.g., `http://localhost:4173/` or `https://example.com/`). Confirm stale snapshot clears and requires a fresh scan.
- [ ] **Unsupported page:** Switch to `chrome://extensions`. Click **Scan current page** and confirm the honest `unsupported page` notice appears.
- [ ] **Sensitive & canary redaction:** Open `malicious-canary.html` and `sensitive-fields.html`. Scan and inspect **Privacy** tab. Confirm `Typed values captured: 0`, skipped counts populated, personal patterns redacted, and zero canary text visible.
- [ ] **Local read-aloud:** Click **Read aloud** on one field and on one glossary card. Confirm speech starts only on click, **Stop** cancels immediately, and Marathi shows a fallback notice if no `mr-IN` voice is installed.
- [ ] **Opt-in checkpoint:** In **Privacy**, toggle opt-in ON, click **Save checkpoint now**, reload the fixture page (clearing typed fields), click **Rescan page**, and verify empty fields are **not** marked complete. Click **Delete checkpoint**.
- [ ] **Small widths & zoom:** Resize side panel to ~320 px and test 200% zoom. Confirm no horizontal clipping or inaccessible buttons.
- [ ] **MV3 worker restart:** In `chrome://extensions`, click **service worker** → stop it (or reload extension). Confirm reopening side panel recovers cleanly with **Scan current page**.
