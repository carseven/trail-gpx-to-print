import { describe, expect, it } from 'vitest'
import { GpxError, parseGpx } from './gpx'

const wrap = (body: string) => `<?xml version="1.0"?><gpx version="1.1" creator="test">${body}</gpx>`

describe('parseGpx', () => {
  it('merges every segment of every track in order', () => {
    const xml = wrap(`
      <trk><name>Loop</name>
        <trkseg><trkpt lat="42.0" lon="1.0"><ele>100</ele><time>2026-01-01T10:00:00Z</time></trkpt>
                <trkpt lat="42.1" lon="1.0"/></trkseg>
        <trkseg><trkpt lat="42.2" lon="1.1"/></trkseg>
      </trk>
      <trk><trkseg><trkpt lat="42.3" lon="1.2"/></trkseg></trk>`)
    const gpx = parseGpx(xml)
    expect(gpx.kind).toBe('track')
    expect(gpx.name).toBe('Loop')
    expect(gpx.points.map((p) => p.lat)).toEqual([42.0, 42.1, 42.2, 42.3])
    expect(gpx.points[0]).toMatchObject({ ele: 100, timeMs: Date.parse('2026-01-01T10:00:00Z') })
    expect(gpx.points[1]?.ele).toBeUndefined()
  })

  it('falls back to route points when the file has no track, and ignores waypoints', () => {
    const xml = wrap(`
      <wpt lat="1" lon="1"/>
      <rte><rtept lat="42.0" lon="1.0"/><rtept lat="42.5" lon="1.5"/></rte>`)
    const gpx = parseGpx(xml)
    expect(gpx.kind).toBe('route')
    expect(gpx.points).toHaveLength(2)
  })

  it('rejects files without usable points', () => {
    expect(() => parseGpx(wrap('<wpt lat="1" lon="1"/>'))).toThrow(GpxError)
    expect(() => parseGpx('<kml/>')).toThrow(GpxError)
    expect(() => parseGpx('<trkpt')).toThrow(GpxError)
  })

  it('skips points with invalid coordinates', () => {
    const xml = wrap(`<trk><trkseg>
      <trkpt lat="abc" lon="1"/><trkpt lat="42" lon="1"/><trkpt lat="43" lon="1"/><trkpt lat="95" lon="1"/>
    </trkseg></trk>`)
    expect(parseGpx(xml).points).toHaveLength(2)
  })
})
