import { describe, expect, it } from 'vitest'
import { buildMandalaScene, createMandalaSpec } from './generator.ts'
import {
  DEFAULT_PALETTE_ID,
  getPaletteById,
  getRingStrokeColor,
  PALETTES,
} from './palettes.ts'
import {
  createDefaultMandalaParams,
  normalizeMandalaParams,
  parseMandalaParams,
  stepParam,
} from './params.ts'
import {
  type Canvas2DContextLike,
  type CanvasGradientLike,
  renderSceneToCanvas2D,
} from '../renderers/p5Renderer.ts'
import { renderSceneToSvgString } from '../renderers/svgRenderer.ts'
import type { ColorPalette, FillMode, MandalaScene, ShapePrimitive } from './types.ts'

function createFakeCanvas2D() {
  const calls: string[] = []
  let strokes = 0
  let fills = 0

  const ctx: Canvas2DContextLike = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    globalAlpha: 1,
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    translate: () => calls.push('translate'),
    clearRect: () => calls.push('clearRect'),
    beginPath: () => calls.push('beginPath'),
    closePath: () => calls.push('closePath'),
    moveTo: () => calls.push('moveTo'),
    lineTo: () => calls.push('lineTo'),
    arc: () => calls.push('arc'),
    ellipse: () => calls.push('ellipse'),
    fill: () => {
      fills++
      calls.push('fill')
    },
    stroke: () => {
      strokes++
      calls.push('stroke')
    },
    createRadialGradient: (): CanvasGradientLike => ({
      addColorStop: () => {},
    }),
    createLinearGradient: (): CanvasGradientLike => ({
      addColorStop: () => {},
    }),
  }

  return {
    ctx,
    get strokes() {
      return strokes
    },
    get fills() {
      return fills
    },
    calls,
  }
}

describe('MandalaParams normalization', () => {
  it('clamps numeric bounds and falls back invalid fields to defaults', () => {
    const normalized = normalizeMandalaParams({
      seed: 'ABCD-1234',
      paletteId: 'nonexistent-palette',
      density: 5,
      sharpness: -9,
      overlap: Number.NaN,
      lineVariation: Number.POSITIVE_INFINITY,
      fillMode: 'invalid' as FillMode,
    })

    expect(normalized).toEqual({
      seed: 'ABCD-1234',
      paletteId: DEFAULT_PALETTE_ID,
      density: 1,
      sharpness: -1,
      overlap: 0.25,
      lineVariation: 0.35,
      fillMode: 'gradient',
    })
  })

  it('rejects malformed persisted params and parses valid ones', () => {
    expect(parseMandalaParams(null)).toBeNull()
    expect(parseMandalaParams({ seed: '', paletteId: 'botanical-sun' })).toBeNull()
    expect(
      parseMandalaParams({
        seed: 'TEST-9999',
        paletteId: 'lotus-sunset',
        density: 99,
        sharpness: -99,
        fillMode: 'solid',
      }),
    ).toEqual({
      seed: 'TEST-9999',
      paletteId: 'lotus-sunset',
      density: 1,
      sharpness: -1,
      overlap: 0.25,
      lineVariation: 0.35,
      fillMode: 'solid',
    })
  })

  it('steps numeric params within bounds without floating-point drift', () => {
    expect(stepParam('density', 0.9, 1)).toBe(1)
    expect(stepParam('overlap', 0.1, -1)).toBe(0)
    expect(stepParam('lineVariation', 0.35, 1)).toBe(0.5)
  })
})

