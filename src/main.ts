import './style.css'
import p5 from 'p5'
import type { MandalaScene } from './core/types.ts'
import { renderSceneToP5 } from './renderers/p5Renderer.ts'
import { createSeedHistoryStore, type StorageLike } from './storage/history.ts'
import { createStudioSession } from './studioSession.ts'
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

function getBrowserStorage(): StorageLike | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function downloadSvgFile(filename: string, svgMarkup: string): void {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const historyStore = createSeedHistoryStore(getBrowserStorage())
const session = createStudioSession({ historyStore })

let p5Instance: p5 | null = null
let currentScene: MandalaScene | null = null

const controls = new StudioControls({
  onNewMandala: () => {
    session.newMandala()
    rebuildAndRender()
  },

  onCyclePalette: () => {
    session.cyclePalette()
    rebuildAndRender()
  },

  onChangeParams: (patch) => {
    session.updateParams(patch)
    rebuildAndRender()
  },

  onSelectHistory: (entry) => {
    session.selectHistory(entry)
    rebuildAndRender()
  },

  onClearHistory: () => {
    session.clearHistory()
    rebuildAndRender()
  },

  onExportSvg: () => {
    const { filename, svg } = session.exportSvg()
    downloadSvgFile(filename, svg)
  },
})

function rebuildAndRender(): void {
  const { params, spec, history } = session.getState()
  const canvasSize = p5Instance ? Math.min(p5Instance.width, p5Instance.height) : computeCanvasSize()
  const radius = canvasSize * 0.455
  currentScene = session.buildScene(radius)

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
