import { decodeTerrarium, TILE_SIZE, type TileFetcher } from './dem'

export const terrainTileUrl = (z: number, x: number, y: number) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`

interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

// WebCodecs decodes without a canvas. Browsers that add noise to canvas reads, such as Brave, would corrupt elevations.
async function decodeWithImageDecoder(blob: Blob): Promise<Pixels | null> {
  if (typeof ImageDecoder === 'undefined') return null
  try {
    const decoder = new ImageDecoder({
      data: blob.stream(),
      type: 'image/webp',
      colorSpaceConversion: 'none',
    })
    const { image } = await decoder.decode()
    const width = image.displayWidth
    const height = image.displayHeight
    const buffer = new Uint8ClampedArray(width * height * 4)
    await image.copyTo(buffer, { format: 'RGBA' })
    image.close()
    decoder.close()
    return { data: buffer, width, height }
  } catch {
    return null
  }
}

async function decodeWithCanvas(blob: Blob): Promise<Pixels> {
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('This browser cannot read elevation tiles.')
  context.drawImage(bitmap, 0, 0)
  const image = context.getImageData(0, 0, bitmap.width, bitmap.height)
  bitmap.close()
  return { data: image.data, width: image.width, height: image.height }
}

async function fetchAndDecode(z: number, x: number, y: number): Promise<Float32Array | null> {
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(terrainTileUrl(z, x, y))
      if (response.status === 404) return null
      if (!response.ok) throw new Error(`Elevation tile ${z}/${x}/${y} failed with HTTP ${response.status}.`)
      const blob = await response.blob()
      const pixels = (await decodeWithImageDecoder(blob)) ?? (await decodeWithCanvas(blob))
      if (pixels.width !== TILE_SIZE || pixels.height !== TILE_SIZE) {
        throw new Error(`Elevation tile ${z}/${x}/${y} is ${pixels.width}×${pixels.height}, not ${TILE_SIZE}×${TILE_SIZE}.`)
      }
      return decodeTerrarium(pixels.data)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Elevation tile download failed.')
}

// Keeps recent tiles in memory, so changing a setting does not decode them again.
export function createTileFetcher(maxCached = 48): TileFetcher {
  const cache = new Map<string, Promise<Float32Array | null>>()
  return (z, x, y) => {
    const key = `${z}/${x}/${y}`
    const hit = cache.get(key)
    if (hit) {
      cache.delete(key)
      cache.set(key, hit)
      return hit
    }
    const pending = fetchAndDecode(z, x, y)
    pending.catch(() => cache.delete(key))
    cache.set(key, pending)
    while (cache.size > maxCached) cache.delete(cache.keys().next().value!)
    return pending
  }
}
