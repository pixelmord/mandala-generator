import {
  clamp,
  createArcPetal,
  forEachSymmetryAxis,
  lerp,
  polarToCartesian,
  regularPolygonPoints,
  starPolygonPoints,
  TWO_PI,
} from './geometry.ts'
import type {
  PaintStyle,
  PatternKind,
  RingSpec,
  ShapePrimitive,
} from './types.ts'

export type StyleRole = 'primary' | 'secondary' | 'outline' | 'accent'
export type RingPaintStyles = Record<StyleRole, PaintStyle>

type WeightTier = 'bold' | 'medium' | 'fine' | 'hairline'

interface PatternRenderContext {
  ring: RingSpec
  innerR: number
  outerR: number
  sharpT: number
  ov: number
  sym: number
  style: (role: StyleRole, tier: WeightTier) => PaintStyle
}

type PatternBuilder = (ctx: PatternRenderContext) => ShapePrimitive[]

interface PatternDefinition {
  build: PatternBuilder
  /** Ring-level stroke weight multiplier when lineVariation = 1. */
  strokeWeightScale: number
}

const TIER_SCALE: Record<WeightTier, number> = {
  bold: 1.48,
  medium: 1.0,
  fine: 0.62,
  hairline: 0.38,
}

/**
 * Scales stroke thickness according to semantic tier and the user's
 * `lineVariation` setting (0 = completely uniform, 1 = expressive hierarchy).
 */
function tieredStyle(
  style: PaintStyle,
  tier: WeightTier,
  lineVariation: number,
): PaintStyle {
  const factor = lerp(1.0, TIER_SCALE[tier], clamp(lineVariation, 0, 1))
  return {
    ...style,
    strokeWidth: Math.max(0.55, style.strokeWidth * factor),
  }
}

/**
 * 1. Core Rosette — Central seed medallion combining concentric circles,
 *    overlapping ellipses/vesica petals, or a 6+ point inner star.
 */
const buildCoreRosette: PatternBuilder = ({ ring, outerR, sharpT, ov, sym, style }) => {
  const shapes: ShapePrimitive[] = []

  const boldPrimary = style('primary', 'bold')
  const medSecondary = style('secondary', 'medium')
  const fineOutline = style('outline', 'fine')
  const hairlineOutline = style('outline', 'hairline')
  const boldAccent = style('accent', 'medium')

  // Outer medallion backing circle or star polygon
  if (sharpT > 0.62) {
    const innerStarR = outerR * lerp(0.84, 0.64, (sharpT - 0.62) / 0.38)
    shapes.push({
      type: 'polygon',
      points: starPolygonPoints(0, 0, outerR, innerStarR, sym, ring.phaseOffset),
      style: boldPrimary,
    })
  } else {
    shapes.push({
      type: 'circle',
      cx: 0,
      cy: 0,
      r: outerR,
      style: boldPrimary,
    })
  }

  // Mid-ring radial petals or overlapping Seed-of-Life circles
  const petalOuter = outerR * lerp(0.88, 1.08, ov)
  const petalInner = outerR * lerp(0.14, 0.04, ov)
  if (sharpT < 0.3 && ring.variant % 2 === 0) {
    const circleR = outerR * lerp(0.44, 0.64, ov)
    const centerDist = outerR * lerp(0.44, 0.42, ov)
    forEachSymmetryAxis(sym, ring.phaseOffset, (angle) => {
      const pos = polarToCartesian(centerDist, angle)
      shapes.push({
        type: 'circle',
        cx: pos.x,
        cy: pos.y,
        r: circleR,
        style: fineOutline,
      })
    })
  } else {
    const halfWidth = (petalOuter - petalInner) * lerp(0.38, 0.15, sharpT) * lerp(1.0, 1.42, ov)
    forEachSymmetryAxis(sym, ring.phaseOffset, (angle) => {
      shapes.push(
        createArcPetal(angle, petalInner, petalOuter, halfWidth, medSecondary),
      )
      if (ring.detailLevel > 0.45) {
        shapes.push(
          createArcPetal(
            angle,
            petalInner * 1.3,
            petalOuter * 0.68,
            halfWidth * 0.54,
            hairlineOutline,
          ),
        )
      }
    })
  }

  // Central core jewel
  const centerR = outerR * lerp(0.28, 0.2, sharpT)
  if (sharpT > 0.55) {
    shapes.push({
      type: 'polygon',
      points: regularPolygonPoints(0, 0, centerR, Math.max(6, Math.min(12, sym)), ring.phaseOffset),
      style: boldAccent,
    })
  } else {
    shapes.push({
      type: 'circle',
      cx: 0,
      cy: 0,
      r: centerR,
      style: boldAccent,
    })
  }

  if (ring.detailLevel > 0.3) {
    shapes.push({
      type: 'circle',
      cx: 0,
      cy: 0,
      r: centerR * 0.46,
      style: fineOutline,
    })
  }

  return shapes
}

