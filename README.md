# Trail GPX to Print

A web app that turns a GPX track from Strava, Wikiloc or a Zepp/Amazfit watch (through Strava) into a 3D-printable terrain relief with a raised trail. Everything runs in your browser. The GPX file never leaves it.

Live site: https://carseven.github.io/trail-gpx-to-print/ (work in progress)

## Goals

- Print on one color and paint later. Multi-color export is also supported.
- Default printer profile: Bambu Lab A1. Every printer limit is editable.
- Every setting has a default and a control.
- A standing hexagon or circle on a solid base with a trophy-style nameplate, for tables and shelves. A frame option comes later.

## Status

The first slice works: load a GPX, preview the 3D relief, edit every setting, and download a single-color STL. The nameplate, real map features (towns, roads, forest, water), place names, and multi-color export are next. See [docs/spec.md](docs/spec.md) for the build order.

## Docs

- [docs/spec.md](docs/spec.md): what the app does and the data sources it uses.
- [docs/printing.md](docs/printing.md): printer, plastic, and painting guide.
- [docs/adr/](docs/adr/): why each hard-to-reverse choice was made.
- [GLOSSARY.md](GLOSSARY.md): project vocabulary.
- [AGENTS.md](AGENTS.md): guide for coding agents.

## Develop

Requires Node 22 and pnpm.

```sh
pnpm install
pnpm dev
```

## Credits

Terrain data: [Mapterhorn](https://mapterhorn.com). Water, forest and road data: OpenStreetMap contributors through [OpenFreeMap](https://openfreemap.org). The idea follows [TrailPrint3D](https://trailprint3d.com). This project shares no code with it.

## License

[MIT](LICENSE)
