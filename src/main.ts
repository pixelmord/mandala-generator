import './style.css'
import p5 from 'p5'
import { buildMandalaScene, createMandalaSpec } from './core/generator.ts'
import { DEFAULT_PALETTE_ID, getNextPaletteId } from './core/palettes.ts'
import { generateRandomSeed } from './core/rng.ts'
import type { MandalaParams, MandalaScene, SavedMandalaEntry } from './core/types.ts'
import { renderSceneToP5 } from './renderers/p5Renderer.ts'
import { downloadMandalaSvg } from './renderers/svgRenderer.ts'
import {
  clearSeedHistory,
  loadSeedHistory,
  recordSeedInHistory,
} from './storage/history.ts'
import { StudioControls } from './ui/controls.ts'

function computeCanvasSize(): number {
  const stage = document.getElementById('canvas-stage')
  if (stage) {
    const rect = stage.getBoundingClientRect()
    const availableW = Math.max(260, rect.width - 76)
    const availableH = Math.max(260, rect.height - 116)
    return Math.floor(Math.min(availableW, availableH, 860))
  }
  return Math.floor(Math.min(window.innerWidth - 40, window.innerHeight - 120, 720))
}

function getInitialParams(history: SavedMandalaEntry[]): MandalaParams {
  if (history.length > 0) {
    return { ...history[0].params }
  }
  return {
    seed: generateRandomSeed(),
    paletteId: DEFAULT_PALETTE_ID,
    density: 0,
    sharpness: 0,
    overlap: 0.25,
    lineVariation: 0.35,
    fillMode: 'gradient',
  }
}

let history = loadSeedHistory()
let params: MandalaParams = getInitialParams(history)
history = recordSeedInHistory(params)

let p5Instance: p5 | null = null
let currentScene: MandalaScene | null = null

const controls = new StudioControls({
  onNewMandala: () => {
    params = {
      ...params,
      seed: generateRandomSeed(),
    }
    history = recordSeedInHistory(params)
    rebuildAndRender()
  },

  onCyclePalette: () => {
    params = {
      ...params,
      paletteId: getNextPaletteId(params.paletteId),
    }
    history = recordSeedInHistory(params)
    rebuildAndRender()
  },

  onChangeParams: (patch) => {
    params = {
      ...params,
      ...patch,
    }
    history = recordSeedInHistory(params)
    rebuildAndRender()
  },

  onSelectHistory: (entry) => {
    params = { ...entry.params }
    rebuildAndRender()
  },

  onClearHistory: () => {
    history = clearSeedHistory()
    rebuildAndRender()
  },

  onExportSvg: () => {
    const spec = createMandalaSpec(params)
    const exportScene = buildMandalaScene(spec, 500)
    downloadMandalaSvg(exportScene)
  },
})

function rebuildAndRender(): void {
  const spec = createMandalaSpec(params)
  const canvasSize = p5Instance ? Math.min(p5Instance.width, p5Instance.height) : computeCanvasSize()
  const radius = canvasSize * 0.455
  currentScene = buildMandalaScene(spec, radius)

  controls.syncState(params, spec, history)

  if (p5Instance) {
    p5Instance.redraw()
  }
}

const sketch = (p: p5) => {
  p.setup = () => {
    const size = computeCanvasSize()
    p.createCanvas(size, size)
    p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2))
    p.noLoop()
    rebuildAndRender()
  }

  p.windowResized = () => {
    const size = computeCanvasSize()
    p.resizeCanvas(size, size)
    rebuildAndRender()
  }

  p.draw = () => {
    if (!currentScene) return
    renderSceneToP5(p, currentScene)
  }
}

const container = document.getElementById('app')
if (container) {
  p5Instance = new p5(sketch, container)
}