/**
 * 2. Concentric Divider — Architectural framing bands with optional
 *    nested rings, micro-pearls, or intersecting bead-chains.
 */
const buildConcentricDivider: PatternBuilder = ({ ring, innerR, outerR, sharpT, ov, style }) => {
  const shapes: ShapePrimitive[] = []
  const band = outerR - innerR

  const boldPrimary = style('primary', 'bold')
  const fineOutline = style('outline', 'fine')
  const hairlineSecondary = style('secondary', 'hairline')

  // Base framing ring (smooth circle when soft, subtle 6+ polygon when very sharp)
  if (sharpT > 0.8 && ring.variant % 2 === 1) {
    const sides = Math.max(6, ring.symmetry)
    shapes.push({
      type: 'polygon',
      points: regularPolygonPoints(0, 0, outerR, sides, ring.phaseOffset),
      style: boldPrimary,
    })
    shapes.push({
      type: 'polygon',
      points: regularPolygonPoints(0, 0, innerR, sides, ring.phaseOffset),
      style: fineOutline,
    })
  } else {
    shapes.push({
      type: 'circle',
      cx: 0,
      cy: 0,
      r: outerR,
      style: boldPrimary,
    })
    if (band > 4) {
      shapes.push({
        type: 'circle',
        cx: 0,
        cy: 0,
        r: innerR + band * 0.5,
        style: fineOutline,
      })
    }
  }

  // Micro-beads or overlapping ellipses along the divider midline
  if (ring.detailLevel > 0.3 && band > 5) {
    const midR = (innerR + outerR) / 2
    const beadCount = Math.max(6, ring.symmetry * (ring.detailLevel > 0.65 ? 2 : 1))
    const chord = (TWO_PI * midR) / beadCount
    const maxBeadR = Math.min(
      band * lerp(0.32, 0.62, ov),
      chord * lerp(0.38, 0.72, ov),
    )
    if (maxBeadR > 1.4) {
      forEachSymmetryAxis(beadCount, ring.phaseOffset, (angle) => {
        const pos = polarToCartesian(midR, angle)
        if (sharpT > 0.65) {
          shapes.push({
            type: 'ellipse',
            cx: pos.x,
            cy: pos.y,
            rx: maxBeadR * 1.28,
            ry: maxBeadR * 0.55,
            rotation: angle,
            style: hairlineSecondary,
          })
        } else {
          shapes.push({
            type: 'circle',
            cx: pos.x,
            cy: pos.y,
            r: maxBeadR,
            style: hairlineSecondary,
          })
        }
      })
    }
  }

  return shapes
}

/**
 * 3. Bead Ring — Concentric necklaces of tangent or deeply intersecting
 *    circles, double-rimmed pearls, or faceted 6+ sided geometric jewels.
 */
