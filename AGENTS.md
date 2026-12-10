# Agent guide

Trail GPX to Print is a client-side web app. It turns a GPX Track into a 3D-printable relief Model with a Nameplate and start and finish markers. It exports a merged STL, or Single Extruder Mode Pieces in one 3MF. Map Elements, Place names, and the multi-color 3MF export are still to build.

## Read before acting

- [GLOSSARY.md](GLOSSARY.md): before naming anything in code, UI text, or docs. Use its terms exactly.
- [docs/spec.md](docs/spec.md): before changing behaviour, scope, data sources, or build order.
- [docs/adr/](docs/adr/): before revisiting the stack, a data source, the export format, the Nameplate, or the map features. Each ADR records the rejected alternative.
- [docs/printing.md](docs/printing.md): before answering printer, plastic, or painting questions.

## Rules

- Define every parameter in `src/config/defaults.ts` and give each parameter a feature uses a UI control. Inline literals for tunable values break the rule that every setting is editable.
- Keep geometry and statistics in pure functions under `src/core/`, run Model generation in the worker, and keep strings in `src/i18n/en.ts`.
- Keep the GPX file in the browser. Third-party services receive tile coordinates only.
- Add a data service only after `curl -H "Origin: https://carseven.github.io"` shows a CORS header.
- Make every exported Body watertight, and cover each new geometry with a Vitest check.
- Write a new term into GLOSSARY.md and a new hard-to-reverse decision into docs/adr/ the moment it is settled.

Done means `pnpm lint`, `pnpm test`, and `pnpm build` all pass, and a UI change is checked in a browser with `pnpm dev` (served under `/trail-gpx-to-print/`). Bring the tab to the front before a screenshot: a background tab stops painting and shows a stale frame.
