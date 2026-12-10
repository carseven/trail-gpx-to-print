# Trail GPX to Print

A web app that turns a recorded GPX Track into a 3D-printable relief Model. The vocabulary below is the single source for names in code, UI text, and docs.

## Language

### Input

**Track**:
The recorded sequence of GPS points in a GPX file. The Trail follows it point by point, even across rock or off-path ground.
_Avoid_: path, route, line

**Route**:
A planned path in a GPX file, made of sparse points. The app uses it only when a file has no Track.
_Avoid_: track (a Route is planned, not recorded)

**Map Area**:
The geographic region a Model shows. The app fits it to the Track.
_Avoid_: bounding box, extent, viewport

### Model

**Model**:
The complete printable object: Base, Nameplate, Terrain, Trail, and Start-finish marker.
_Avoid_: map, print, tile

**Body**:
One separately exported solid of a Model. Bodies never overlap.
_Avoid_: part, object, mesh

**Shape**:
The outline of the Model seen from above: circle or hexagon.
_Avoid_: outline, footprint

**Base**:
The solid block under the lowest Terrain point, with a flat bottom. Its thickness is the Base thickness.
_Avoid_: plinth, pedestal, shell

**Nameplate**:
The sloped plate on one wall of the Base, by default the wall nearest the start of the Track. It carries the Title and the chosen Statistics as raised text. It is straight on a hexagon and follows the curve on a circle.
_Avoid_: label, caption, plaque

**Title**:
The editable name of the route. It starts as the GPX name and appears on the Nameplate.
_Avoid_: heading, route name

**Terrain**:
The relief surface above the Base, shaped by elevation data.
_Avoid_: heightmap, ground

**Trail**:
The raised ridge on the Terrain that follows the Track. The user paints it orange.
_Avoid_: path, line, route

**Start-finish marker**:
The marker at the ends of the Trail. A route whose two ends meet gets one combined marker.
_Avoid_: pin, flag, waypoint

**Element** (not built yet):
An optional real-world map feature, such as towns, roads, forest, or water. Features too small to print are widened to a printable minimum or left out.
_Avoid_: layer, feature, marker

**Place name** (not built yet):
The name of a town, village, or peak, printed as raised letters on the Terrain. The user picks which names to include.
_Avoid_: label, annotation

**Relief**:
The height difference between the lowest and the highest Terrain point in the Model.
_Avoid_: amplitude

**Vertical exaggeration**:
The factor that scales Terrain heights against the horizontal scale.
_Avoid_: elevation scale, z-scale

**Relief multiplier**:
A user factor applied on top of the Vertical exaggeration.
_Avoid_: height scale

### Printing

**Single-color mode**:
The export merges all Bodies into one STL for one filament. The user paints the print later.

**Single Extruder Mode**:
The export cuts the Model into Pieces for a printer that prints one color at a time. The user prints each Piece alone and glues the Pieces together. It is a separate export mode from Single-color mode and from Multi-color mode.
_Avoid_: separate mode, split mode

**Piece**:
One part that prints on its own in Single Extruder Mode: the Map piece, the Trail strip, and the Letters. The Map piece holds the Terrain, the Base, and the Nameplate. The Trail strip carries the start and finish markers.
_Avoid_: part, body (a Body is an overlapping solid in Single-color mode)

**Cutout**:
The groove or recess in the Map piece where another Piece sits. It is as deep as the Cutout depth and wider than the Piece by the Fit gap.
_Avoid_: slot, pocket

**Fit gap**:
The free space between a Piece and the wall of its Cutout, on every side, so the Piece fits after printing.
_Avoid_: tolerance, clearance

**Multi-color mode**:
The export keeps each Body separate in one 3MF, each with its own Color Slot.

**Color Slot**:
The filament color assigned to a Body.
_Avoid_: AMS slot, material, extruder

**Reference colors**:
The Body colors shown in the preview as a painting guide while in Single-color mode. They never reach the export.

**Paint Reference**:
A PNG with a top view in Reference colors, like a printed map, with Place names and no legend.
_Avoid_: legend, key

**Printer Profile**:
The machine limits the Model is checked against: bed size, nozzle size, minimum line width, and maximum colors.
_Avoid_: printer settings

**Preset**:
A saved set of settings that the user exports and imports as JSON.

### Statistics

**Elevation gain** and **Elevation loss**:
The total climb and descent of the Track. Smoothing and a threshold remove GPS noise.
_Avoid_: ascent, descent, elevation delta

**Moving time**:
The time the Track spends above a minimum speed.
_Avoid_: active time

**Elapsed time**:
The time from the first to the last Track point.
_Avoid_: duration, total time