const buildBeadRing: PatternBuilder = ({ ring, innerR, outerR, sharpT, ov, style }) => {
  const shapes: ShapePrimitive[] = []
  const midR = (innerR + outerR) / 2
  const band = outerR - innerR

  const boldPrimary = style('primary', 'bold')
  const medSecondary = style('secondary', 'medium')
  const medAccent = style('accent', 'medium')
  const fineOutline = style('outline', 'fine')
  const hairlineAccent = style('accent', 'hairline')

  // Backing circle (omit at very high overlap so intersecting rings breathe)
  if (ov < 0.72) {
    shapes.push({
      type: 'circle',
      cx: 0,
      cy: 0,
      r: outerR,
      style: boldPrimary,
    })
  }

  const count = Math.max(6, ring.symmetry * (ring.detailLevel > 0.72 ? 2 : 1))
  const chordSpacing = (TWO_PI * midR) / count
  const baseBeadR = Math.min(band * 0.44, chordSpacing * 0.44)
  // Overlap expands beads past tangent contact into intersecting Venn chains
  const overlapScale = lerp(1.0, 1.85, ov)
  const beadR = clamp(baseBeadR * overlapScale, 2.5, Math.min(band * 0.82, chordSpacing * 0.92))

  forEachSymmetryAxis(count, ring.phaseOffset, (angle, idx) => {
    const pos = polarToCartesian(midR, angle)
    const isAlt = ring.variant % 2 === 1 && idx % 2 === 1
    const r = isAlt ? beadR * 0.76 : beadR

    if (sharpT > 0.6) {
      const gemSides = sharpT > 0.82 ? 6 : 8
      shapes.push({
        type: 'polygon',
        points: regularPolygonPoints(pos.x, pos.y, r * 1.06, gemSides, angle),
        style: isAlt ? medAccent : medSecondary,
      })
    } else if (sharpT > 0.2) {
      shapes.push({
        type: 'ellipse',
        cx: pos.x,
        cy: pos.y,
        rx: r * 1.14,
        ry: r * lerp(0.95, 0.7, (sharpT - 0.2) / 0.4),
        rotation: angle,
        style: isAlt ? medAccent : medSecondary,
      })
    } else {
      shapes.push({
        type: 'circle',
        cx: pos.x,
        cy: pos.y,
        r,
        style: isAlt ? medAccent : medSecondary,
      })
    }

    // Inner concentric eye / pupil inside each bead
    if (ring.detailLevel > 0.28 && r > 4.2) {
      shapes.push({
        type: 'circle',
        cx: pos.x,
        cy: pos.y,
        r: r * 0.48,
        style: fineOutline,
      })
    }

    // Satellite micro-pearls between main beads at high density
    if (ring.detailLevel > 0.62 && chordSpacing > baseBeadR * 2.05) {
      const halfStep = TWO_PI / (count * 2)
      const satPos = polarToCartesian(midR, angle + halfStep)
      const satR = Math.max(1.5, baseBeadR * 0.28)
      shapes.push({
        type: 'circle',
        cx: satPos.x,
        cy: satPos.y,
        r: satR,
        style: hairlineAccent,
      })
    }
  })

  return shapes
}

/**
 * 4. Petal Ring — Lotus & vesica arc petals radiating symmetrically.
 *    Overlap widens petals into lush intersecting lotus blossoms and adds
 *    counter-phased shadow petals.
 */
