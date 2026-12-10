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
    const settings = loadSettings(storage(JSON.stringify({ shape: { sizeMm: 'big' }, plinth: 5 })))
    expect(settings.shape.sizeMm).toBe(DEFAULT_SETTINGS.shape.sizeMm)
    expect(settings.plinth).toEqual(DEFAULT_SETTINGS.plinth)
  })

  it('accepts a manual exaggeration factor but not an invalid one', () => {
    expect(loadSettings(storage(JSON.stringify({ terrain: { exaggeration: 2.5 } }))).terrain.exaggeration).toBe(2.5)
    expect(loadSettings(storage(JSON.stringify({ terrain: { exaggeration: -1 } }))).terrain.exaggeration).toBe('auto')
  })
})
