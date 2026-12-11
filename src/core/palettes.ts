import type { ColorPalette } from './types.ts'

/**
 * Curated color palettes inspired by the reference mandalas.
 * Designed as an extensible array so new palettes can be appended easily.
 */
export const PALETTES: readonly ColorPalette[] = [
  {
    id: 'botanical-sun',
    name: 'Botanical Sun',
    description: 'Warm saffron core radiating into sage, turquoise, and deep teal',
    background: '#faf8f3',
    stroke: '#1c4252',
    colors: ['#f0b429', '#c9d152', '#5cc6a7', '#2b95a8', '#1f5f7a'],
    isDark: false,
    tintOutlineInOutlineMode: true,
  },
  {
    id: 'lotus-sunset',
    name: 'Lotus Sunset',
    description: 'Rose magenta center fading through plum violet into coastal cyan',
    background: '#fcfaf8',
    stroke: '#352242',
    colors: ['#f06292', '#d46a9e', '#9c6fa8', '#6088b5', '#2ea4b8'],
    isDark: false,
    tintOutlineInOutlineMode: true,
  },
  {
    id: 'gilded-obsidian',
    name: 'Gilded Obsidian',
    description: 'Burnished gold and antique amber geometry on deep obsidian',
    background: '#0d0d0f',
    stroke: '#f0cc5b',
    colors: ['#4a3810', '#694e14', '#8c691b', '#b88b26', '#33270d'],
    isDark: true,
    tintOutlineInOutlineMode: false,
  },
  {
    id: 'ink-parchment',
    name: 'Ink & Parchment',
    description: 'Crisp printmaking monochrome on warm archival paper',
    background: '#f7f4ec',
    stroke: '#1d1b18',
    colors: ['#ebe5d8', '#d9d0be', '#bfb49f', '#9e927c', '#736855'],
    isDark: false,
    tintOutlineInOutlineMode: false,
  },
  {
    id: 'sage-atelier',
    name: 'Sage Atelier',
    description: 'Chalk ivory linework and muted botanical tones on forest sage',
    background: '#2f4d3f',
    stroke: '#eef0e8',
    colors: ['#3f6654', '#507c67', '#67947e', '#84ab96', '#385949'],
    isDark: true,
    tintOutlineInOutlineMode: false,
  },
  {
    id: 'terracotta-temple',
    name: 'Terracotta Temple',
    description: 'Sun-baked ochre, vermilion clay, and indigo accents',
    background: '#f9f3ea',
    stroke: '#2b201c',
    colors: ['#e8a848', '#d96b43', '#b84339', '#6e4c63', '#2d5166'],
    isDark: false,
    tintOutlineInOutlineMode: true,
  },
  {
    id: 'celestial-indigo',
    name: 'Celestial Indigo',
    description: 'Starlight silver and cerulean rings set against midnight indigo',
    background: '#101729',
    stroke: '#d9e4f5',
    colors: ['#1e325c', '#2b4d85', '#3e6ea8', '#5c8fc4', '#263a66'],
    isDark: true,
    tintOutlineInOutlineMode: false,
  },
] as const

export const DEFAULT_PALETTE_ID = PALETTES[0].id

export function hasPaletteId(id: string): boolean {
  return PALETTES.some((p) => p.id === id)
}

export function getPaletteById(id: string): ColorPalette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0]
}

export function getNextPaletteId(currentId: string): string {
  const index = PALETTES.findIndex((p) => p.id === currentId)
  if (index === -1) return PALETTES[0].id
  return PALETTES[(index + 1) % PALETTES.length].id
}

export function getPaletteColor(palette: ColorPalette, index: number): string {
  const len = palette.colors.length
  const safeIndex = ((index % len) + len) % len
  return palette.colors[safeIndex]
}

/**
 * Picks a stroke color for a given ring. In outline-only mode on light colorful palettes,
 * subtly tints outlines from center to outer edge (inspired by mandala-example-01),
 * while preserving high contrast on dark or monochrome palettes.
 */
export function getRingStrokeColor(
  palette: ColorPalette,
  ringRatio: number,
  fillMode: 'none' | 'solid' | 'gradient',
): string {
  if (fillMode === 'none' && palette.tintOutlineInOutlineMode) {
    const idx = Math.min(
      palette.colors.length - 1,
      Math.max(0, Math.floor(ringRatio * palette.colors.length)),
    )
    return darkenHex(palette.colors[idx], 0.22)
  }
  return palette.stroke
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const num = parseInt(clean, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  )
}

export function darkenHex(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex)
  const factor = 1 - Math.max(0, Math.min(1, amount))
  return toHex(r * factor, g * factor, b * factor)
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHex(hexA)
  const [r2, g2, b2] = parseHex(hexB)
  const k = Math.max(0, Math.min(1, t))
  return toHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k)
}
