import { buildMandalaScene, createMandalaSpec } from './core/generator.ts'
import { getNextPaletteId } from './core/palettes.ts'
import { createDefaultMandalaParams, normalizeMandalaParams } from './core/params.ts'
import { generateRandomSeed } from './core/rng.ts'
import type {
  MandalaParams,
  MandalaScene,
  MandalaSpec,
  SavedMandalaEntry,
} from './core/types.ts'
import { renderSceneToSvgString } from './renderers/svgRenderer.ts'
import type { SeedHistoryStore } from './storage/history.ts'

export interface StudioState {
  readonly params: MandalaParams
  readonly spec: MandalaSpec
  readonly history: readonly SavedMandalaEntry[]
}

export interface StudioSessionOptions {
  historyStore: SeedHistoryStore
  generateSeed?: () => string
}

export interface StudioSession {
  getState(): StudioState
  buildScene(radius: number): MandalaScene
  newMandala(): StudioState
  cyclePalette(): StudioState
  updateParams(patch: Partial<MandalaParams>): StudioState
  selectHistory(entry: SavedMandalaEntry): StudioState
  clearHistory(): StudioState
  exportSvg(radius?: number, size?: number): { filename: string; svg: string }
}

export function createStudioSession(options: StudioSessionOptions): StudioSession {
  const { historyStore } = options
  const nextSeed = options.generateSeed ?? generateRandomSeed

  const existingHistory = historyStore.getEntries()
  let params: MandalaParams =
    existingHistory.length > 0
      ? normalizeMandalaParams(existingHistory[0].params)
      : createDefaultMandalaParams(nextSeed())

  let history: readonly SavedMandalaEntry[] = historyStore.record(params)
  let spec: MandalaSpec = createMandalaSpec(params)

  function getState(): StudioState {
    return { params, spec, history }
  }

  function applyParams(next: MandalaParams, recordHistory: boolean): StudioState {
    params = normalizeMandalaParams(next)
    if (recordHistory) {
      history = historyStore.record(params)
    }
    spec = createMandalaSpec(params)
    return getState()
  }

  return {
    getState,

    buildScene(radius: number): MandalaScene {
      return buildMandalaScene(spec, radius)
    },

    newMandala(): StudioState {
      return applyParams({ ...params, seed: nextSeed() }, true)
    },

    cyclePalette(): StudioState {
      return applyParams(
        { ...params, paletteId: getNextPaletteId(params.paletteId) },
        true,
      )
    },

    updateParams(patch: Partial<MandalaParams>): StudioState {
      return applyParams({ ...params, ...patch }, true)
    },

    selectHistory(entry: SavedMandalaEntry): StudioState {
      return applyParams(entry.params, false)
    },

    clearHistory(): StudioState {
      history = historyStore.clear()
      return getState()
    },

    exportSvg(radius = 500, size = 1200): { filename: string; svg: string } {
      const exportScene = buildMandalaScene(spec, radius)
      return {
        filename: `mandala-${spec.seed.toLowerCase()}.svg`,
        svg: renderSceneToSvgString(exportScene, size),
      }
    },
  }
}
