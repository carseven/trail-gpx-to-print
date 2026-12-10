# Mapterhorn for terrain elevation

Terrain comes from Mapterhorn tiles at `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp`. They are Terrarium-encoded WebP, global at 30 m, finer in some countries, and send `access-control-allow-origin: *`. Ocean tiles return 404, so the app treats them as sea level.

## Considered options

- AWS Terrain Tiles: the same Terrarium encoding, but they send no CORS header (checked 2026-12-10). The browser cannot read their pixels from another origin.
- OpenTopography: needs an API key.
- Own GeoTIFF: planned later as an offline option.

## Consequences

The app depends on a free community service. Keep the elevation source behind one interface so it can change.
