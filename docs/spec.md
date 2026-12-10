# Spec

Settled in a design interview on 2026-12-10. Terms follow [GLOSSARY.md](../GLOSSARY.md). Numeric defaults live in [src/config/defaults.ts](../src/config/defaults.ts) and are not repeated here.

## Goal

A personal web tool. The user loads a GPX file and gets a 3D-printable Model: a standing hexagon or circle with Terrain, a raised Trail, and a Plinth. The primary use is one color, painted later. Multi-color is supported. The idea follows TrailPrint3D. The code is written from scratch, and Premium, puzzle, and medal features are out of scope.

## Principles

- **Editable defaults.** Every parameter has a default and a UI control. Suggest a default for any new parameter.
- **Client-side only.** No backend and no account. The GPX file stays in the browser. Third-party services receive tile coordinates only.
- **Printer-aware.** The Printer Profile defaults to a Bambu Lab A1 and is editable for any printer.

## Pipeline

1. **Read the GPX.** Use all track segments of all tracks, merged in order. Fall back to Route points with a warning. Ignore waypoints. Follow the Track with no snapping to known paths. Smooth it at print scale and round bends tighter than the ridge, so switchbacks and GPS jitter become a smooth line (see [ADR 0003](adr/0003-trail-follows-track-height-from-terrain.md)).
2. **Fit the Map Area.** A GPX is required. Fit the area to the Track with padding. The user can rotate it and change the padding. Zoom and pan come later. Maps without a Track come later.
3. **Build the Terrain** from elevation tiles. Treat missing ocean tiles as sea level. Set the Trail height from the Terrain, never from GPX elevation.
4. **Add Elements** when enabled: Water recessed, Forest raised, Roads raised. Each has its own toggle and height setting.
5. **Assemble the Model.** The Plinth has a constant height. The Terrain rises above it with a minimum thickness. The Terrain Body includes the Plinth. The Trail is a raised ridge on the Terrain that follows the printed Terrain surface. In single-color mode the Trail sinks slightly into the Terrain so the two fuse. Multi-color mode makes each Body fill volume the Terrain Body gives up, so Bodies never overlap.
6. **Preview** in 3D with shaded relief and the Trail in orange. The preview uses no external map imagery.
7. **Export** by mode.
   - Single-color: one merged STL.
   - Multi-color: one 3MF with named Bodies and one Color Slot per Body. Warn when the Body count exceeds the Printer Profile color limit.
   - Single-color mode can show Reference colors in the preview and offers a Paint Reference PNG. The STL stays single-color.

## Terrain scale

Vertical exaggeration is automatic by default. It targets a fixed Relief and clamps between a minimum and a maximum factor. A slider overrides it. Flat routes get more drama, and alpine routes stay printable.

## Statistics

Show distance, Elevation gain, Elevation loss, maximum elevation, and time. Compute them from the GPX with smoothing and a threshold. The user picks Moving time or Elapsed time and adjusts the moving-speed filter. Hide time when the file has no timestamps. The UI shows Statistics. The Label can show them on the Plinth wall.

## Label

Text on the Plinth wall, curved on a circle and flat on each hexagon face. It has a title, the selected Statistics, and one bundled open-license font. Every line is editable.

## Settings and units

Settings persist in the browser (localStorage). Presets import and export as JSON. The UI is in English, uses metric units by default, and has an imperial toggle. All UI strings live in one catalog so translations are easy later.

## Data sources

Checked 2026-12-10 with curl from the origin `https://carseven.github.io`.

| Use | Service | Notes |
| --- | --- | --- |
| Terrain | Mapterhorn `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` | Terrarium-encoded 512 px WebP, CORS `*`, global 30 m, finer in some countries. Ocean tiles return 404. |
| Water, Forest, Roads | OpenFreeMap TileJSON `https://tiles.openfreemap.org/planet` | OpenStreetMap vector tiles, CORS `*`, no key. |
| Element fallback | Overpass API `https://overpass-api.de` | CORS `*` on the status endpoint. Large areas can time out. |

AWS Terrain Tiles send no CORS header, so the browser cannot read them. See [ADR 0002](adr/0002-mapterhorn-for-terrain.md).

Tile WebP images decode with WebCodecs `ImageDecoder`, with an `OffscreenCanvas` fallback. Browsers with fingerprint protection, such as Brave, can add noise to canvas reads. One flipped bit in the red channel of a Terrarium pixel is a 256 m error.

## Quality gate

Every exported Body is watertight: each edge touches exactly two faces. Vitest checks this automatically, and the app shows a mesh check result. Before each release, open one export in Bambu Studio for the A1 and confirm it slices without repair.

## Build order

1. **Done:** vertical slice. GPX in, then a hexagon or circle with Terrain, Plinth, and Trail, then STL out. It includes Statistics, editable settings saved in the browser, and a printer bed warning.
2. Multi-color 3MF export, and the Paint Reference PNG.
3. Water, Forest, and Roads.
4. Label.
5. Preset import and export as JSON, and map zoom and pan.

## Later

- Frame or shadow-box presets, and a printed frame.
- Maps without a Track, using a drawn Map Area.
- Offline GeoTIFF elevation.
- TCX and FIT input.
- Start and finish markers from waypoints.
- Spanish and Catalan translations.

## Open items

Defaults the user did not confirm in the interview. Check them against `src/config/defaults.ts` and adjust.

- Shape defaults to a hexagon.
- Water, Forest, Roads, and Label default to off. Export mode defaults to Single-color.
- Terrain minimum thickness above the Plinth.
- Trail height and width, and the Label style and depth.
- Moving-speed threshold and elevation smoothing window.
- Hex colors for Terrain, Trail, Water, and Forest.

Technical items for the next steps:

- Which Bambu Studio 3MF metadata assigns a filament to each Body. Run a spike with an A1 export.
- The font, and the attribution wording that OpenFreeMap requires. The app already credits Mapterhorn.
- The vector tile zoom levels that match the print resolution.
- Slice a real export in Bambu Studio. The slice has only passed the in-app and Vitest mesh checks so far.
