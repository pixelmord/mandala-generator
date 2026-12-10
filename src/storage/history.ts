import type { MandalaParams, SavedMandalaEntry } from '../core/types.ts'

const STORAGE_KEY = 'mandala-generator:seed-history:v1'
const MAX_ENTRIES = 30

function normalizeEntry(value: unknown): SavedMandalaEntry | null {
  if (!value || typeof value !== 'object') return null
  const entry = value as Partial<SavedMandalaEntry>
  const p = entry.params as Partial<MandalaParams> | undefined
  if (!entry.id || typeof entry.id !== 'string') return null
  if (typeof entry.createdAt !== 'number') return null
  if (!p || typeof p !== 'object') return null
  if (
    typeof p.seed !== 'string' ||
    typeof p.paletteId !== 'string' ||
    typeof p.density !== 'number' ||
    typeof p.sharpness !== 'number' ||
    !(p.fillMode === 'none' || p.fillMode === 'solid' || p.fillMode === 'gradient')
  ) {
    return null
  }
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    params: {
      seed: p.seed,
      paletteId: p.paletteId,
      density: p.density,
      sharpness: p.sharpness,
      overlap: typeof p.overlap === 'number' ? p.overlap : 0.25,
      lineVariation: typeof p.lineVariation === 'number' ? p.lineVariation : 0.35,
      fillMode: p.fillMode,
    },
  }
}

export function loadSeedHistory(): SavedMandalaEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const entries: SavedMandalaEntry[] = []
    for (const item of parsed) {
      const normalized = normalizeEntry(item)
      if (normalized) entries.push(normalized)
    }
    return entries.slice(0, MAX_ENTRIES)
  } catch {
    return []
  }
}

function persistHistory(entries: SavedMandalaEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)))
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}

/**
 * Saves or updates a seed entry at the top of history.
 * Updating the same seed keeps history tidy while preserving the latest settings.
 */
export function recordSeedInHistory(params: MandalaParams): SavedMandalaEntry[] {
  const existing = loadSeedHistory()
  const filtered = existing.filter((entry) => entry.params.seed !== params.seed)
  const nextEntry: SavedMandalaEntry = {
    id: params.seed,
    params: { ...params },
    createdAt: Date.now(),
  }
  const updated = [nextEntry, ...filtered].slice(0, MAX_ENTRIES)
  persistHistory(updated)
  return updated
}

export function removeSeedFromHistory(seed: string): SavedMandalaEntry[] {
  const updated = loadSeedHistory().filter((entry) => entry.params.seed !== seed)
  persistHistory(updated)
  return updated
}

export function clearSeedHistory(): SavedMandalaEntry[] {
  persistHistory([])
  return []
}
