import { parse } from 'opentype.js'
import fontData from '../assets/fonts/Inter-Bold.woff?inline'
import { createTextFont, type TextFont } from './text'

// The bundled font, decoded from an inlined data URL so tests need no file access. The app loads the same file over HTTP in the worker.
export function loadTestFont(): TextFont {
  const bytes = Uint8Array.from(atob(fontData.slice(fontData.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  return createTextFont(parse(bytes.buffer))
}
