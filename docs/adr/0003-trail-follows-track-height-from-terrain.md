# Trail follows the Track, smoothed at print scale, height from the Terrain

The Trail follows the recorded Track points, with no snapping to known paths, because a hike can cross rock or open ground. At print scale 1 mm is tens of metres, so GPS jitter and switchbacks would fold the ridge into spikes. The path is therefore simplified, spaced evenly, smoothed with a Gaussian of `trail.smoothingMm`, and rounded so no bend is tighter than the ridge width. The ridge height along the path is smoothed the same way. Setting the smoothing to zero keeps every wiggle that still fits the ridge.

The Trail height comes from the Terrain surface, never from GPX elevation. GPX elevation is noisy and rarely matches the elevation tiles. GPX elevation drives only the Elevation gain and loss statistics.

## Consequences

The Trail follows the Terrain by construction. Switchbacks tighter than the ridge flatten into a smooth line. A Route is a fallback only, because its sparse points give straight lines.
