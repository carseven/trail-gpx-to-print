# Agent guide

Trail GPX to Print is a client-side web app. It turns a GPX Track into a 3D-printable relief Model, exported as STL or 3MF. The repo is pre-implementation: docs, scaffold, and defaults only.

## Read before acting

- [GLOSSARY.md](GLOSSARY.md): before naming anything in code, UI text, or docs. Use its terms exactly.
- [docs/spec.md](docs/spec.md): before changing behaviour, scope, data sources, or build order.
- [docs/adr/](docs/adr/): before revisiting the stack, a data source, the export format, or the Plinth. Each ADR records the rejected alternative.
- [docs/printing.md](docs/printing.md): before answering printer, plastic, or painting questions.

## Rules

- Define every parameter in `src/config/defaults.ts` and give it a UI control. Inline literals for tunable values break the rule that every setting is editable.
- Keep the GPX file in the browser. Third-party services receive tile coordinates only.
- Add a data service only after `curl -H "Origin: https://carseven.github.io"` shows a CORS header.
- Make every exported Body watertight, and cover each new geometry with a Vitest check.
- Write a new term into GLOSSARY.md and a new hard-to-reverse decision into docs/adr/ the moment it is settled.

Done means `pnpm lint`, `pnpm test`, and `pnpm build` all pass.
