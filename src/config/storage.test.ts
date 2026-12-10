import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './defaults'
import { loadSettings } from './storage'

const storage = (value: string | null) => ({ getItem: () => value })

describe('loadSettings', () => {
  it('returns the defaults when nothing is saved or the save is damaged', () => {
    expect(loadSettings(storage(null))).toEqual(DEFAULT_SETTINGS)
    expect(loadSettings(storage('{not json'))).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps saved values and fills settings added since the save', () => {
    const saved = { shape: { kind: 'circle', sizeMm: 200 }, units: 'imperial' }
    const settings = loadSettings(storage(JSON.stringify(saved)))
    expect(settings.shape).toEqual({ ...DEFAULT_SETTINGS.shape, kind: 'circle', sizeMm: 200 })
    expect(settings.units).toBe('imperial')
    expect(settings.trail).toEqual(DEFAULT_SETTINGS.trail)
  })

  it('ignores saved values of the wrong type', () => {
    const settings = loadSettings(storage(JSON.stringify({ shape: { sizeMm: 'big' }, base: 5 })))
    expect(settings.shape.sizeMm).toBe(DEFAULT_SETTINGS.shape.sizeMm)
    expect(settings.base).toEqual(DEFAULT_SETTINGS.base)
  })

  it('drops settings that no longer exist and fills the new ones', () => {
    const old = { plinth: { heightMm: 8 }, label: { enabled: true }, terrain: { minThicknessMm: 1, color: '#112233' } }
    const settings = loadSettings(storage(JSON.stringify(old))) as unknown as Record<string, Record<string, unknown>>
    expect(settings.plinth).toBeUndefined()
    expect(settings.label).toBeUndefined()
    expect(settings.terrain!.minThicknessMm).toBeUndefined()
    expect(settings.terrain!.color).toBe('#112233')
    expect(settings.terrain!.reliefMultiplier).toBe(1)
    expect(settings.base).toEqual({ thicknessMm: 10 })
    expect(settings.nameplate!.enabled).toBe(true)
  })

  it('accepts a manual exaggeration factor but not an invalid one', () => {
    expect(loadSettings(storage(JSON.stringify({ terrain: { exaggeration: 2.5 } }))).terrain.exaggeration).toBe(2.5)
    expect(loadSettings(storage(JSON.stringify({ terrain: { exaggeration: -1 } }))).terrain.exaggeration).toBe('auto')
  })
})
