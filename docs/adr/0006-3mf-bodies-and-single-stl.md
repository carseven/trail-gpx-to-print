# One 3MF with non-overlapping Bodies, or one merged STL

Multi-color mode exports one 3MF with named Bodies and a Color Slot for each. Single-color mode exports one merged STL. Bodies never overlap, so a slicer never has to decide which color wins. Bambu Studio is the primary target, with a standard 3MF for OrcaSlicer and PrusaSlicer.

## Considered options

- OBJ with MTL: needs two files that must stay together.
- Overlapping Bodies that rely on slicer priority: slicers differ, so colors can mix.
- Separate STL files: slicers lose the relative positions.

## Consequences

Each Element carves the volume it occupies out of the Terrain Body. Assigning a filament to a Body needs Bambu-specific metadata, which a first spike must confirm.
