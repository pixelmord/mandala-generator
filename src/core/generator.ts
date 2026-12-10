import { clamp, lerp } from './geometry.ts'
import {
  getPaletteById,
  getPaletteColor,
  getRingStrokeColor,
  mixHex,
} from './palettes.ts'
import { PATTERN_REGISTRY } from './patterns.ts'
import { SeededRng } from './rng.ts'
import type {
  GradientDef,
  MandalaParams,
  MandalaScene,
  MandalaSpec,
  PaintStyle,
  PatternKind,
  RingSpec,
  SceneLayer,
} from './types.ts'

const BASE_SYMMETRIES = [8, 10, 12, 16, 18, 20, 24, 28, 32] as const

const MIDDLE_PATTERNS: readonly PatternKind[] = [
  'petal-ring',
  'scallop-arch',
  'bead-ring',
  'polygon-lattice',
  'ellipse-fan',
] as const

/**
 * Generates a deterministic, JSON-serializable MandalaSpec from user parameters.
 * Because every ring is seeded via an independent forked stream, adjusting
 * density or sharpness smoothly evolves the current mandala instead of
 * scrambling its identity.
 */
export function createMandalaSpec(params: MandalaParams): MandalaSpec {
  const rng = new SeededRng(params.seed)
  const density = clamp(params.density, -1, 1)
  const sharpness = clamp(params.sharpness, -1, 1)
  const overlap = clamp(params.overlap, 0, 1)
  const lineVariation = clamp(params.lineVariation, 0, 1)

  const densityNorm = (density + 1) / 2 // [0, 1]
  const baseSymIndex = rng.int(1, 5) // favors 10..20 at neutral density
  const symShift = Math.round(density * 2)
  const symmetry =
    BASE_SYMMETRIES[clamp(baseSymIndex + symShift, 0, BASE_SYMMETRIES.length - 1)]

  // Shifted higher density bounds: 6 (airy-medium) -> 10 (balanced) -> 14 (ultra-intricate)
  const totalRings = Math.round(lerp(6, 14, densityNorm))
  const baseRotation = rng.chance(0.5) ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / symmetry

  // Allocate radial weights for each ring (core -> middle bands -> outer crown)
  const ringPlans: { kind: PatternKind; weight: number; slotIndex: number }[] = []
  ringPlans.push({ kind: 'core-rosette', weight: 1.35, slotIndex: 0 })

  const middleCount = Math.max(2, totalRings - 2)
  let previousKind: PatternKind = 'core-rosette'

  for (let i = 0; i < middleCount; i++) {
    const slotRng = rng.fork(`slot-${i}`)
    const isDividerSlot =
      i > 0 &&
      i < middleCount - 1 &&
      previousKind !== 'concentric-divider' &&
      slotRng.chance(lerp(0.18, 0.34, densityNorm))

    if (isDividerSlot) {
      ringPlans.push({
        kind: 'concentric-divider',
        weight: slotRng.range(0.38, 0.55),
        slotIndex: i + 1,
      })
      previousKind = 'concentric-divider'
      continue
    }

    // Weight pattern selection gently by sharpness while avoiding immediate repeats
    const sharpT = (sharpness + 1) / 2
    const candidates = MIDDLE_PATTERNS.filter((k) => k !== previousKind).map((kind) => {
      let weight = 1
      if (kind === 'bead-ring' || kind === 'scallop-arch') {
        weight = lerp(1.5, 0.75, sharpT)
      } else if (kind === 'polygon-lattice' || kind === 'petal-ring') {
        weight = lerp(0.85, 1.55, sharpT)
      }
      return { item: kind, weight }
    })

    const chosen = slotRng.weightedPick(candidates)
    const weight =
      chosen === 'bead-ring'
        ? slotRng.range(0.68, 0.92)
        : slotRng.range(0.95, 1.35)

    ringPlans.push({ kind: chosen, weight, slotIndex: i + 1 })
    previousKind = chosen
  }

  ringPlans.push({
    kind: 'outer-crown',
    weight: 1.15,
    slotIndex: 99,
  })

  // Normalize weights to radial intervals within [0, 0.95] (leaving 5% margin for finials)
  const totalWeight = ringPlans.reduce((sum, r) => sum + r.weight, 0)
  const maxNormalizedRadius = 0.94
  const rings: RingSpec[] = []
  let currentR = 0

  for (let i = 0; i < ringPlans.length; i++) {
    const plan = ringPlans[i]
    const ringRng = rng.fork(`ring-${plan.slotIndex}`)
    const span = (plan.weight / totalWeight) * maxNormalizedRadius
    const baseInner = currentR
    const baseOuter = Math.min(maxNormalizedRadius, currentR + span)
    currentR = baseOuter

    // Apply radial overlap/intersection: expand ring bands into neighbors as overlap increases
    const isCore = i === 0
    const isOuter = i === ringPlans.length - 1
    const inwardBleed = isCore ? 0 : span * 0.68 * overlap
    const outwardBleed = isOuter ? 0 : span * 0.45 * overlap
    const innerRadius = isCore ? 0 : Math.max(0.04, baseInner - inwardBleed)
    const outerRadius = Math.min(maxNormalizedRadius, baseOuter + outwardBleed)

    // Alternate half-step phase offset on some rings for interlocking lotus depth
    const halfStepShift = i > 0 && ringRng.chance(0.5) ? Math.PI / symmetry : 0

    // Occasionally double or halve symmetry on inner/outer rings while keeping >= 6
    let ringSym: number = symmetry
    if (plan.kind === 'core-rosette' && symmetry >= 12 && ringRng.chance(0.45)) {
      ringSym = Math.max(6, Math.round(symmetry / 2))
    } else if (
      (plan.kind === 'bead-ring' || plan.kind === 'scallop-arch') &&
      outerRadius > 0.52 &&
      symmetry <= 16 &&
      densityNorm > 0.45 &&
      ringRng.chance(0.38)
    ) {
      ringSym = symmetry * 2
    }

    const colorProgress = ringPlans.length > 1 ? i / (ringPlans.length - 1) : 0
    const colorIndex = Math.floor(colorProgress * 4.99)
    const secondaryColorIndex = colorIndex + (ringRng.chance(0.5) ? 1 : 2)

    // Ring-level stroke weight hierarchy scales smoothly from uniform (1.0) to varied
    let variedRingScale = 1.0
    if (plan.kind === 'outer-crown' || plan.kind === 'core-rosette') {
      variedRingScale = 1.38
    } else if (plan.kind === 'polygon-lattice' || plan.kind === 'petal-ring') {
      variedRingScale = 1.18
    } else if (plan.kind === 'concentric-divider') {
      variedRingScale = 0.82
    } else {
      variedRingScale = 0.78
    }
    const strokeWeightScale = lerp(1.0, variedRingScale, lineVariation)

    rings.push({
      id: `ring-${i}-${plan.kind}`,
      kind: plan.kind,
      innerRadius,
      outerRadius,
      symmetry: Math.max(6, ringSym),
      phaseOffset: baseRotation + halfStepShift,
      colorIndex,
      secondaryColorIndex,
      variant: ringRng.int(0, 3),
      detailLevel: clamp(lerp(0.32, 1.0, densityNorm) + ringRng.range(-0.1, 0.1), 0.22, 1),
      sharpness,
      overlap,
      lineVariation,
      strokeWeightScale,
    })
  }

  return {
    version: 1,
    seed: params.seed,
    paletteId: params.paletteId,
    fillMode: params.fillMode,
    symmetry,
    mirrorAxes: true,
    density,
    sharpness,
    overlap,
    lineVariation,
    rings,
  }
}

