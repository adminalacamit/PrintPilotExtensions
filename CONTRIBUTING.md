# Contributing to PrintPilot Full Page Capture

Thank you for your interest in contributing! This extension is **100% free, open-source (MIT), and local-first** — every feature (full-page capture, smart PDF splitting, all paper sizes, URL/timestamp headers, and the built-in Crop/Blur/Highlight/Annotate editor) is free forever with zero paywalls.

---

## Great Areas for Community Contributions

We warmly welcome pull requests in the following areas:

- **Capture engine edge cases:** Handling tricky websites (inner scroll containers, shadow DOM, sticky headers, lazy-loaded content).
- **Editor improvements:** Better keyboard navigation, new shapes/stamps, selection/move/delete for individual annotations, accessibility.
- **PDF & export quality:** Smart page-splitting refinements, additional paper sizes, compression improvements.
- **Translations:** Adding new languages to `src/shared/i18n.ts` and `public/_locales/`.
- **Tests & documentation:** Unit tests in `tests/` and user/developer docs.

---

## Protected Scope (Maintainer-Managed)

To keep the official extension safe, trustworthy, and aligned with the PrintPilot ecosystem, the following areas are **maintainer-managed** and external PRs modifying them will not be accepted without prior discussion in an issue:

- **PrintPilot Desktop integration:** `src/shared/printpilot-bridge.ts`, `docs/PRINTPILOT_BRIDGE_SPEC.md`, `scripts/mock-printpilot-bridge.mjs`, and the optional *"Send with PrintPilot"* / auto-send flow.
- **Manifest permissions & security boundaries:** `public/manifest.json` (we strictly avoid `<all_urls>` or unnecessary host permissions).
- **Official branding & icons:** `public/icons/` and official store metadata.

PRs that remove, disable, redirect, or alter the PrintPilot integration will be closed.

---

## Development Setup

```bash
npm install
npm test
npm run build
```

Load the compiled `dist/` directory via `chrome://extensions` (or `edge://extensions`) with **Developer mode** enabled.

### Core Principles

1. **100% Local-First Privacy:** Never introduce analytics, telemetry, remote scripts, or external network requests. The only download is the text recognition language data (`src/shared/ocr-languages.ts`): data, never code, pinned and checksum-verified.
2. **Minimal Permissions:** Keep Manifest V3 permissions minimal.
3. **Classic Content Script:** Keep `src/content/capture-content.ts` free of runtime ES imports (validated automatically by `scripts/postbuild.mjs`).
4. **Tests:** Add or update unit tests in `tests/` for core logic changes.

---

## Trademark Policy

The source code in this repository is licensed under the [MIT License](./LICENSE). However, the **PrintPilot** name, **Alacam IT** name, and official logos/icons are trademarks of **Alacam IT** and are not covered by the MIT grant. If you fork and distribute a modified build, please use a distinct name and icon so users are not confused about the official release.