const buildPetalRing: PatternBuilder = ({ ring, innerR, outerR, sharpT, ov, sym, style }) => {
  const shapes: ShapePrimitive[] = []
  const petalLength = Math.max(4, outerR - innerR)
  const angularWidth = (TWO_PI * ((innerR + outerR) * 0.5)) / sym

  const boldPrimary = style('primary', 'bold')
  const medSecondary = style('secondary', 'medium')
  const fineOutline = style('outline', 'fine')
  const hairlineOutline = style('outline', 'hairline')
  const hairlineAccent = style('accent', 'hairline')

  // Overlap allows petals to widen past adjacent spoke boundaries and intersect cleanly
  const maxWidthByAngle = angularWidth * lerp(0.54, 0.38, sharpT) * lerp(1.0, 1.75, ov)
  const widthByLength = petalLength * lerp(0.46, 0.17, sharpT) * lerp(1.0, 1.35, ov)
  const halfWidth = Math.min(maxWidthByAngle, widthByLength)

  // Secondary interlocking shadow petals appear earlier as overlap or density increases
  if (ring.detailLevel > 0.45 || ov > 0.25) {
    const halfStep = Math.PI / sym
    forEachSymmetryAxis(sym, ring.phaseOffset + halfStep, (angle) => {
      shapes.push(
        createArcPetal(
          angle,
          innerR * 0.94,
          outerR * lerp(0.94, 1.0, ov),
          halfWidth * lerp(0.86, 1.05, ov),
          medSecondary,
        ),
      )
    })
  }

  // Primary lotus petals
  forEachSymmetryAxis(sym, ring.phaseOffset, (angle) => {
    shapes.push(createArcPetal(angle, innerR * 0.94, outerR, halfWidth, boldPrimary))

    // Nested inner petal contour
    if (ring.detailLevel > 0.22) {
      shapes.push(
        createArcPetal(
          angle,
          innerR + petalLength * 0.12,
          outerR - petalLength * 0.12,
          halfWidth * 0.6,
          fineOutline,
        ),
      )
    }

    // Second inner echo + central jewel dot at high density
    if (ring.detailLevel > 0.58) {
      shapes.push(
        createArcPetal(
          angle,
          innerR + petalLength * 0.24,
          outerR - petalLength * 0.28,
          halfWidth * 0.32,
          hairlineOutline,
        ),
      )
      const jewelPos = polarToCartesian(innerR + petalLength * 0.54, angle)
      const jewelR = clamp(halfWidth * 0.2, 1.8, 7)
      shapes.push({
        type: 'circle',
        cx: jewelPos.x,
        cy: jewelPos.y,
        r: jewelR,
        style: hairlineAccent,
      })
    }
  })

  return shapes
}

/**
 * 5. Scallop Arch — Semicircular/elliptical domes or pointed ogive arches.
 *    High overlap widens arches so neighbors cross and weave like Gothic tracery.
 */
