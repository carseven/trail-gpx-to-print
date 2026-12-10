import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, OLD_NAMEPLATE_TEXT_COLOR, type Settings } from '../config/defaults'

const STORAGE_KEY = 'trail-gpx-to-print:settings:v1'

type Plain = Record<string, unknown>

const isPlain = (value: unknown): value is Plain =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// Keeps stored values that match the type of the default, so an old or damaged save never breaks the app.
function merge<T>(defaults: T, stored: unknown): T {
  if (!isPlain(defaults) || !isPlain(stored)) {
    return typeof stored === typeof defaults ? (stored as T) : defaults
  }
  const result: Plain = {}
  for (const key of Object.keys(defaults)) {
    result[key] = merge(defaults[key], stored[key])
  }
  return result as T
}

const isRoadDetail = (value: unknown) => value === 'main' || value === 'all'

export function loadSettings(storage: Pick<Storage, 'getItem'> = localStorage): Settings {
  const fresh = structuredClone(DEFAULT_SETTINGS)
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return fresh
    const stored: unknown = JSON.parse(raw)
    const merged = merge(fresh, stored)
    // The first map feature settings had no towns. They were never shown, so saves with them get the new defaults.
    if (!isPlain(stored) || !isPlain(stored.elements) || !isPlain(stored.elements.towns)) {
      merged.elements = structuredClone(fresh.elements)
    }
    if (!isRoadDetail(merged.elements.roads.detail)) merged.elements.roads.detail = fresh.elements.roads.detail
    const exaggeration = isPlain(stored) && isPlain(stored.terrain) ? stored.terrain.exaggeration : undefined
    merged.terrain.exaggeration =
      typeof exaggeration === 'number' && exaggeration > 0 ? exaggeration : exaggeration === 'auto' ? 'auto' : fresh.terrain.exaggeration
    // The size setting used to be two, one for the Title and one for the values. Keep the Title size from old saves.
    const oldTitleSize = isPlain(stored) && isPlain(stored.nameplate) ? stored.nameplate.titleSizeMm : undefined
    const hasTextSize = isPlain(stored) && isPlain(stored.nameplate) && typeof stored.nameplate.textSizeMm === 'number'
    if (!hasTextSize && typeof oldTitleSize === 'number' && oldTitleSize > 0) merged.nameplate.textSizeMm = oldTitleSize
    if (merged.nameplate.placement !== 'start' && merged.nameplate.placement !== 'front') {
      merged.nameplate.placement = fresh.nameplate.placement
    }
    // The letters used to default to the plate grey, which is hard to read. Move those saves to the new default.
    if (merged.nameplate.color.toUpperCase() === OLD_NAMEPLATE_TEXT_COLOR) merged.nameplate.color = fresh.nameplate.color
    return merged
  } catch {
    return fresh
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings())

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Storage can be full or blocked. The app still works without saving.
    }
  }, [settings])

  const update = useCallback((recipe: (draft: Settings) => void) => {
    setSettings((previous) => {
      const draft = structuredClone(previous)
      recipe(draft)
      return draft
    })
  }, [])

  const reset = useCallback(() => setSettings(structuredClone(DEFAULT_SETTINGS)), [])

  return { settings, update, reset }
}
