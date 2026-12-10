import { parse } from 'opentype.js'
import fontData from '../assets/fonts/Inter-Bold.woff?inline'
import { createTextFont, type TextFont } from './text'

// The bundled font is inlined in the app as a data URL, so loading it needs no network request and cannot fail with the connection.
export function loadBundledFont(): TextFont {
  const bytes = Uint8Array.from(atob(fontData.slice(fontData.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  return createTextFont(parse(bytes.buffer))
}