const buildScallopArch: PatternBuilder = ({ ring, innerR, outerR, sharpT, ov, sym, style }) => {
  const shapes: ShapePrimitive[] = []
  const band = Math.max(4, outerR - innerR)
  const chordHalf = Math.sin(Math.PI / sym) * innerR

  const boldPrimary = style('primary', 'bold')
  const medSecondary = style('secondary', 'medium')
  const fineOutline = style('outline', 'fine')
  const hairlineOutline = style('outline', 'hairline')
  const hairlineAccent = style('accent', 'hairline')

  forEachSymmetryAxis(sym, ring.phaseOffset, (angle) => {
    if (sharpT > 0.45) {
      const archHalfW = Math.min(
        chordHalf * lerp(0.96, 1.75, ov),
        band * lerp(0.55, 0.28, (sharpT - 0.45) / 0.55) * lerp(1.0, 1.45, ov),
      )
      shapes.push(createArcPetal(angle, innerR * 0.92, outerR, archHalfW, boldPrimary))

      const nestedCount = ring.detailLevel > 0.6 ? 2 : ring.detailLevel > 0.25 ? 1 : 0
      for (let k = 1; k <= nestedCount; k++) {
        const inset = k * 0.22
        shapes.push(
          createArcPetal(
            angle,
            innerR * 0.94 + band * inset * 0.4,
            outerR - band * inset,
            archHalfW * (1 - inset * 0.92),
            k === 1 ? fineOutline : hairlineOutline,
          ),
        )
      }
    } else {
      const basePos = polarToCartesian(innerR, angle)
      const rx = band * lerp(1.02, 0.95, sharpT / 0.45) * lerp(1.0, 1.15, ov)
      const ry = Math.min(
        chordHalf * lerp(1.04, 1.85, ov),
        band * lerp(1.12, 1.75, ov),
      )

      shapes.push({
        type: 'arc',
        cx: basePos.x,
        cy: basePos.y,
        rx,
        ry,
        startAngle: -Math.PI / 2,
        endAngle: Math.PI / 2,
        rotation: angle,
        closed: true,
        style: boldPrimary,
      })

      const nestedCount = ring.detailLevel > 0.6 ? 2 : ring.detailLevel > 0.25 ? 1 : 0
      for (let k = 1; k <= nestedCount; k++) {
        const scale = 1 - k * 0.26
        shapes.push({
          type: 'arc',
          cx: basePos.x,
          cy: basePos.y,
          rx: rx * scale,
          ry: ry * scale,
          startAngle: -Math.PI / 2,
          endAngle: Math.PI / 2,
          rotation: angle,
          closed: false,
          style: k === 1 ? fineOutline : hairlineOutline,
        })
      }
    }

    // Center accent bead inside the arch
    if (ring.detailLevel > 0.4) {
      const dotPos = polarToCartesian(innerR + band * 0.42, angle)
      const dotR = clamp(band * 0.14, 1.8, 6.5)
      shapes.push({
        type: 'circle',
        cx: dotPos.x,
        cy: dotPos.y,
        r: dotR,
        style: medSecondary,
      })
    }

    // Crest pearl dot perched just outside the arch peak at high density
    if (ring.detailLevel > 0.74) {
      const tipPos = polarToCartesian(outerR + Math.max(3, band * 0.14), angle)
      shapes.push({
        type: 'circle',
        cx: tipPos.x,
        cy: tipPos.y,
        r: clamp(band * 0.09, 1.5, 4),
        style: hairlineAccent,
      })
    }
  })

  return shapes
}

/**
 * 6. Polygon Lattice — Regular and star polygons (strictly 6+ sides),
 *    with counter-rotated sacred geometry layers and intersecting star overlays.
 */
const buildPolygonLattice: PatternBuilder = ({ ring, innerR, outerR, sharpT, ov, sym, style }) => {
  const shapes: ShapePrimitive[] = []
  const halfStep = Math.PI / sym

  const boldPrimary = style('primary', 'bold')
  const medSecondary = style('secondary', 'medium')
  const fineOutline = style('outline', 'fine')
  const hairlineAccent = style('accent', 'hairline')

  // Star inner radius digs deeper into the inner rings when overlap is high
  const starInnerRatio = lerp(0.96, 0.62, sharpT) * lerp(1.0, 0.84, ov)
  const starInnerR = Math.max(innerR * lerp(0.9, 0.62, ov), outerR * starInnerRatio)

  // Back counter-rotated polygon/star layer
  if (sharpT < 0.25 && ov < 0.4) {
    shapes.push({
      type: 'polygon',
      points: regularPolygonPoints(0, 0, outerR, sym, ring.phaseOffset + halfStep),
      style: medSecondary,
    })
  } else {
    shapes.push({
      type: 'polygon',
      points: starPolygonPoints(0, 0, outerR, starInnerR, sym, ring.phaseOffset + halfStep),
      style: medSecondary,
    })
  }

  // Front primary polygon/star layer
  if (sharpT < 0.25 && ov < 0.4) {
    shapes.push({
      type: 'polygon',
      points: regularPolygonPoints(0, 0, outerR * 0.97, sym, ring.phaseOffset),
      style: boldPrimary,
    })
  } else {
    shapes.push({
      type: 'polygon',
      points: starPolygonPoints(0, 0, outerR * 0.98, starInnerR * 0.97, sym, ring.phaseOffset),
      style: boldPrimary,
    })
  }

  // Extra quarter-step rotated intersecting polygon weave at higher overlap
  if (ov > 0.35) {
    const quarterStep = halfStep * 0.5
    shapes.push({
      type: 'polygon',
      points: regularPolygonPoints(0, 0, outerR * 0.92, sym, ring.phaseOffset + quarterStep),
      style: fineOutline,
    })
  }

  // Nested inner polygon echo
  if (ring.detailLevel > 0.3) {
    const midR = lerp(innerR, outerR, 0.56)
    shapes.push({
      type: 'polygon',
      points: regularPolygonPoints(0, 0, midR, sym, ring.phaseOffset),
      style: fineOutline,
    })
  }

  // Vertex pearls at outer polygon tips
  if (ring.detailLevel > 0.58) {
    const beadR = clamp((outerR - innerR) * 0.13, 1.8, 5.5)
    forEachSymmetryAxis(sym, ring.phaseOffset, (angle) => {
      const tip = polarToCartesian(outerR * 0.98, angle)
      shapes.push({
        type: 'circle',
        cx: tip.x,
        cy: tip.y,
        r: beadR,
        style: hairlineAccent,
      })
    })
  }

  return shapes
}

