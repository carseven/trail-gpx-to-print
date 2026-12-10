# Spec

Settled in a design interview on 2026-12-10. Terms follow [GLOSSARY.md](../GLOSSARY.md). Numeric defaults live in [src/config/defaults.ts](../src/config/defaults.ts) and are not repeated here.

## Goal

A personal web tool. The user loads a GPX file and gets a 3D-printable Model: a standing hexagon or circle that looks like a miniature of the real map. It has Terrain, a raised Trail, start and finish markers, and a trophy-style Nameplate on the Base. The primary use is one color, painted later. A single-extruder mode splits the Model into pieces for printers with one color at a time. The idea follows TrailPrint3D. The code is written from scratch, and Premium, puzzle, and medal features are out of scope.

## Principles

- **Editable defaults.** Every parameter has a default and a UI control. Suggest a default for any new parameter.
- **Client-side only.** No backend and no account. The GPX file stays in the browser. Third-party services receive tile coordinates only.
- **Printer-aware.** The Printer Profile defaults to a Bambu Lab A1 and is editable for any printer.
- **Real, not abstract.** Show real map features at printable size. Use no abstract markers, no legend, and no feature that needs an unreliable data service.

## Pipeline

1. **Read the GPX.** Use all track segments of all tracks, merged in order. Fall back to Route points with a warning. Ignore waypoints. Follow the Track with no snapping to known paths. Smooth it at print scale and round bends tighter than the ridge, so switchbacks and GPS jitter become a smooth line (see [ADR 0003](adr/0003-trail-follows-track-height-from-terrain.md)).
2. **Fit the Map Area.** A GPX is required. Fit the area to the Track with padding. The user can rotate it and change the padding. Zoom and pan come later. Maps without a Track come later.
3. **Build the Terrain** from elevation tiles. Treat missing ocean tiles as sea level. Set the Trail height from the Terrain, never from GPX elevation.
4. **Assemble the Model.** The Base is one solid block with no seam. The Terrain rises above the Base thickness. The Nameplate is part of one wall of the Base (see [Nameplate](#nameplate)). The Trail is a raised ridge on the Terrain that follows the printed Terrain surface. In single-color mode the Trail and the markers sink slightly into the Terrain so they fuse with it. Multi-color mode makes each Body fill volume the Terrain Body gives up, so Bodies never overlap.
5. **Preview** in 3D with shaded relief and the Trail in orange. The preview uses no external map imagery.
6. **Export** by mode.
   - Single-color: one merged STL.
   - Single Extruder Mode: one 3MF with every Piece as its own object. See [Single Extruder Mode](#single-extruder-mode).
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
- **Fitting.** With "Fit the text to the plate" on (the default), the text size is the largest size. A value row that is too wide breaks between its values onto more lines. When the text does not fit the plate, the first of these steps that works wins:
  1. All the text shrinks together, down to value rows of 2.2 mm.
  2. The plate gets a flatter slope, down to 5°, so it is longer. The Base thickness and the front edge stay as they are. This is the fix for a small model with a thin Base, where the plate is short.
  3. The text shrinks further, down to value rows of 1 mm, on the steepest slope that works. Value rows below 2.2 mm get a warning, because they may not print well.

  Changes to the slope get a notice. With the option off, the text keeps the exact text size and the slope, and any overflow is only a warning. All value lines always share one size. A single value wider than the plate ends with "…" and a warning.
- **Contents.** The Title starts as the GPX name and is editable. Each value (distance, Elevation gain, Elevation loss, maximum elevation, time) has a checkbox and editable text. Unchecked values disappear and the rest re-centre.
- **Long titles.** A Title that does not fit shrinks to 65% of its size (never below 3 mm), then wraps to two lines, then ends with "…" and a warning.
- **Colors.** The Nameplate text is its own Body in multi-color mode. Its default color is black (`#111111`), so it reads clearly on the grey plate. The plate itself uses the Base color.

## Single Extruder Mode

For a printer that prints one color at a time. The idea follows the mode of the same name in TrailPrint3D. The export is one 3MF with every Piece as its own named and colored object. The user prints each Piece in its own filament, then glues the Trail strip and the Letters into their Cutouts. See [ADR 0009](adr/0009-single-extruder-pieces-with-boolean-cuts.md).

- **Pieces.** The Map piece always exists. It holds the Terrain, the Base, and the Nameplate, in the Terrain color. The Trail strip and the Letters are separate Pieces by default, and each has a switch. A Piece that is switched off, or that cannot be cut, stays fused into the Map piece.
- **Markers.** The start and finish markers are part of the Trail strip, so one glued Piece carries the whole Trail. Each marker has a round foot down to the floor of its Cutout, and the Map piece has a round Cutout for it. A shared ring and pillar of a circular route are one solid with the strip. When the Trail strip is not separate, the markers stay in the Map piece.
- **Cutouts.** The Trail strip sits in a groove, and each letter sits in a recess in the plate. The cuts are 3D boolean operations in the geometry engine Manifold, which loads only when this mode is on. The Cutout is 1 mm deep. The Fit gap is 0.2 mm on every side of a Piece, and also at the two ends of the groove. A Piece rests 0.05 mm above the floor of its Cutout. The Trail strip is as high above the Terrain as the Trail height setting says. The Letters stand as high above the plate as the letter height says.
- **Plate recess depth.** The plate is a wedge, thin at the front. The recess depth shrinks so that at least 0.4 mm of plate stays under the lowest line of text. When even 0.4 mm of recess does not fit, the letters stay fused into the Map piece and the app says why.
- **Layout.** Each Piece lies on the bed with its lowest point at z = 0, in rows with 8 mm between Pieces. The group sits in the middle of the bed when everything fits. Otherwise it starts at the corner, and the slicer can arrange the Pieces. The Letters lie flat. The Trail strip follows the relief, so it touches the bed at its lowest point and needs supports. The UI says so.
- **Preview.** The exploded preview lifts the Trail strip and the Letters out of their Cutouts, so the user can check the fit. A switch turns it off.
- **Path smoothness.** In this mode the Trail path stays smooth enough for the wider groove, so the groove has no folds in tight bends.
- **Settings.** Trail strip and Letters switches, Fit gap, Cutout depth, Exploded preview, and the height above the Cutout floor (under More settings).
- **Quality.** Every Piece is a closed solid. Vitest checks that Pieces do not overlap, that the strip has room on every side, and that the fallbacks work.

## Start-finish marker

A dome marks the start and a short pillar marks the finish, at the ends of the Trail. Both are 3 mm wide, and the pillar rises 3 mm above the Terrain. The shapes sink into the Terrain so they fuse with it. If the two ends are closer than the merge distance on the print (3 mm by default), the app draws one combined marker at their midpoint: the pillar with a flat ring around its base, 0.5 mm clear of the pillar. The ring takes the start color and the pillar takes the finish color. The default colors are green for the start and red for the finish. Size, merge distance, and colors are editable.

## Settings and units

Settings persist in the browser (localStorage). Presets import and export as JSON. The UI is in English, uses metric units by default, and has an imperial toggle. All UI strings live in one catalog so translations are easy later. A single Base thickness setting (about 10 mm) replaces the earlier plinth height and minimum Terrain thickness.

## Data sources

Checked 2026-12-10 with curl from the origin `https://carseven.github.io`.

| Use | Service | Notes |
| --- | --- | --- |
| Terrain | Mapterhorn `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` | Terrarium-encoded 512 px WebP, CORS `*`, global 30 m, finer in some countries. Ocean tiles return 404. |

AWS Terrain Tiles send no CORS header, so the browser cannot read them. See [ADR 0002](adr/0002-mapterhorn-for-terrain.md).

Tile WebP images decode with WebCodecs `ImageDecoder`, with an `OffscreenCanvas` fallback. Browsers with fingerprint protection, such as Brave, can add noise to canvas reads. One flipped bit in the red channel of a Terrarium pixel is a 256 m error.

Credit Mapterhorn in the web page and in the Paint Reference PNG, never on the print.

## Quality gate

Every exported Body is watertight: each edge touches exactly two faces. Vitest checks this automatically, and the app shows a mesh check result. Before each release, open one export in Bambu Studio for the A1 and confirm it slices without repair.

## Build order

1. **Done:** vertical slice. GPX in, then a hexagon or circle with Terrain, Base, and Trail, then STL out. It includes Statistics, editable settings saved in the browser, a printer bed warning, and a smooth Trail.
2. **Done:** Title, Nameplate (hexagon and circle), Base thickness, Relief multiplier, and the Start-finish marker.
3. **Done:** Single Extruder Mode: separate Pieces in one 3MF, for printers that print one color at a time.
4. Multi-color 3MF export, and the Paint Reference PNG.
5. Preset import and export as JSON, and map zoom and pan.

## Later

- Real map features (towns with buildings, roads, forest, water) and Place names with a Name picker. The data source decision and the no-legend rule are in [ADR 0004](adr/0004-openfreemap-for-elements.md) and [ADR 0008](adr/0008-real-map-features-no-legend.md). A first attempt as height changes in the Terrain looked jagged at 0.5 mm spacing, and a second as separate solids hit non-closed meshes on real tiles, so the user paused the feature.
- Frame or shadow-box presets, and a printed frame.
- Maps without a Track, using a drawn Map Area.
- Offline GeoTIFF elevation.
- TCX and FIT input.
- Own labels placed on the map by the user.
- Spanish and Catalan translations.

## Open items

Defaults the user did not confirm in the interview. Check them against `src/config/defaults.ts` and adjust.

- Shape defaults to a hexagon.
- Export mode defaults to Single-color.
- Trail height and width, and the Nameplate slope, arc, and text size.
- Moving-speed threshold and elevation smoothing window.
- Hex colors for Terrain, Trail, and the markers.

Technical items for the next steps:

- Which Bambu Studio 3MF metadata assigns a filament to each Body. Run a spike with an A1 export. The Single Extruder 3MF carries names and display colors only, and its import into Bambu Studio is not verified yet.
- The bundled font (Inter Bold, SIL Open Font License) is inlined in the app, so it loads without the network. Glyph outlines come from `opentype.js` (MIT) and `earcut` (ISC) triangulates them. opentype.js text shaping fails on Inter, so the app lays out the text itself.
- Slice a real export in Bambu Studio. The slice has only passed the in-app and Vitest mesh checks so far.
