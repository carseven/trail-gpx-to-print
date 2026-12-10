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
The complete printable object: Plinth, Terrain, Trail, and any enabled Elements and Label.
_Avoid_: map, print, tile

**Body**:
One separately exported solid of a Model. Bodies never overlap.
_Avoid_: part, object, mesh

**Shape**:
The outline of the Model seen from above: circle or hexagon.
_Avoid_: outline, footprint

**Plinth**:
The constant-height base under the Terrain. Its side wall carries the Label.
_Avoid_: base, pedestal, shell

**Terrain**:
The relief surface above the Plinth, shaped by elevation data.
_Avoid_: heightmap, ground

**Trail**:
The raised ridge on the Terrain that follows the Track. The user paints it orange.
_Avoid_: path, line, route

**Element**:
An optional map feature with its own Body: Water, Forest, or Roads.
_Avoid_: layer, feature

**Label**:
The text on the Plinth wall: a title plus selected Statistics.
_Avoid_: caption, text band

**Relief**:
The height difference between the lowest and the highest Terrain point in the Model.
_Avoid_: amplitude

**Vertical exaggeration**:
The factor that scales Terrain heights against the horizontal scale.
_Avoid_: elevation scale, z-scale

### Printing

**Single-color mode**:
The export merges all Bodies into one STL for one filament. The user paints the print later.

**Multi-color mode**:
The export keeps each Body separate in one 3MF, each with its own Color Slot.

**Color Slot**:
The filament color assigned to a Body.
_Avoid_: AMS slot, material, extruder

**Reference colors**:
The Body colors shown in the preview as a painting guide while in Single-color mode. They never reach the export.

**Paint Reference**:
A PNG with a top view in Reference colors and a legend of color swatches with hex codes.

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
