# PrintPilot Full Page Capture (Chrome & Edge Extension)

A **100% free, open-source (MIT), local-first** Chrome & Microsoft Edge (Manifest V3) extension for capturing full-page screenshots and generating clean multi-page PDFs — with optional one-click handoff to **[PrintPilot for Windows](https://alacam.it/products/printpilot)**.

---

## Features (All 100% Free — No Paywalls)

- **Three capture modes** — open the extension from its icon or with `Alt+Shift+P`. **Full page** scrolls, suppresses repeating sticky/fixed headers, and stitches frames at native resolution. **Visible area** saves the current viewport without scrolling. **Selected area** saves the rectangle you drag on the page. Press `Esc` to cancel the selection.
- **All common paper sizes (Portrait & Landscape + Continuous)**:
  - **Most Common:** A4, US Letter, US Legal (Portrait & Landscape)
  - **ISO Standard:** A3, A5, B5 (Portrait & Landscape)
  - **US / North America:** Tabloid / Ledger, Executive (Portrait & Landscape)
  - **Continuous:** Full image (single continuous PDF page)
- **Smart page splitting (Free):** Analyzes horizontal pixel rows near page breaks to find clean whitespace gaps instead of slicing lines of text in half.
- **Optional URL, timestamp & page numbers (Free):** Stamp source URL, capture date/time, and page numbers (`1 / 4`) onto exported PDFs.
- **Built-in Image & Redaction Editor (Free):** Crop, cover sensitive areas with an opaque **Redact** rectangle, or use **Blur** for a mosaic effect. Add highlights, arrows, boxes, text notes and automatically numbered steps with **Undo/Redo** (`Ctrl+Z` / `Ctrl+Y`). Edits are applied to PNG, JPG, PDF and PrintPilot exports. The browser keeps the original capture until you delete it in the viewer or capture history expires. Selected-area captures store only the selected pixels.
- **Flexible exports:** Download as **PDF**, **PNG**, **JPG**, or copy straight to clipboard.
- **Optional PrintPilot Desktop integration:**
  - Click **Send with PrintPilot** in the preview toolbar — or enable **Auto-send to PrintPilot after capture** in Settings — to open PrintPilot's Send window with the PDF pre-attached for one-click Email or WhatsApp delivery.
  - Works completely standalone even without PrintPilot installed.
- **Privacy-first by design:**
  - Captures are processed locally in your browser. Optional Sentry error reporting is off by default and can be enabled or disabled in Settings → Diagnostics.
  - If enabled, the extension sends the error type, operation, extension version, timestamp, and extension code location to Sentry. The report body excludes page URLs and titles, captures and PDFs, filenames, identifiers, and raw error messages. Sentry receives the connection IP as part of delivery.
  - Core Manifest V3 permissions are `activeTab`, `scripting`, `storage`, `downloads` and `offscreen`. Capturing inside cross-origin iframes requires optional all-site access that you can enable in Settings.
- **Localized UI:** 19 languages, including English and Türkçe, with automatic browser detection and a manual switcher in Settings.

---

## Development & Loading in Chrome / Edge

```bash
npm install
npm run build
```

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the generated `dist/` folder.

### Testing the PrintPilot Desktop Handoff Locally

Before adding the bridge endpoint to PrintPilot Desktop, start the included mock server:

```bash
npm run mock:bridge
```

Then capture any webpage in Chrome/Edge and click **Send with PrintPilot** (or toggle **Automatically open PrintPilot Send window after capture** in Options). Received PDFs are saved to `.mock-printpilot-inbox/`.

See [docs/PRINTPILOT_BRIDGE_SPEC.md](./docs/PRINTPILOT_BRIDGE_SPEC.md) for the complete local HTTP bridge specification and C#/.NET reference implementation.

### Error reporting

Opted-in reports appear in the PrintPilot Sentry project with the tag `component:browser-extension` and release prefix `printpilot-browser-extension@`. Set the public build variable `VITE_SENTRY_DSN` to direct a build to another Sentry project. Keep Sentry management tokens out of extension builds. The public store listing and linked privacy policy must reflect the diagnostic option before distribution.

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Watch-mode Vite build into `dist/` |
| `npm run build` | TypeScript check + production Vite build + MV3 post-build verification |
| `npm test` | Run unit tests (paper sizes, smart page splitting, PDF generation, bridge client) |
| `npm run mock:bridge` | Start mock local PrintPilot bridge on `http://127.0.0.1:47891` |
| `npm run pack` | Build and package a Chrome Web Store / Edge Add-ons `.zip` archive |

---

## Contributing

Community contributions (bug fixes, capture improvements, editor tools, translations, and tests) are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## License & Trademark

Source code is licensed under the [MIT License](./LICENSE) © 2026 [Alacam IT](https://alacam.it/products/printpilot). The **PrintPilot** name and official icons are trademarks of Alacam IT; forks distributed publicly should use a distinct name and icon.