/**
 * 7. Ellipse Fan — Overlapping radially rotated ellipses creating
 *    guilloché / spirograph woven geometry.
 */
const buildEllipseFan: PatternBuilder = ({ ring, innerR, outerR, sharpT, ov, sym, style }) => {
  const shapes: ShapePrimitive[] = []
  const midR = (innerR + outerR) / 2
  const band = Math.max(4, outerR - innerR)

  const boldPrimary = style('primary', 'bold')
  const medSecondary = style('secondary', 'medium')
  const fineOutline = style('outline', 'fine')

  // Backing circle (hidden at high overlap so guilloché weave stays airy and crisp)
  if (ov < 0.65) {
    shapes.push({
      type: 'circle',
      cx: 0,
      cy: 0,
      r: outerR,
      style: boldPrimary,
    })
  }

  const rx = band * lerp(0.5, 0.86, ov)
  const ry = band * lerp(0.46, 0.18, sharpT) * lerp(1.0, 1.68, ov)

  forEachSymmetryAxis(sym, ring.phaseOffset, (angle) => {
    const pos = polarToCartesian(midR, angle)
    shapes.push({
      type: 'ellipse',
      cx: pos.x,
      cy: pos.y,
      rx,
      ry,
      rotation: angle,
      style: medSecondary,
    })
  })

  // Phase-shifted weave layer
  if (ring.detailLevel > 0.36 || ov > 0.3) {
    const halfStep = Math.PI / sym
    forEachSymmetryAxis(sym, ring.phaseOffset + halfStep, (angle) => {
      const pos = polarToCartesian(midR, angle)
      shapes.push({
        type: 'ellipse',
        cx: pos.x,
        cy: pos.y,
        rx: rx * 0.9,
        ry: ry * 0.84,
        rotation: angle,
        style: fineOutline,
      })
    })
  }

  return shapes
}

/**
 * 8. Outer Crown — Signature perimeter finial combining pointed lotus crowns,
 *    star polygons, or scalloped arc halos with floating pearl tips.
 */
