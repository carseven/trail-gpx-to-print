# Trail GPX to Print

A web app that turns a GPX track from Strava, Wikiloc or a Zepp/Amazfit watch (through Strava) into a 3D-printable terrain relief with a raised trail. Everything runs in your browser. The GPX file never leaves it.

Live site: https://carseven.github.io/trail-gpx-to-print/ (work in progress)

## Goals

- Print on one color and paint later. Multi-color export is also supported.
- Default printer profile: Bambu Lab A1. Every printer limit is editable.
- Every setting has a default and a control.
- A standing hexagon or circle on a solid base with a trophy-style nameplate, for tables and shelves. A frame option comes later.

## Status

The first slices work: load a GPX, preview the 3D relief with a trophy-style nameplate and start and finish markers, edit every setting, and download a single-color STL, or the separate pieces for a one-color-at-a-time printer (Single Extruder Mode, one 3MF). Multi-color export is next. See [docs/spec.md](docs/spec.md) for the build order.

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

Terrain data: [Mapterhorn](https://mapterhorn.com). Nameplate font: [Inter](https://rsms.me/inter/) by The Inter Project Authors, under the SIL Open Font License (see `src/assets/fonts/Inter-OFL.txt`). Libraries: [opentype.js](https://github.com/opentypejs/opentype.js), [earcut](https://github.com/mapbox/earcut), [Manifold](https://github.com/elalish/manifold) for the cutouts of Single Extruder Mode, and [fflate](https://github.com/101arrowz/fflate) for the 3MF zip. The idea follows [TrailPrint3D](https://trailprint3d.com). This project shares no code with it.

## License

[MIT](LICENSE)
