import { normalizeMandalaParams, parseMandalaParams } from '../core/params.ts'
import type { MandalaParams, SavedMandalaEntry } from '../core/types.ts'

const STORAGE_KEY = 'mandala-generator:seed-history:v1'
const MAX_ENTRIES = 30

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface SeedHistoryStore {
  getEntries(): readonly SavedMandalaEntry[]
  record(params: MandalaParams): readonly SavedMandalaEntry[]
  clear(): readonly SavedMandalaEntry[]
}

function normalizeEntry(value: unknown): SavedMandalaEntry | null {
  if (!value || typeof value !== 'object') return null
  const entry = value as Record<string, unknown>
  if (typeof entry.id !== 'string' || entry.id.length === 0) return null
  if (typeof entry.createdAt !== 'number' || !Number.isFinite(entry.createdAt)) return null
  const params = parseMandalaParams(entry.params)
  if (!params) return null

  return {
    id: entry.id,
    createdAt: entry.createdAt,
    params,
  }
}

function readInitialEntries(storage: StorageLike | null): SavedMandalaEntry[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(STORAGE_KEY)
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

function writeEntries(storage: StorageLike | null, entries: readonly SavedMandalaEntry[]): void {
  if (!storage) return
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)))
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}

export function createSeedHistoryStore(
  storage: StorageLike | null,
  now: () => number = () => Date.now(),
): SeedHistoryStore {
  let entries: SavedMandalaEntry[] = readInitialEntries(storage)

  return {
    getEntries() {
      return entries
    },

    record(params: MandalaParams) {
      const normalized = normalizeMandalaParams(params)
      const filtered = entries.filter((entry) => entry.params.seed !== normalized.seed)
      const nextEntry: SavedMandalaEntry = {
        id: normalized.seed,
        params: normalized,
        createdAt: now(),
      }
      entries = [nextEntry, ...filtered].slice(0, MAX_ENTRIES)
      writeEntries(storage, entries)
      return entries
    },

    clear() {
      entries = []
      writeEntries(storage, entries)
      return entries
    },
  }
}
