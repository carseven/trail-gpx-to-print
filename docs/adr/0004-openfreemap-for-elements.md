# OpenFreeMap vector tiles for Water, Forest, and Roads

Elements come from OpenFreeMap vector tiles (OpenStreetMap data). They are free, need no key, send CORS headers, and arrive in tile-sized, pre-simplified pieces.

## Considered options

- Overpass API: precise, but large areas time out and public servers limit use. It stays as a fallback.

## Consequences

Tile generalisation limits detail at low zoom. Choose the tile zoom from the print size.
