# Install, Update, Uninstall & Feedback (OpenPath v0.2.0)

## Install Unpacked Build (Isolated Test Profile Recommended)

1. Build locally or extract `openpath-0.2.0-chrome-edge-mv3.zip` (verify SHA-256 first).
2. Open a **separate test profile** in Chrome (`chrome://extensions`) or Edge (`edge://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `D:\openpath\.output\chrome-mv3` (or the extracted folder containing `manifest.json` at its root).
5. Pin **OpenPath** to the toolbar so you can click it directly on form pages.

You can also launch a clean isolated preview profile using:

```bash
npm run fixtures
npm run preview:isolated
```

## Update

- For unpacked developer builds: run `npm run build`, then click the **Reload** button on the OpenPath card in `chrome://extensions` or `edge://extensions`.
- For store builds (once published): browsers update extensions automatically while preserving permission transparency.

## Uninstall & Delete Local Data

- Click **Delete checkpoint** in the **Privacy** tab at any time to wipe saved progress for a site.
- Removing OpenPath from `chrome://extensions` or `edge://extensions` deletes all `chrome.storage.local` data owned by OpenPath.

## Feedback & Bug Reports

`[Insert public GitHub Issues URL or maintainer email before public pilot]`

When reporting a form issue, **never** share real personal data, passwords, OTPs, ID numbers, or screenshots containing private information. Describe only the HTML control type and reproduce using a synthetic fixture if possible.
