# Sloped Nameplate on one solid Base

The Model stands on one solid Base. A sloped Nameplate, like a trophy plate, grows out of the front of the Base and carries the Title and the chosen Statistics as raised text. On a hexagon the plate is as wide as the front face. On a circle it follows the curve, with curved text. This replaces the text on a vertical plinth wall (ADR 0005) and the separate plinth and minimum-thickness settings: one Base thickness remains.

A sloped surface faces the viewer, so the text reads well from a shelf, and the slope prints without supports because it rises from the bed.

## Considered options

- Text on the vertical wall: the wall is only about 8 to 14 mm tall, which limits the letters, and the text faces sideways.
- Podium steps: strong trophy look, but two tiers add 12 mm all round and 6 mm of height.
- Text on a raised frame around the map: easy to print, but it takes 14 mm of map area on every side.
- Six faces with one fact each: the biggest letters, but the user must turn the print to read it.

## Consequences

The print is about 25 mm deeper at the front with the default 10 mm base. The plate has a thin 1 mm front edge, so it needs a minimum thickness. Curved text on a circle needs its own layout code, which maps flat letters onto the curved surface.
