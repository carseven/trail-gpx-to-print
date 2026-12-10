# Trail follows the Track, height comes from the Terrain

The Trail follows the recorded Track points exactly, with no snapping to known paths, because a hike can cross rock or open ground. Its height comes from the Terrain surface, never from GPX elevation. GPX elevation drives only the Elevation gain and loss statistics.

GPX elevation is noisy and rarely matches the elevation tiles. Using it for the Trail would make the ridge float above or sink into the Terrain.

## Consequences

The Trail follows the Terrain by construction. A Route is a fallback only, because its sparse points give straight lines.