const buildOuterCrown: PatternBuilder = ({ ring, innerR, outerR, sharpT, ov, sym, style }) => {
  const shapes: ShapePrimitive[] = []
  const band = Math.max(4, outerR - innerR)
  const halfStep = Math.PI / sym

  const boldPrimary = style('primary', 'bold')
  const medSecondary = style('secondary', 'medium')
  const fineOutline = style('outline', 'fine')
  const hairlineOutline = style('outline', 'hairline')
  const medAccent = style('accent', 'fine')

  // Background halo star when sharp or high overlap
  if (sharpT > 0.32 || ov > 0.4) {
    shapes.push({
      type: 'polygon',
      points: starPolygonPoints(
        0,
        0,
        outerR * 0.96,
        innerR + band * lerp(0.25, 0.08, ov),
        sym,
        ring.phaseOffset + halfStep,
      ),
      style: medSecondary,
    })
  }

  // Primary crown elements
  const chordHalf = Math.sin(Math.PI / sym) * innerR
  forEachSymmetryAxis(sym, ring.phaseOffset, (angle) => {
    if (sharpT < 0.28) {
      const basePos = polarToCartesian(innerR, angle)
      shapes.push({
        type: 'arc',
        cx: basePos.x,
        cy: basePos.y,
        rx: band * 0.92,
        ry: Math.min(chordHalf * lerp(1.02, 1.72, ov), band * lerp(1.05, 1.55, ov)),
        startAngle: -Math.PI / 2,
        endAngle: Math.PI / 2,
        rotation: angle,
        closed: true,
        style: boldPrimary,
      })
    } else {
      const halfW = Math.min(
        chordHalf * lerp(0.95, 1.72, ov),
        band * lerp(0.46, 0.22, sharpT) * lerp(1.0, 1.45, ov),
      )
      shapes.push(createArcPetal(angle, innerR * 0.94, outerR * 0.96, halfW, boldPrimary))

      if (ring.detailLevel > 0.28) {
        shapes.push(
          createArcPetal(
            angle,
            innerR + band * 0.14,
            outerR * 0.84,
            halfW * 0.54,
            fineOutline,
          ),
        )
      }
    }

    // Floating finial pearl above each crown tip
    const finialDist = outerR * (sharpT < 0.28 ? 0.98 : 1.01)
    const finialR = clamp(band * 0.095, 1.8, 4.8)
    const tipPos = polarToCartesian(finialDist, angle)
    shapes.push({
      type: 'circle',
      cx: tipPos.x,
      cy: tipPos.y,
      r: finialR,
      style: medAccent,
    })

    // Flanking micro-pearls at high density
    if (ring.detailLevel > 0.62) {
      const offsetAngle = (TWO_PI / sym) * 0.16
      for (const sign of [-1, 1]) {
        const p = polarToCartesian(finialDist * 0.97, angle + sign * offsetAngle)
        shapes.push({
          type: 'circle',
          cx: p.x,
          cy: p.y,
          r: finialR * 0.62,
          style: hairlineOutline,
        })
      }
    }
  })

  return shapes
}

const PATTERN_REGISTRY: Record<PatternKind, PatternDefinition> = {
  'core-rosette': { build: buildCoreRosette, strokeWeightScale: 1.38 },
  'concentric-divider': { build: buildConcentricDivider, strokeWeightScale: 0.82 },
  'bead-ring': { build: buildBeadRing, strokeWeightScale: 0.78 },
  'petal-ring': { build: buildPetalRing, strokeWeightScale: 1.18 },
  'scallop-arch': { build: buildScallopArch, strokeWeightScale: 0.78 },
  'polygon-lattice': { build: buildPolygonLattice, strokeWeightScale: 1.18 },
  'ellipse-fan': { build: buildEllipseFan, strokeWeightScale: 0.78 },
  'outer-crown': { build: buildOuterCrown, strokeWeightScale: 1.38 },
}

export function getPatternStrokeWeightScale(kind: PatternKind): number {
  return PATTERN_REGISTRY[kind].strokeWeightScale
}

export function buildPatternShapes(
  ring: RingSpec,
  innerR: number,
  outerR: number,
  styles: RingPaintStyles,
): ShapePrimitive[] {
  const definition = PATTERN_REGISTRY[ring.kind]
  return definition.build({
    ring,
    innerR,
    outerR,
    sharpT: (ring.sharpness + 1) / 2,
    ov: ring.overlap,
    sym: Math.max(6, ring.symmetry),
    style: (role, tier) => tieredStyle(styles[role], tier, ring.lineVariation),
  })
}
