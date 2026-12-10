import { clamp } from '../core/geometry.ts'
import { getPaletteById, PALETTES } from '../core/palettes.ts'
import type {
  FillMode,
  MandalaParams,
  MandalaSpec,
  SavedMandalaEntry,
} from '../core/types.ts'

export interface StudioCallbacks {
  onNewMandala: () => void
  onCyclePalette: () => void
  onChangeParams: (patch: Partial<MandalaParams>) => void
  onSelectHistory: (entry: SavedMandalaEntry) => void
  onClearHistory: () => void
  onExportSvg: () => void
}

function formatDensityLabel(density: number): string {
  if (density <= -0.6) return 'Minimal'
  if (density <= -0.2) return 'Airy'
  if (density < 0.2) return 'Balanced'
  if (density < 0.6) return 'Detailed'
  return 'Intricate'
}

function formatSharpnessLabel(sharpness: number): string {
  if (sharpness <= -0.6) return 'Very Soft'
  if (sharpness <= -0.2) return 'Rounded'
  if (sharpness < 0.2) return 'Balanced'
  if (sharpness < 0.6) return 'Pointed'
  return 'Sharp'
}

function formatOverlapLabel(overlap: number): string {
  if (overlap <= 0.08) return 'Crisp'
  if (overlap <= 0.35) return 'Subtle'
  if (overlap <= 0.65) return 'Layered'
  return 'Interwoven'
}

function formatLineVariationLabel(variation: number): string {
  if (variation <= 0.08) return 'Uniform'
  if (variation <= 0.4) return 'Subtle'
  if (variation <= 0.72) return 'Expressive'
  return 'High Contrast'
}

function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) {
    throw new Error(`Missing required UI element: #${id}`)
  }
  return el as T
}

export class StudioControls {
  private readonly metaSeed = requireElement<HTMLElement>('meta-seed')
  private readonly metaSymmetry = requireElement<HTMLElement>('meta-symmetry')
  private readonly metaRings = requireElement<HTMLElement>('meta-rings')

  private readonly btnNew = requireElement<HTMLButtonElement>('btn-new-mandala')
  private readonly btnCyclePalette = requireElement<HTMLButtonElement>('btn-cycle-palette')
  private readonly btnExportSvg = requireElement<HTMLButtonElement>('btn-export-svg')
  private readonly btnClearHistory = requireElement<HTMLButtonElement>('btn-clear-history')

  private readonly inputDensity = requireElement<HTMLInputElement>('input-density')
  private readonly valueDensity = requireElement<HTMLElement>('value-density')
  private readonly btnDensityMinus = requireElement<HTMLButtonElement>('btn-density-minus')
  private readonly btnDensityPlus = requireElement<HTMLButtonElement>('btn-density-plus')

  private readonly inputSharpness = requireElement<HTMLInputElement>('input-sharpness')
  private readonly valueSharpness = requireElement<HTMLElement>('value-sharpness')
  private readonly btnSharpnessMinus = requireElement<HTMLButtonElement>('btn-sharpness-minus')
  private readonly btnSharpnessPlus = requireElement<HTMLButtonElement>('btn-sharpness-plus')

  private readonly inputOverlap = requireElement<HTMLInputElement>('input-overlap')
  private readonly valueOverlap = requireElement<HTMLElement>('value-overlap')
  private readonly btnOverlapMinus = requireElement<HTMLButtonElement>('btn-overlap-minus')
  private readonly btnOverlapPlus = requireElement<HTMLButtonElement>('btn-overlap-plus')

  private readonly inputLineVariation = requireElement<HTMLInputElement>('input-line-variation')
  private readonly valueLineVariation = requireElement<HTMLElement>('value-line-variation')
  private readonly btnLineMinus = requireElement<HTMLButtonElement>('btn-line-minus')
  private readonly btnLinePlus = requireElement<HTMLButtonElement>('btn-line-plus')

  private readonly paletteGrid = requireElement<HTMLElement>('palette-grid')
  private readonly valuePaletteName = requireElement<HTMLElement>('value-palette-name')
  private readonly historyList = requireElement<HTMLUListElement>('history-list')

  private readonly fillRadios: HTMLInputElement[]
  private readonly callbacks: StudioCallbacks

