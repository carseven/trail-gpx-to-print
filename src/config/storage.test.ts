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

  it('moves the old grey letter color to black and keeps a color the user chose', () => {
    const oldGrey = loadSettings(storage(JSON.stringify({ nameplate: { color: '#9e9e9e' } })))
    expect(oldGrey.nameplate.color).toBe(DEFAULT_SETTINGS.nameplate.color)
    expect(DEFAULT_SETTINGS.nameplate.color).toBe('#111111')
    expect(loadSettings(storage(JSON.stringify({ nameplate: { color: '#FFFFFF' } }))).nameplate.color).toBe('#FFFFFF')
  })

  it('falls back to the default plate placement for an unknown value', () => {
    expect(loadSettings(storage(JSON.stringify({ nameplate: { placement: 'left' } }))).nameplate.placement).toBe('start')
    expect(loadSettings(storage(JSON.stringify({ nameplate: { placement: 'front' } }))).nameplate.placement).toBe('front')
  })

  it('gives saves from before the town settings the new map feature defaults, and keeps newer ones', () => {
    const old = { elements: { water: { enabled: false, depthMm: 0.6, color: '#2F80ED' }, forest: { enabled: false } } }
    expect(loadSettings(storage(JSON.stringify(old))).elements).toEqual(DEFAULT_SETTINGS.elements)
    const edited = { elements: { towns: { enabled: false, heightMm: 1, color: '#000000' }, roads: { detail: 'all' } } }
    const settings = loadSettings(storage(JSON.stringify(edited)))
    expect(settings.elements.towns.enabled).toBe(false)
    expect(settings.elements.roads.detail).toBe('all')
    expect(loadSettings(storage(JSON.stringify({ elements: { towns: {}, roads: { detail: 'few' } } }))).elements.roads.detail).toBe('main')
  })

  it('keeps the Title size of a save from before the text size was one setting', () => {
    expect(loadSettings(storage(JSON.stringify({ nameplate: { titleSizeMm: 7, statSizeMm: 4 } }))).nameplate.textSizeMm).toBe(7)
    expect(loadSettings(storage(JSON.stringify({ nameplate: { titleSizeMm: 7, textSizeMm: 6 } }))).nameplate.textSizeMm).toBe(6)
  })

  it('accepts a manual exaggeration factor but not an invalid one', () => {
    expect(loadSettings(storage(JSON.stringify({ terrain: { exaggeration: 2.5 } }))).terrain.exaggeration).toBe(2.5)
    expect(loadSettings(storage(JSON.stringify({ terrain: { exaggeration: -1 } }))).terrain.exaggeration).toBe('auto')
  })
})
