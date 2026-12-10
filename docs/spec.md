# Spec

Settled in a design interview on 2026-12-10. Terms follow [GLOSSARY.md](../GLOSSARY.md). Numeric defaults live in [src/config/defaults.ts](../src/config/defaults.ts) and are not repeated here.

## Goal

A personal web tool. The user loads a GPX file and gets a 3D-printable Model: a standing hexagon or circle that looks like a miniature of the real map. It has Terrain, a raised Trail, real-world Elements (towns, roads, forest, water), Place names, and a trophy-style Nameplate on the Base. The primary use is one color, painted later. Multi-color is supported. The idea follows TrailPrint3D. The code is written from scratch, and Premium, puzzle, and medal features are out of scope.

## Principles

- **Editable defaults.** Every parameter has a default and a UI control. Suggest a default for any new parameter.
- **Client-side only.** No backend and no account. The GPX file stays in the browser. Third-party services receive tile coordinates only.
- **Printer-aware.** The Printer Profile defaults to a Bambu Lab A1 and is editable for any printer.
- **Real, not abstract.** Show real map features at printable size. Use no abstract markers, no legend, and no feature that needs an unreliable data service.

## Pipeline

1. **Read the GPX.** Use all track segments of all tracks, merged in order. Fall back to Route points with a warning. Ignore waypoints. Follow the Track with no snapping to known paths. Smooth it at print scale and round bends tighter than the ridge, so switchbacks and GPS jitter become a smooth line (see [ADR 0003](adr/0003-trail-follows-track-height-from-terrain.md)).
2. **Fit the Map Area.** A GPX is required. Fit the area to the Track with padding. The user can rotate it and change the padding. Zoom and pan come later. Maps without a Track come later.
3. **Build the Terrain** from elevation tiles. Treat missing ocean tiles as sea level. Set the Trail height from the Terrain, never from GPX elevation.
4. **Add Elements** when enabled. Each has its own toggle, height, and color. They change the height of the Terrain surface. See [Elements](#elements).
5. **Assemble the Model.** The Base is one solid block with no seam. The Terrain rises above the Base thickness. The Nameplate is part of one wall of the Base (see [Nameplate](#nameplate)). The Trail is a raised ridge on the Terrain that follows the printed Terrain surface. In single-color mode the Trail and the Elements sink slightly into the Terrain so they fuse with it. Multi-color mode makes each Body fill volume the Terrain Body gives up, so Bodies never overlap.
6. **Preview** in 3D with shaded relief and the Trail in orange. The preview uses no external map imagery.
7. **Export** by mode.
   - Single-color: one merged STL.
   - Multi-color: one 3MF with named Bodies and one Color Slot per Body. Warn when the Body count exceeds the Printer Profile color limit.
   - Single-color mode can show Reference colors in the preview and offers a Paint Reference PNG. The STL stays single-color.

## Terrain scale

Vertical exaggeration is automatic by default. It targets a fixed Relief and clamps between a minimum and a maximum factor. Manual mode sets the factor directly. The Relief multiplier (about 0.5 to 5, default 1) multiplies the result of either mode. The info bar shows the resulting exaggeration and the Model height, and a warning appears when the Model is taller than the printer bed.

## Statistics

Show distance, Elevation gain, Elevation loss, maximum elevation, and time. Compute them from the GPX with smoothing and a threshold. The user picks Moving time or Elapsed time and adjusts the moving-speed filter. Hide time when the file has no timestamps. The UI shows Statistics, and the Nameplate can carry them.

## Nameplate

A sloped plate on one wall of the Base, like a trophy plate. It is as wide as that wall, corner to corner, with triangular sides and no seam. On a circle it follows the curve: a sloped band along the arc, with curved text. The default arc matches one hexagon face (about 60°) and is editable.

- **Placement.** By default the plate goes on the wall nearest the start of the Track, so the print shows where the route begins. On a hexagon the plate snaps to the face closest to the start. On a circle it centres on the direction of the start. A setting puts the plate always on the front instead. A start at the very centre has no clear side, so the plate stays at the front.

- **Slope and size.** The slope is 20° from the bed, and the front edge is 1 mm thick. The plate meets the Base at the Base thickness, so with the default 10 mm base it sticks out about 25 mm. The plate sinks 0.5 mm into the Base so the two fuse in a single-color print.
- **Text.** Raised letters 0.6 mm high in the bundled bold font (Inter Bold, SIL Open Font License). One setting, the text size, sets all the text. It is the capital height of the Title, 5 mm by default, and each value row is 60% of it (3 mm by default). Row 1 holds distance and time. Row 2 holds elevation gain, elevation loss, and max elevation.
- **Fitting.** The text size is the largest size. A value row that is too wide breaks between its values onto more lines. When the text still does not fit the plate, all the text shrinks together, never below value rows of 2.2 mm. All value lines always share one size. A single value wider than the plate ends with "…" and a warning.
- **Contents.** The Title starts as the GPX name and is editable. Each value (distance, Elevation gain, Elevation loss, maximum elevation, time) has a checkbox and editable text. Unchecked values disappear and the rest re-centre.
- **Long titles.** A Title that does not fit shrinks to 65% of its size (never below 3 mm), then wraps to two lines, then ends with "…" and a warning.
- **Colors.** The Nameplate text is its own Body in multi-color mode. Its default color is black (`#111111`), so it reads clearly on the grey plate. The plate itself uses the Base color.

## Elements

Real-world features from OpenFreeMap tiles, drawn like a tourist map. At about 70 m per print millimetre, houses and roads are below the nozzle size, so the app draws roads, rivers, and paths at a printable width, drops areas narrower than three mesh spacings (0.9 mm by default), and merges houses into built-up areas. On a zoomed-in map of a few kilometres, single buildings appear.

An Element is a small height change in the Terrain surface, not a separate solid (see [ADR 0009](adr/0009-elements-are-height-offsets.md)). The preview paints each class in its color. The single-color STL has one closed Terrain solid.

| Element | Default shape | Notes |
| --- | --- | --- |
| Water | Recessed 0.6 mm | Lake and pond areas, and rivers and canals as lines 1.2 mm wide. Streams are left out. |
| Forest | Raised 0.3 mm | Wood landcover. |
| Towns | Raised 0.8 mm | Residential, commercial, retail, and industrial land use, and buildings. Roads inside a town stay lower, so streets read as channels. |
| Roads | Raised 0.5 mm, 1 mm wide, wider for bigger roads | Main roads by default (motorway to tertiary, 1.33× for the big ones). A setting adds minor and service roads (0.67×). Tunnels are left out. |
| Paths | Raised 0.4 mm, 0.8 mm wide | Tracks and paths. Off by default, and capped to the 80 longest. The app says how many it kept. |

Priority from low to high: Terrain, Forest, Towns, Water, Paths, Roads. A higher class covers a lower one, so a road crosses a lake. The Trail crosses water as a bridge: its top stays at the surface without the recess, and its sides reach down into the recess. Farmland and grass stay plain Terrain. The outer ring of the mesh stays plain, so the walls of the print stay straight.

Every Element has a switch, a height or depth, and a color. Roads, Water, and Paths have a width, and roads have a detail setting. The map tile zoom is the highest zoom, up to 14, that fits the tile budget (64 tiles by default). The mesh spacing defaults to 0.3 mm, so a 150 mm hexagon exports about 0.76 million triangles and a file of about 38 MB. A map tile that fails to load leaves its part of the map empty and shows a warning. The model still builds.

## Place names

Raised letters on the Terrain, with capitals about 3 mm tall, for towns and villages (bold) and for peaks (name plus elevation). The Name picker lists the towns and peaks found in the Map Area, sorted by importance, with a search field and All / None buttons. It ticks the 6 biggest towns and the 8 highest peaks by default, and the user can tick any other name. The app places each name on a flat spot away from the Trail and from other names. The list marks a name that does not fit.

## Start-finish marker

A dome marks the start and a short pillar marks the finish, at the ends of the Trail. Both are 3 mm wide, and the pillar rises 3 mm above the Terrain. The shapes sink into the Terrain so they fuse with it. If the two ends are closer than the merge distance on the print (3 mm by default), the app draws one combined marker at their midpoint: the pillar with a flat ring around its base, 0.5 mm clear of the pillar. The ring takes the start color and the pillar takes the finish color. The default colors are green for the start and red for the finish. Size, merge distance, and colors are editable.

## Settings and units

Settings persist in the browser (localStorage). Presets import and export as JSON. The UI is in English, uses metric units by default, and has an imperial toggle. All UI strings live in one catalog so translations are easy later. A single Base thickness setting (about 10 mm) replaces the earlier plinth height and minimum Terrain thickness.

## Data sources

Checked 2026-12-10 with curl from the origin `https://carseven.github.io`.

| Use | Service | Notes |
| --- | --- | --- |
| Terrain | Mapterhorn `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` | Terrarium-encoded 512 px WebP, CORS `*`, global 30 m, finer in some countries. Ocean tiles return 404. |
| Elements and Place names | OpenFreeMap TileJSON `https://tiles.openfreemap.org/planet` | OpenStreetMap vector tiles up to zoom 14, CORS `*`, no key. Layers used: `water`, `waterway`, `landcover`, `landuse`, `building` (zoom 13 and up), `transportation`, `place` (name, class, rank), `mountain_peak` (name, ele, rank). |

AWS Terrain Tiles send no CORS header, so the browser cannot read them. See [ADR 0002](adr/0002-mapterhorn-for-terrain.md). The public Overpass server refused our requests, so the app does not use Overpass. See [ADR 0004](adr/0004-openfreemap-for-elements.md).

Tile WebP images decode with WebCodecs `ImageDecoder`, with an `OffscreenCanvas` fallback. Browsers with fingerprint protection, such as Brave, can add noise to canvas reads. One flipped bit in the red channel of a Terrarium pixel is a 256 m error.

Credit Mapterhorn, OpenFreeMap, OpenMapTiles, and OpenStreetMap contributors in the web page and in the Paint Reference PNG, never on the print.

## Quality gate

Every exported Body is watertight: each edge touches exactly two faces. Vitest checks this automatically, and the app shows a mesh check result. Before each release, open one export in Bambu Studio for the A1 and confirm it slices without repair.

## Build order

1. **Done:** vertical slice. GPX in, then a hexagon or circle with Terrain, Base, and Trail, then STL out. It includes Statistics, editable settings saved in the browser, a printer bed warning, and a smooth Trail.
2. **Done:** Title, Nameplate (hexagon and circle), Base thickness, Relief multiplier, and the Start-finish marker.
3. **Done:** Elements (Water, Forest, Towns, Roads, Paths), with the finer mesh. Place names are next.
4. Place names and the Name picker.
5. Multi-color 3MF export, and the Paint Reference PNG.
6. Preset import and export as JSON, and map zoom and pan.

## Later

- Frame or shadow-box presets, and a printed frame.
- Maps without a Track, using a drawn Map Area.
- Offline GeoTIFF elevation.
- TCX and FIT input.
- Own labels placed on the map by the user.
- Spanish and Catalan translations.

## Open items

Defaults the user did not confirm in the interview. Check them against `src/config/defaults.ts` and adjust.

- Shape defaults to a hexagon.
- Export mode defaults to Single-color. Water, Forest, Towns, and Roads default to on, and Paths to off.
- Trail height and width, and the Nameplate slope, arc, and text size.
- Moving-speed threshold and elevation smoothing window.
- Hex colors for Terrain, Trail, Water, Forest, Towns, Roads, Paths, and the markers.

Technical items for the next steps:

- Which Bambu Studio 3MF metadata assigns a filament to each Body. Run a spike with an A1 export.
- The bundled font (Inter Bold, SIL Open Font License) is decided. Glyph outlines come from `opentype.js` (MIT) and `earcut` (ISC) triangulates them. opentype.js text shaping fails on Inter, so the app lays out the text itself.
- The vector tile zoom that matches the print resolution, and how to merge houses into built-up areas.
- Slice a real export in Bambu Studio. The slice has only passed the in-app and Vitest mesh checks so far.