  constructor(callbacks: StudioCallbacks) {
    this.callbacks = callbacks
    this.fillRadios = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[name="fill-mode"]'),
    )
    this.buildPaletteCards()
    this.bindEvents()
  }

  private buildPaletteCards(): void {
    this.paletteGrid.innerHTML = ''
    for (const palette of PALETTES) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'palette-card'
      btn.setAttribute('role', 'option')
      btn.dataset.paletteId = palette.id
      btn.title = palette.description

      const swatches = document.createElement('div')
      swatches.className = 'palette-swatches'

      const bgSwatch = document.createElement('span')
      bgSwatch.className = 'palette-swatch'
      bgSwatch.style.backgroundColor = palette.background
      swatches.appendChild(bgSwatch)

      for (const color of palette.colors.slice(0, 4)) {
        const dot = document.createElement('span')
        dot.className = 'palette-swatch'
        dot.style.backgroundColor = color
        swatches.appendChild(dot)
      }

      const name = document.createElement('span')
      name.className = 'palette-name'
      name.textContent = palette.name

      btn.appendChild(swatches)
      btn.appendChild(name)
      btn.addEventListener('click', () => {
        this.callbacks.onChangeParams({ paletteId: palette.id })
      })

      this.paletteGrid.appendChild(btn)
    }
  }

  private bindEvents(): void {
    this.btnNew.addEventListener('click', () => this.callbacks.onNewMandala())
    this.btnCyclePalette.addEventListener('click', () => this.callbacks.onCyclePalette())
    this.btnExportSvg.addEventListener('click', () => this.callbacks.onExportSvg())
    this.btnClearHistory.addEventListener('click', () => this.callbacks.onClearHistory())

    this.inputDensity.addEventListener('input', () => {
      this.callbacks.onChangeParams({ density: Number(this.inputDensity.value) })
    })
    this.btnDensityMinus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputDensity.value) - 0.2).toFixed(2)), -1, 1)
      this.callbacks.onChangeParams({ density: next })
    })
    this.btnDensityPlus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputDensity.value) + 0.2).toFixed(2)), -1, 1)
      this.callbacks.onChangeParams({ density: next })
    })

    this.inputSharpness.addEventListener('input', () => {
      this.callbacks.onChangeParams({ sharpness: Number(this.inputSharpness.value) })
    })
    this.btnSharpnessMinus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputSharpness.value) - 0.2).toFixed(2)), -1, 1)
      this.callbacks.onChangeParams({ sharpness: next })
    })
    this.btnSharpnessPlus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputSharpness.value) + 0.2).toFixed(2)), -1, 1)
      this.callbacks.onChangeParams({ sharpness: next })
    })

    this.inputOverlap.addEventListener('input', () => {
      this.callbacks.onChangeParams({ overlap: Number(this.inputOverlap.value) })
    })
    this.btnOverlapMinus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputOverlap.value) - 0.15).toFixed(2)), 0, 1)
      this.callbacks.onChangeParams({ overlap: next })
    })
    this.btnOverlapPlus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputOverlap.value) + 0.15).toFixed(2)), 0, 1)
      this.callbacks.onChangeParams({ overlap: next })
    })

    this.inputLineVariation.addEventListener('input', () => {
      this.callbacks.onChangeParams({ lineVariation: Number(this.inputLineVariation.value) })
    })
    this.btnLineMinus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputLineVariation.value) - 0.15).toFixed(2)), 0, 1)
      this.callbacks.onChangeParams({ lineVariation: next })
    })
    this.btnLinePlus.addEventListener('click', () => {
      const next = clamp(Number((Number(this.inputLineVariation.value) + 0.15).toFixed(2)), 0, 1)
      this.callbacks.onChangeParams({ lineVariation: next })
    })

    for (const radio of this.fillRadios) {
      radio.addEventListener('change', () => {
        if (radio.checked) {
          this.callbacks.onChangeParams({ fillMode: radio.value as FillMode })
        }
      })
    }

    // Convenient keyboard shortcuts when not typing in an input
    window.addEventListener('keydown', (event) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return

      const key = event.key.toLowerCase()
      if (key === 'n') {
        this.callbacks.onNewMandala()
      } else if (key === 'p') {
        this.callbacks.onCyclePalette()
      } else if (key === 's') {
        this.callbacks.onExportSvg()
      }
    })
  }

  syncState(params: MandalaParams, spec: MandalaSpec, history: SavedMandalaEntry[]): void {
    const palette = getPaletteById(params.paletteId)

    this.metaSeed.textContent = params.seed
    this.metaSymmetry.textContent = `${spec.symmetry}-fold`
    this.metaRings.textContent = `${spec.rings.length}`

    this.inputDensity.value = String(params.density)
    this.valueDensity.textContent = formatDensityLabel(params.density)

    this.inputSharpness.value = String(params.sharpness)
    this.valueSharpness.textContent = formatSharpnessLabel(params.sharpness)

    this.inputOverlap.value = String(params.overlap)
    this.valueOverlap.textContent = formatOverlapLabel(params.overlap)

    this.inputLineVariation.value = String(params.lineVariation)
    this.valueLineVariation.textContent = formatLineVariationLabel(params.lineVariation)

    for (const radio of this.fillRadios) {
      radio.checked = radio.value === params.fillMode
    }

    this.valuePaletteName.textContent = palette.name
    const cards = this.paletteGrid.querySelectorAll<HTMLButtonElement>('.palette-card')
    for (const card of cards) {
      card.setAttribute('aria-selected', String(card.dataset.paletteId === params.paletteId))
    }

    this.renderHistory(history, params.seed)
  }

  private renderHistory(history: SavedMandalaEntry[], activeSeed: string): void {
    this.historyList.innerHTML = ''
    this.btnClearHistory.disabled = history.length === 0

    if (history.length === 0) {
      const empty = document.createElement('li')
      empty.className = 'history-empty'
      empty.textContent = 'Generated seeds appear here automatically.'
      this.historyList.appendChild(empty)
      return
    }

    for (const entry of history) {
      const palette = getPaletteById(entry.params.paletteId)
      const li = document.createElement('li')
      li.className = 'history-item'

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `history-item-btn${entry.params.seed === activeSeed ? ' is-active' : ''}`
      btn.addEventListener('click', () => this.callbacks.onSelectHistory(entry))

      const left = document.createElement('span')
      left.className = 'history-left'

      const dot = document.createElement('span')
      dot.className = 'history-dot'
      dot.style.background = `linear-gradient(135deg, ${palette.colors[0]}, ${palette.colors[palette.colors.length - 1]})`

      const seedLabel = document.createElement('code')
      seedLabel.className = 'history-seed'
      seedLabel.textContent = entry.params.seed

      left.appendChild(dot)
      left.appendChild(seedLabel)

      const meta = document.createElement('span')
      meta.className = 'history-meta'
      meta.textContent = entry.params.fillMode === 'none' ? 'Outline' : entry.params.fillMode

      btn.appendChild(left)
      btn.appendChild(meta)
      li.appendChild(btn)
      this.historyList.appendChild(li)
    }
  }
}
