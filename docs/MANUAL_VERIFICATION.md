# Manual Native Toolbar & Side Panel Verification Runbook (v0.2.2)

Automated Playwright tests cannot physically click the native Chrome/Edge browser toolbar icon or open the native side-panel frame without altering browser security policies. Use this checklist inside an **isolated test profile**.

## Setup (Never Touch Normal Profile)

1. Terminal 1: `npm run fixtures` (serves `http://127.0.0.1:4173/index.html`).
2. Terminal 2: `npm run preview:isolated` (opens a new temp profile at the fixtures hub).
3. In that isolated window:
   - Open `chrome://extensions` (or `edge://extensions`).
   - Enable **Developer mode**.
   - Click **Load unpacked** → select `D:\openpath\.output\chrome-mv3`.
   - Pin **OpenPath** to the toolbar.

## Checklist

- [ ] **Start screen:** Click the OpenPath toolbar icon on `http://127.0.0.1:4173/scholarship.html`. Confirm the calm start screen shows the logo, small language selector (`EN`/`हिन्दी`/`मराठी`), **More** button, one plain sentence, and one **`Start guiding me`** button.
- [ ] **First step:** Tap **`Start guiding me`**. Confirm compact progress (`1 of 8 required fields`), large current field name (`Contact Email`), one plain localized sentence, one **`Show me where`** button, and quiet `‹ Back · Read aloud · Next ›`.
- [ ] **User-action highlight & keyboard:** Tap **`Show me where`**. Confirm the field scrolls into view with the teal/amber outline and pill `OpenPath focused input (Esc to clear)`. Press `Esc` to clear. Confirm zero auto-submit.
- [ ] **Language switch (EN / HI / MR):** Switch the small header selector to `हिन्दी` and `मराठी`. Confirm the **entire** guidance sentence, status badge, error/uncertainty note, and buttons update (website text stays verbatim).
- [ ] **MahaDBT-style multi-step fixture:** Open `mahadbt-synthetic.html` and scan. Confirm sensitive sections (`Personal Profile`) are listed for manual review, cascading dropdowns update after selecting State → District → Taluka, toggling **Hosteller** reveals hostel fields after ~250 ms, and completion NEVER claims the entire form is complete while private fields remain skipped.
- [ ] **Tab switch & cross-origin navigation:** Open another tab or navigate to a different origin. Confirm the stale snapshot clears immediately and shows **`Page changed`**.
- [ ] **Secondary `More` menu:** Open **More** → verify **All fields** (search + filter), **Word meanings**, **Save progress** (off by default, live recheck on resume, delete button), **Privacy & details**, and **Language**.
- [ ] **Local read-aloud:** Tap **Read aloud** on a field; confirm speech starts only on click and **Stop** cancels immediately.
- [ ] **Narrow widths & zoom:** Check ~320 px and ~420 px widths and 200% zoom with zero horizontal overflow.
- [ ] **MV3 worker restart:** Stop/reload the service worker in `chrome://extensions` and verify reopening recovers cleanly.
