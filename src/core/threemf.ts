import { strToU8, zipSync } from 'fflate'
import type { TriMesh } from './types'

export interface ThreeMfPiece {
  name: string
  // The piece color as #RRGGBB. Slicers that read colors from the file show the piece in it.
  color: string
  mesh: TriMesh
}

export interface Placement {
  x: number
  y: number
  z: number
}

function boxOf(mesh: TriMesh) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < mesh.positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = mesh.positions[i + k]!
      if (v < min[k]!) min[k] = v
      if (v > max[k]!) max[k] = v
    }
  }
  return { min, max }
}

// Puts every piece on the bed with its lowest point at z = 0, in rows, with a space between pieces. A piece that is higher
// at one end, such as the Trail strip, then touches the bed at its lowest point. When all pieces fit, the group sits in the
// middle of the bed. Otherwise it starts at the corner, and the slicer can arrange the pieces.
export function layoutOnBed(meshes: TriMesh[], bed: { x: number; y: number }, spacingMm = 8): Placement[] {
  const boxes = meshes.map(boxOf)
  const margin = spacingMm
  const placements: Placement[] = []
  let x = margin
  let y = margin
  let rowHeight = 0
  let usedX = 0
  let usedY = 0
  boxes.forEach(({ min, max }) => {
    const width = max[0]! - min[0]!
    const depth = max[1]! - min[1]!
    if (x > margin && x + width > bed.x - margin) {
      x = margin
      y += rowHeight + spacingMm
      rowHeight = 0
    }
    placements.push({ x: x - min[0]!, y: y - min[1]!, z: -min[2]! })
    x += width + spacingMm
    rowHeight = Math.max(rowHeight, depth)
    usedX = Math.max(usedX, x - spacingMm)
    usedY = Math.max(usedY, y + rowHeight)
  })
  // Centre the group when it fits inside the margins.
  if (usedX + margin <= bed.x && usedY + margin <= bed.y) {
    const shiftX = (bed.x - (usedX - margin)) / 2 - margin
    const shiftY = (bed.y - (usedY - margin)) / 2 - margin
    for (const p of placements) {
      p.x += shiftX
      p.y += shiftY
    }
  }
  return placements
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' +
  '</Types>'

const RELATIONSHIPS =
  '<?xml version="1.0" encoding="UTF-8"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>' +
  '</Relationships>'

// One 3MF file with every piece as its own object, named and colored. `placements` move each object on the build plate.
export function encode3mf(pieces: ThreeMfPiece[], placements: Placement[], title: string): Uint8Array<ArrayBuffer> {
  const xml: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    `<metadata name="Title">${escape(title)}</metadata>`,
    '<resources>',
    '<basematerials id="1">',
    ...pieces.map((p) => `<base name="${escape(p.name)}" displaycolor="${escape(p.color.toUpperCase())}FF"/>`),
    '</basematerials>',
  ]
  pieces.forEach((piece, index) => {
    const { positions, indices } = piece.mesh
    xml.push(`<object id="${index + 2}" type="model" name="${escape(piece.name)}" pid="1" pindex="${index}"><mesh><vertices>`)
    for (let i = 0; i < positions.length; i += 3) {
      xml.push(`<vertex x="${positions[i]!.toFixed(3)}" y="${positions[i + 1]!.toFixed(3)}" z="${positions[i + 2]!.toFixed(3)}"/>`)
    }
    xml.push('</vertices><triangles>')
    for (let i = 0; i < indices.length; i += 3) xml.push(`<triangle v1="${indices[i]}" v2="${indices[i + 1]}" v3="${indices[i + 2]}"/>`)
    xml.push('</triangles></mesh></object>')
  })
  xml.push('</resources><build>')
  placements.forEach((p, index) => {
    xml.push(`<item objectid="${index + 2}" transform="1 0 0 0 1 0 0 0 1 ${p.x.toFixed(3)} ${p.y.toFixed(3)} ${p.z.toFixed(3)}"/>`)
  })
  xml.push('</build></model>')
  // A copy in a plain ArrayBuffer, which a Blob accepts.
  return new Uint8Array(
    zipSync({
      '[Content_Types].xml': strToU8(CONTENT_TYPES),
      '_rels/.rels': strToU8(RELATIONSHIPS),
      '3D/3dmodel.model': strToU8(xml.join('\n')),
    }),
  )
}
