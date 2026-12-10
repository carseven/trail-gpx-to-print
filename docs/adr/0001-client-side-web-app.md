# Client-side web app in TypeScript

The reference product, TrailPrint3D, is a Blender add-on. This project is a static website built with TypeScript, React, and Vite, hosted on GitHub Pages. All work runs in the browser: GPX parsing, tile fetching, mesh generation in a Web Worker, and export. There is no backend. Nothing to install makes the tool easy to share, and the GPX file stays private.

## Considered options

- Blender add-on in Python: powerful meshing, but it needs a Blender install.
- Go CLI: simple to script, but it has no preview and no interactive settings.

## Consequences

- Every data service must send CORS headers.
- Mesh generation must fit the memory and time limits of a browser tab.