/**
 * Evaluates a MandalaSpec into a renderer-agnostic MandalaScene containing
 * pure geometric primitives and gradient definitions.
 *
 * Layers are emitted outer-to-inner (painter's algorithm) so filled shapes
 * compose cleanly without overlapping artifacts while outlines remain crisp.
 */
export function buildMandalaScene(spec: MandalaSpec, radius: number): MandalaScene {
  const palette = getPaletteById(spec.paletteId)
  const gradients: GradientDef[] = []
  const layers: SceneLayer[] = []

  // Base stroke width scales proportionally with scene radius and inversely with density
  const densityNorm = (spec.density + 1) / 2
  const baseStrokeWidth = Math.max(
    1.0,
    radius * lerp(0.0052, 0.0032, densityNorm),
  )

  // Render outer-to-inner so inner rings sit cleanly atop outer ring bases
  for (let i = spec.rings.length - 1; i >= 0; i--) {
    const ring = spec.rings[i]
    const innerR = ring.innerRadius * radius
    const outerR = ring.outerRadius * radius
    const ringRatio = spec.rings.length > 1 ? i / (spec.rings.length - 1) : 0

    const primaryHex = getPaletteColor(palette, ring.colorIndex)
    const secondaryHex = getPaletteColor(palette, ring.secondaryColorIndex)
    const accentHex = getPaletteColor(palette, ring.colorIndex + 2)
    const strokeColor = getRingStrokeColor(palette, ringRatio, spec.fillMode)
    const strokeWidth = baseStrokeWidth * ring.strokeWeightScale

    let primaryStyle: PaintStyle
    let secondaryStyle: PaintStyle
    let accentFillStyle: PaintStyle

    if (spec.fillMode === 'none') {
      primaryStyle = { fill: null, stroke: strokeColor, strokeWidth }
      secondaryStyle = { fill: null, stroke: strokeColor, strokeWidth }
      accentFillStyle = { fill: null, stroke: strokeColor, strokeWidth }
    } else if (spec.fillMode === 'solid') {
      primaryStyle = { fill: primaryHex, stroke: strokeColor, strokeWidth }
      secondaryStyle = { fill: secondaryHex, stroke: strokeColor, strokeWidth }
      accentFillStyle = { fill: accentHex, stroke: strokeColor, strokeWidth }
    } else {
      // Gradient fill mode: per-ring radial gradients radiating smoothly across the band
      const primaryGradId = `grad-p-${i}`
      const secondaryGradId = `grad-s-${i}`
      const innerStopOffset = clamp(innerR / Math.max(1, outerR), 0, 0.92)

      gradients.push({
        id: primaryGradId,
        kind: 'radial',
        cx: 0,
        cy: 0,
        r: Math.max(1, outerR),
        stops: [
          { offset: 0, color: primaryHex },
          { offset: innerStopOffset, color: primaryHex },
          { offset: 1, color: secondaryHex },
        ],
      })

      gradients.push({
        id: secondaryGradId,
        kind: 'radial',
        cx: 0,
        cy: 0,
        r: Math.max(1, outerR),
        stops: [
          { offset: 0, color: secondaryHex },
          { offset: innerStopOffset, color: mixHex(primaryHex, secondaryHex, 0.4) },
          { offset: 1, color: accentHex },
        ],
      })

      primaryStyle = {
        fill: `url(#${primaryGradId})`,
        gradientId: primaryGradId,
        stroke: strokeColor,
        strokeWidth,
      }
      secondaryStyle = {
        fill: `url(#${secondaryGradId})`,
        gradientId: secondaryGradId,
        stroke: strokeColor,
        strokeWidth,
      }
      accentFillStyle = {
        fill: accentHex,
        stroke: strokeColor,
        strokeWidth,
      }
    }

    const outlineStyle: PaintStyle = {
      fill: null,
      stroke: strokeColor,
      strokeWidth,
    }

    const builder = PATTERN_REGISTRY[ring.kind]
    const shapes = builder({
      ring,
      innerR,
      outerR,
      primaryStyle,
      secondaryStyle,
      outlineStyle,
      accentFillStyle,
    })

    layers.push({
      id: ring.id,
      kind: ring.kind,
      shapes,
    })
  }

  return {
    spec,
    radius,
    background: palette.background,
    gradients,
    layers,
  }
}
