# Security policy

This repository holds the PrintPilot browser extensions (Chrome and Edge, Manifest V3) published by Alacam IT. They
capture pages as PDF locally and can hand a PDF to the PrintPilot desktop app on `127.0.0.1`; they do not send
documents to remote servers.

## Reporting a vulnerability

- E-mail **contact@alacam.it** with the subject line starting with `[SECURITY]` (English or Turkish). The same
  contact is published at `https://alacam.it/.well-known/security.txt`.
- Include the extension version, the browser and version, the steps to reproduce and what an attacker gains (for
  example a web page reading captured content, a permission escalation, or a bypass of the local PrintPilot
  handoff checks).
- Do not attach real documents or personal data, and please do not publish details before a fixed version is
  available in the store.

## What happens next

| Step | Target |
| --- | --- |
| Acknowledgement | within 3 working days |
| First assessment (valid or not, severity) | within 10 working days |
| Fixed store release for a critical or actively exploited issue | as fast as possible, normally within 30 days |

Only the latest store version receives fixes; browsers update extensions automatically. Reporters acting in good
faith will not be pursued by Alacam IT.
