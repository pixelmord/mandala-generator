import { describe, expect, it } from 'vitest'
import { createDefaultMandalaParams } from './core/params.ts'
import { createSeedHistoryStore, type StorageLike } from './storage/history.ts'
import { createStudioSession } from './studioSession.ts'

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial))
  let getCount = 0
  let setCount = 0

  const storage: StorageLike = {
    getItem(key) {
      getCount++
      return map.get(key) ?? null
    },
    setItem(key, value) {
      setCount++
      map.set(key, value)
    },
  }

  return {
    storage,
    get getCount() {
      return getCount
    },
    get setCount() {
      return setCount
    },
  }
}

describe('SeedHistoryStore', () => {
  it('caches entries in memory and does not re-read storage on every mutation', () => {
    const mem = createMemoryStorage()
    let tick = 1000
    const store = createSeedHistoryStore(mem.storage, () => ++tick)

    expect(mem.getCount).toBe(1)

    const base = createDefaultMandalaParams('SEED-0001')
    store.record(base)
    store.record({ ...base, density: 0.4 })
    store.record({ ...base, density: 0.8 })

    expect(mem.getCount).toBe(1)
    expect(mem.setCount).toBe(3)
    expect(store.getEntries()).toHaveLength(1)
    expect(store.getEntries()[0].params.density).toBe(0.8)
  })

  it('drops corrupt persisted entries and normalizes out-of-range values', () => {
    const mem = createMemoryStorage({
      'mandala-generator:seed-history:v1': JSON.stringify([
        { bad: true },
        {
          id: 'OLD-1234',
          createdAt: 42,
          params: {
            seed: 'OLD-1234',
            paletteId: 'botanical-sun',
            density: 5,
            sharpness: -5,
            fillMode: 'solid',
          },
        },
      ]),
    })
    const store = createSeedHistoryStore(mem.storage)
    const entries = store.getEntries()

    expect(entries).toHaveLength(1)
    expect(entries[0].params.density).toBe(1)
    expect(entries[0].params.sharpness).toBe(-1)
    expect(entries[0].params.overlap).toBe(0.25)
  })

  it('caps history at 30 entries and clears cleanly', () => {
    const mem = createMemoryStorage()
    const store = createSeedHistoryStore(mem.storage)

    for (let i = 0; i < 35; i++) {
      store.record(createDefaultMandalaParams(`SEED-${String(i).padStart(4, '0')}`))
    }
    expect(store.getEntries()).toHaveLength(30)
    expect(store.getEntries()[0].params.seed).toBe('SEED-0034')

    expect(store.clear()).toEqual([])
    expect(store.getEntries()).toEqual([])
  })
})

describe('StudioSession', () => {
  it('manages params, palette cycling, history selection, and SVG export in-process', () => {
    const mem = createMemoryStorage()
    const historyStore = createSeedHistoryStore(mem.storage)
    let seedIndex = 0
    const seeds = ['INIT-0001', 'NEXT-0002']
    const session = createStudioSession({
      historyStore,
      generateSeed: () => seeds[seedIndex++] ?? `GEN-${seedIndex}`,
    })

    const initial = session.getState()
    expect(initial.params.seed).toBe('INIT-0001')
    expect(initial.history).toHaveLength(1)

    const afterPalette = session.cyclePalette()
    expect(afterPalette.params.paletteId).not.toBe(initial.params.paletteId)

    const afterPatch = session.updateParams({ density: 0.6, fillMode: 'solid' })
    expect(afterPatch.params.density).toBe(0.6)
    expect(afterPatch.params.fillMode).toBe('solid')

    const afterNew = session.newMandala()
    expect(afterNew.params.seed).toBe('NEXT-0002')
    expect(afterNew.history).toHaveLength(2)

    const exported = session.exportSvg()
    expect(exported.filename).toBe('mandala-next-0002.svg')
    expect(exported.svg).toContain('data-seed="NEXT-0002"')

    const firstEntry = afterNew.history[1]
    const restored = session.selectHistory(firstEntry)
    expect(restored.params.seed).toBe('INIT-0001')
    expect(restored.history).toHaveLength(2)

    const cleared = session.clearHistory()
    expect(cleared.history).toHaveLength(0)
  })
})