describe('Mandala generation and rendering pipeline', () => {
  it('is deterministic for the same seed and params', () => {
    const params = createDefaultMandalaParams('GOLD-7742')
    const specA = createMandalaSpec(params)
    const specB = createMandalaSpec(params)
    expect(specA).toEqual(specB)

    const svgA = renderSceneToSvgString(buildMandalaScene(specA, 400))
    const svgB = renderSceneToSvgString(buildMandalaScene(specB, 400))
    expect(svgA).toBe(svgB)
  })

  it.each<FillMode>(['none', 'solid', 'gradient'])(
    'produces valid primitives, SVG, and Canvas2D draw calls in %s mode',
    (fillMode) => {
      const params = normalizeMandalaParams({
        seed: 'LOTUS-42',
        paletteId: 'botanical-sun',
        density: 1,
        sharpness: 0.8,
        overlap: 0.9,
        lineVariation: 1,
        fillMode,
      })
      const spec = createMandalaSpec(params)
      const scene = buildMandalaScene(spec, 320)

      const gradientIds = new Set(scene.gradients.map((g) => g.id))
      let totalShapes = 0

      for (const layer of scene.layers) {
        for (const shape of layer.shapes) {
          totalShapes++
          if (shape.type === 'polygon') {
            expect(shape.points.length).toBeGreaterThanOrEqual(6)
          }
          if (shape.type === 'arc-petal') {
            expect(shape.arcRadius).toBeGreaterThan(0)
            expect(Number.isFinite(shape.base.x)).toBe(true)
            expect(Number.isFinite(shape.tip.y)).toBe(true)
          }
          if (shape.style.fill.kind === 'gradient') {
            expect(gradientIds.has(shape.style.fill.id)).toBe(true)
          }
          if (fillMode === 'none') {
            expect(shape.style.fill.kind).toBe('none')
          }
        }
      }

      expect(totalShapes).toBeGreaterThan(20)

      const svg = renderSceneToSvgString(scene, 800)
      expect(svg).toContain('<svg ')
      expect(svg).toContain('</svg>')
      expect(svg).not.toContain('NaN')
      expect(svg).not.toContain('undefined')
      expect(svg).not.toContain('<rect ')
      if (fillMode === 'gradient') {
        expect(svg).toContain('<defs>')
        expect(svg).toContain('url(#grad-')
      }

      const fake = createFakeCanvas2D()
      renderSceneToCanvas2D(fake.ctx, 800, 800, scene)
      expect(fake.calls[0]).toBe('save')
      expect(fake.calls[1]).toBe('clearRect')
      expect(fake.calls[fake.calls.length - 1]).toBe('restore')
      expect(fake.strokes).toBe(totalShapes)
      if (fillMode === 'none') {
        expect(fake.fills).toBe(0)
      } else {
        expect(fake.fills).toBeGreaterThan(0)
      }
    },
  )

  it('exercises all 5 primitive types including soft-contour open and closed arcs', () => {
    const cornerConfigs = [
      { seed: 'SOFT-0001', density: -1, sharpness: -1, overlap: 0, lineVariation: 0 },
      { seed: 'SOFT-0002', density: 1, sharpness: -0.9, overlap: 0.4, lineVariation: 1 },
      { seed: 'SHARP-0003', density: 1, sharpness: 1, overlap: 1, lineVariation: 1 },
    ]

    const seenTypes = new Set<ShapePrimitive['type']>()
    let closedArcCount = 0
    let openArcCount = 0

    for (const cfg of cornerConfigs) {
      const params = normalizeMandalaParams({
        ...cfg,
        paletteId: 'lotus-sunset',
        fillMode: 'gradient',
      })
      const spec = createMandalaSpec(params)
      const scene = buildMandalaScene(spec, 300)

      let totalShapes = 0
      for (const layer of scene.layers) {
        for (const shape of layer.shapes) {
          totalShapes++
          seenTypes.add(shape.type)
          if (shape.type === 'arc') {
            expect(shape.rx).toBeGreaterThan(0)
            expect(shape.ry).toBeGreaterThan(0)
            expect(Number.isFinite(shape.cx)).toBe(true)
            expect(Number.isFinite(shape.cy)).toBe(true)
            expect(Number.isFinite(shape.startAngle)).toBe(true)
            expect(Number.isFinite(shape.endAngle)).toBe(true)
            expect(Number.isFinite(shape.rotation)).toBe(true)
            if (shape.closed) closedArcCount++
            else openArcCount++
          }
          if (shape.type === 'polygon') {
            expect(shape.points.length).toBeGreaterThanOrEqual(6)
          }
        }
      }

      const svg = renderSceneToSvgString(scene, 600)
      expect(svg).not.toContain('NaN')
      expect(svg).not.toContain('undefined')

      const fake = createFakeCanvas2D()
      renderSceneToCanvas2D(fake.ctx, 600, 600, scene)
      expect(fake.strokes).toBe(totalShapes)
    }

    expect(seenTypes).toEqual(new Set(['circle', 'ellipse', 'arc', 'polygon', 'arc-petal']))
    expect(closedArcCount).toBeGreaterThan(0)
    expect(openArcCount).toBeGreaterThan(0)
  })

  it('renders rotated closed and open large-arc ArcPrimitives accurately in SVG and Canvas2D', () => {
    const spec = createMandalaSpec(createDefaultMandalaParams('ARC-MATH'))
    const scene: MandalaScene = {
      spec,
      radius: 100,
      background: '#ffffff',
      gradients: [],
      layers: [
        {
          id: 'arc-test',
          kind: 'scallop-arch',
          shapes: [
            {
              type: 'arc',
              cx: 10,
              cy: 20,
              rx: 30,
              ry: 15,
              startAngle: -Math.PI / 2,
              endAngle: Math.PI / 2,
              rotation: Math.PI / 2,
              closed: true,
              style: { fill: { kind: 'solid', color: '#ff0000' }, stroke: '#000000', strokeWidth: 2 },
            },
            {
              type: 'arc',
              cx: 0,
              cy: 0,
              rx: 40,
              ry: 20,
              startAngle: 0,
              endAngle: Math.PI * 1.5,
              rotation: 0,
              closed: false,
              style: { fill: { kind: 'none' }, stroke: '#000000', strokeWidth: 1 },
            },
          ],
        },
      ],
    }

    const svg = renderSceneToSvgString(scene, 400)
    // First arc: rotated +90deg around (10,20): (-pi/2 -> local (0,-15) -> rotated (15,0) -> (25,20);
    // +pi/2 -> local (0,15) -> rotated (-15,0) -> (-5,20)); delta = pi => largeArc=0, sweep=1, closed => Z
    expect(svg).toContain('d="M 25 20 A 30 15 90 0 1 -5 20 Z"')
    // Second arc: unrotated from (40,0) to (0,-20); delta = 1.5*pi => largeArc=1, sweep=1, open (no Z)
    expect(svg).toContain('d="M 40 0 A 40 20 0 1 1 0 -20"')

    const fake = createFakeCanvas2D()
    renderSceneToCanvas2D(fake.ctx, 400, 400, scene)
    expect(fake.strokes).toBe(2)
    expect(fake.fills).toBe(1)
    expect(fake.calls.filter((c) => c === 'ellipse')).toHaveLength(2)
    expect(fake.calls.filter((c) => c === 'closePath')).toHaveLength(1)
  })

  it('respects palette outline tinting flags without palette-ID special cases', () => {
    const ink = getPaletteById('ink-parchment')
    expect(getRingStrokeColor(ink, 0.5, 'none')).toBe(ink.stroke)

    const botanical = getPaletteById('botanical-sun')
    expect(getRingStrokeColor(botanical, 0.5, 'none')).not.toBe(botanical.stroke)
    expect(getRingStrokeColor(botanical, 0.5, 'solid')).toBe(botanical.stroke)

    const customThreeColor: ColorPalette = {
      id: 'custom-3',
      name: 'Custom',
      description: 'Three colors',
      background: '#ffffff',
      stroke: '#000000',
      colors: ['#ff0000', '#00ff00', '#0000ff'],
      isDark: false,
      tintOutlineInOutlineMode: true,
    }
    expect(getRingStrokeColor(customThreeColor, 0.99, 'none')).toBe('#0000c7')
    expect(PALETTES.every((p) => p.colors.length >= 1)).toBe(true)
  })
})
