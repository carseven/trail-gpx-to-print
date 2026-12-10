# Elements are height offsets in the Terrain surface

Water, Forest, Towns, Roads, and Paths change the height of the one Terrain solid. They are not separate solids. A class mask is drawn on a grid in print millimetres, and each Terrain vertex moves up or down by the offset of its class. The viewer colors the vertices by class, so the single-color preview can show the painting guide.

## Considered options

- One solid per Element: simple to color in a 3MF, but the single-color STL then holds hundreds of thin overlapping shells. Slicers merge them slowly and can leave gaps or ghost walls where a road crosses a river.
- Boolean operations between Element and Terrain meshes: exact, but too slow and fragile in the browser for tens of thousands of features.

## Consequences

The mesh stays closed by construction, so the single-color STL is one closed Terrain solid, plus the Trail, the markers, and the Nameplate. Element edges are as sharp as the mesh spacing, so the default spacing drops to 0.3 mm and the STL grows to about 38 MB for a 150 mm hexagon. The multi-color 3MF export has to split the Terrain by class later. The Trail rides on a copy of the surface without the water recess, so it crosses a river as a bridge.
