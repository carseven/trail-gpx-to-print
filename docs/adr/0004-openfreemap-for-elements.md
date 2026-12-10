# OpenFreeMap vector tiles for every map feature

Elements and Place names come from OpenFreeMap vector tiles (OpenStreetMap data). They are free, need no key, send CORS headers, and arrive in tile-sized, pre-simplified pieces. One source keeps the app simple: if it answers, the whole map builds.

## Considered options

- Overpass API: precise, and the only source of waterfalls, springs, and viewpoints. The main public server permanently banned our requests (checked 2026-12-10), and only some mirrors answered. A feature that depends on a flaky service would fail unpredictably, so the app does not use Overpass and drops those features.
- Hosting our own OpenStreetMap extract: reliable, but it needs a backend, which breaks the client-side-only principle.

## Consequences

Tile generalisation limits detail at low zoom. Choose the tile zoom from the print size. The layers contain towns, peaks, roads, paths, water, landcover, and buildings, but no waterfalls, and almost no points of interest.
