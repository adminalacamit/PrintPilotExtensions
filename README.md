# PrintPilot Capture

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/ahaopollhmdmckmhfckpmmlhkbgdkimg)

A **100% free, open-source (MIT), local-first** Chrome & Microsoft Edge (Manifest V3) extension for capturing full-page screenshots and generating clean multi-page PDFs — with optional one-click handoff to **[PrintPilot for Windows](https://alacam.it/products/printpilot)**.

---

## Features (All 100% Free — No Paywalls)

- **Four capture modes** — open the extension from its icon or with `Alt+Shift+P`. **Full page** scrolls, suppresses repeating sticky/fixed headers, and stitches frames at native resolution. **Visible area** saves the current viewport without scrolling. **Selected area** saves the rectangle you drag on the page. **Element** captures the visible bounding box of a page element in one click. Press `Esc` to cancel selection.
- **Timer** — choose 3, 5 or 10 seconds before starting a capture. Use Visible area to capture hover menus. Switching tabs cancels the countdown.
- **Recent originals** — reopen or delete up to eight locally stored originals from the popup. Edits, including redactions, are not saved in this list. Previous versions and incognito captures are excluded. A successful auto-download removes its record. Reopening never triggers automatic desktop handoff.
- **All common paper sizes (Portrait & Landscape + Continuous)**:
  - **Most Common:** A4, US Letter, US Legal (Portrait & Landscape)
  - **ISO Standard:** A3, A5, B5 (Portrait & Landscape)
  - **US / North America:** Tabloid / Ledger, Executive (Portrait & Landscape)
  - **Continuous:** Full image (single continuous PDF page)
- **Smart page splitting (Free):** Analyzes horizontal pixel rows near page breaks to find clean whitespace gaps instead of slicing lines of text in half.
- **Optional URL, timestamp & page numbers (Free):** Stamp source URL, capture date/time, and page numbers (`1 / 4`) onto exported PDFs.
- **Built-in Image & Redaction Editor (Free):** Crop, cover sensitive areas with an opaque **Redact** rectangle, or use **Blur** for a mosaic effect. Add freehand drawings, ellipses, highlights, arrows, boxes, text notes and automatically numbered steps with **Undo/Redo** (`Ctrl+Z` / `Ctrl+Y`). Edits are applied to PNG, JPG, PDF and PrintPilot exports. The browser keeps the original capture until you delete it in the viewer or capture history expires. Selected-area captures store only the selected pixels.
- **Copy text from images (Free):** **Copy text** in the preview reads the text in the capture and copies it. **Copy text from an area** in the popup does the same for a rectangle you drag, including on a scanned PDF. Recognition runs in the browser with [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0) for all 15 interface languages. The language is detected from the page and the text and can be changed by hand. Cropped and redacted content is not read. Check the result, recognition makes mistakes.
- **Flexible exports:** Download as **PDF**, **PNG**, **JPG**, or copy straight to clipboard.
- **Optional PrintPilot Desktop integration:**
  - Use the envelope icon in the preview toolbar to open PrintPilot's Send window with the PDF attached. Automatic handoff is on by default on Windows. Turn it off in Options to edit before opening PrintPilot. This opens a local Send draft and includes the page title and source URL as metadata, even when the PDF header is off. Email delivery still requires confirmation. The Desktop extension bridge uses `http://127.0.0.1:5077` by default.
  - If you edit or redact an image after opening PrintPilot, close the previous draft without sending. Then click the envelope and confirm to transfer the edited PDF. A new draft opens. The extension cannot recall the earlier PDF. If a transfer is unconfirmed, check PrintPilot first.
  - Large captures above 64 million physical pixels are scaled proportionally before preview and export. PDF handoff is limited to 50 MiB.
  - Private-window captures are removed from IndexedDB when the viewer takes ownership or auto-download finishes. Unclaimed private captures expire after 15 minutes and are removed on the next history read or save. Reopening the viewer after the private original was removed requires another capture.
  - Works completely standalone even without PrintPilot installed.
- **Privacy-first by design:**
  - Captures are processed locally in your browser. Optional Sentry error reporting is off by default and can be enabled or disabled in Settings → Diagnostics.
  - Text recognition needs a language file. English is in the package. Another language is downloaded once from `cdn.jsdelivr.net` (0.7 to 3 MB, fixed version, checked against a SHA-256 value in the code) when it is first used. The file is data, not code. No capture or text is sent, but the host sees the connection IP and which language was requested.
  - If enabled, the extension sends the error type, operation, extension version, timestamp, and extension code location to Sentry. The report body excludes page URLs and titles, captures and PDFs, filenames, identifiers, and raw error messages. Sentry receives the connection IP as part of delivery.
  - Core Manifest V3 permissions are `activeTab`, `scripting`, `storage`, `downloads` and `offscreen`. Capturing inside cross-origin iframes requires optional all-site access that you can enable in Settings.
- **Localized UI:** The 13 PrintPilot Desktop languages plus Japanese and Arabic, with automatic browser detection and a manual switcher in Settings.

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

Capture any webpage in Chrome or Edge, then use the envelope icon to retry the handoff if needed. Received PDFs are saved to `.mock-printpilot-inbox/`.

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
| `npm run mock:bridge` | Start mock local PrintPilot bridge on `http://127.0.0.1:5077` |
| `npm run pack` | Build and package a Chrome Web Store / Edge Add-ons `.zip` archive |

---

## Contributing

Community contributions (bug fixes, capture improvements, editor tools, translations, and tests) are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## License & Trademark

Source code is licensed under the [MIT License](./LICENSE) © 2026 [Alacam IT](https://alacam.it/products/printpilot). The **PrintPilot** name and official icons are trademarks of Alacam IT; forks distributed publicly should use a distinct name and icon.

