# Single Extruder Mode cuts Pieces with boolean operations in Manifold

Single Extruder Mode needs real cutouts: a groove in the map for the Trail strip, and recesses in the plate for the letters, each wider than its Piece by the Fit gap. The app cuts them with Manifold, a geometry library for closed solids. It runs as a 600 KB WebAssembly file in the worker, and it loads only when the mode is on. It is open source (Apache-2.0). Every result is a closed solid, so a slicer never has to repair it.

The Pieces export as one 3MF, with each Piece as its own named and colored object, because Bambu Studio, OrcaSlicer, and PrusaSlicer all read it and keep the Pieces apart. The 3MF writer is small and custom, with `fflate` for the zip.

## Considered options

- Carve the groove into the Terrain heights, as the first map-feature attempt did: the edge of the groove follows the mesh grid, so it looks jagged, and the Fit gap cannot be exact.
- A JavaScript CSG library for meshes: not guaranteed to give closed solids, and slow on a 300 000 triangle Terrain.
- One STL per Piece in a zip: the user loses nothing in the slicer, but each STL needs its own import, and the Pieces carry no names or colors.

## Consequences

The Terrain mesh is an input to a boolean operation, so it must be a closed solid. The Trail path is smoothed for the wider groove in this mode, so the groove has no folds. Manifold work happens only in this mode, so the default mode keeps its small download. The Trail strip follows the relief and needs supports when it prints.
