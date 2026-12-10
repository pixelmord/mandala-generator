import type {
  ArcPetalPrimitive,
  PaintStyle,
  Point2D,
} from './types.ts'

export const TWO_PI = Math.PI * 2

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function polarToCartesian(radius: number, angle: number): Point2D {
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  }
}

/**
 * DRY helper that iterates over `count` evenly spaced radial angles
 * starting from `phaseOffset`.
 */
export function forEachSymmetryAxis(
  count: number,
  phaseOffset: number,
  callback: (angle: number, index: number, step: number) => void,
): void {
  const safeCount = Math.max(6, Math.round(count))
  const step = TWO_PI / safeCount
  for (let i = 0; i < safeCount; i++) {
    callback(phaseOffset + i * step, i, step)
  }
}

/**
 * Generates vertices of a regular polygon centered at (cx, cy).
 * Enforces strictly 6+ sides per geometric constraint.
 */
export function regularPolygonPoints(
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation = 0,
): Point2D[] {
  const safeSides = Math.max(6, Math.round(sides))
  const points: Point2D[] = []
  const step = TWO_PI / safeSides
  for (let i = 0; i < safeSides; i++) {
    const angle = rotation + i * step
    points.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    })
  }
  return points
}

/**
 * Generates vertices of a star polygon with `pointsCount` outer tips
 * (enforces >= 6 tips, resulting in >= 12 total vertices).
 */
export function starPolygonPoints(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  pointsCount: number,
  rotation = 0,
): Point2D[] {
  const safePoints = Math.max(6, Math.round(pointsCount))
  const totalVertices = safePoints * 2
  const step = TWO_PI / totalVertices
  const points: Point2D[] = []
  for (let i = 0; i < totalVertices; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius
    const angle = rotation + i * step
    points.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    })
  }
  return points
}

/**
 * Constructs a symmetric vesica/ogive petal from two circular arcs
 * joining `base` (at innerR) and `tip` (at outerR) along `angle`.
 *
 * `halfWidth` is the perpendicular sagitta of each arc at the petal's midpoint.
 * Smaller halfWidth produces sharper, pointier petals; larger halfWidth produces
 * plumper, rounder petals.
 */
export function createArcPetal(
  angle: number,
  innerR: number,
  outerR: number,
  halfWidth: number,
  style: PaintStyle,
): ArcPetalPrimitive {
  const length = Math.max(1, outerR - innerR)
  // Clamp sagitta to strictly (0, length / 2) so both arcs are well-defined minor arcs.
  const sagitta = clamp(halfWidth, length * 0.06, length * 0.485)
  const halfChord = length / 2
  const arcRadius = (halfChord * halfChord + sagitta * sagitta) / (2 * sagitta)
  const centerOffset = arcRadius - sagitta

  const base = polarToCartesian(innerR, angle)
  const tip = polarToCartesian(outerR, angle)
  const mid = polarToCartesian((innerR + outerR) / 2, angle)

  // Unit perpendicular vector rotated +90deg from radial axis
  const perpX = -Math.sin(angle)
  const perpY = Math.cos(angle)

  // Left arc bulges in +perp direction, so its center is at mid - centerOffset * perp
  const leftCenter: Point2D = {
    x: mid.x - perpX * centerOffset,
    y: mid.y - perpY * centerOffset,
  }
  const leftStartAngle = Math.atan2(base.y - leftCenter.y, base.x - leftCenter.x)
  const leftEndAngle = Math.atan2(tip.y - leftCenter.y, tip.x - leftCenter.x)

  // Right arc bulges in -perp direction, so its center is at mid + centerOffset * perp
  const rightCenter: Point2D = {
    x: mid.x + perpX * centerOffset,
    y: mid.y + perpY * centerOffset,
  }
  const rightStartAngle = Math.atan2(tip.y - rightCenter.y, tip.x - rightCenter.x)
  const rightEndAngle = Math.atan2(base.y - rightCenter.y, base.x - rightCenter.x)

  return {
    type: 'arc-petal',
    base,
    tip,
    arcRadius,
    largeArc: false,
    leftCenter,
    leftStartAngle,
    leftEndAngle,
    rightCenter,
    rightStartAngle,
    rightEndAngle,
    style,
  }
}
