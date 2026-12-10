/**
 * Core domain types for the procedural mandala generator.
 *
 * The pipeline is intentionally split into:
 *   MandalaParams -> MandalaSpec (JSON-serializable blueprint, AI-ready)
 *                 -> MandalaScene (renderer-agnostic geometric primitives)
 *                 -> P5Renderer | SvgRenderer
 */

export type FillMode = 'none' | 'solid' | 'gradient'

export interface MandalaParams {
  seed: string
  paletteId: string
  /** Density modifier in [-1, 1]: -1 is medium-airy, 0 is rich, +1 is ultra-intricate. */
  density: number
  /** Form contour in [-1, 1]: -1 is soft/rounded, 0 is balanced, +1 is sharp/pointed. */
  sharpness: number
  /** Shape size & overlap/intersection in [0, 1]: 0 is crisp separation, 1 is deep weave. */
  overlap: number
  /** Stroke thickness variation in [0, 1]: 0 is uniform, 1 is bold structural vs fine detail. */
  lineVariation: number
  fillMode: FillMode
}

export interface ColorPalette {
  id: string
  name: string
  description: string
  background: string
  stroke: string
  /** Ordered from center-most accent to outer-most accent. */
  colors: readonly string[]
  /** Whether the canvas backdrop is dark (used to tune UI framing). */
  isDark: boolean
}

export type PatternKind =
  | 'core-rosette'
  | 'concentric-divider'
  | 'bead-ring'
  | 'petal-ring'
  | 'scallop-arch'
  | 'polygon-lattice'
  | 'ellipse-fan'
  | 'outer-crown'

/**
 * JSON-serializable description of a single concentric ring.
 * A future generative AI layer can synthesize or edit MandalaSpec directly.
 */
export interface RingSpec {
  id: string
  kind: PatternKind
  /** Normalized inner radius in [0, 1]. */
  innerRadius: number
  /** Normalized outer radius in [0, 1]. */
  outerRadius: number
  /** Rotational symmetry count for this ring (always >= 6). */
  symmetry: number
  /** Angular phase offset in radians (e.g. half-step for interlocking layers). */
  phaseOffset: number
  /** Primary palette color index. */
  colorIndex: number
  /** Secondary palette color index (used for gradients & nested details). */
  secondaryColorIndex: number
  /** Pattern-specific variant index. */
  variant: number
  /** Detail level in [0, 1] derived from density. */
  detailLevel: number
  /** Form sharpness in [-1, 1] (-1 = soft/round, +1 = sharp/pointed). */
  sharpness: number
  /** Element overlap/intersection factor in [0, 1]. */
  overlap: number
  /** Line thickness variation factor in [0, 1]. */
  lineVariation: number
  /** Relative stroke weight multiplier. */
  strokeWeightScale: number
}

export interface MandalaSpec {
  version: 1
  seed: string
  paletteId: string
  fillMode: FillMode
  /** Base rotational symmetry order (6, 8, 10, 12, 16, 18, 20, 24, 28, or 32). */
  symmetry: number
  /** Reflectional mirror symmetry across each radial axis. */
  mirrorAxes: boolean
  density: number
  sharpness: number
  overlap: number
  lineVariation: number
  rings: RingSpec[]
}

export interface Point2D {
  x: number
  y: number
}

export interface GradientStop {
  offset: number
  color: string
}

export interface RadialGradientDef {
  id: string
  kind: 'radial'
  cx: number
  cy: number
  r: number
  stops: GradientStop[]
}

export interface LinearGradientDef {
  id: string
  kind: 'linear'
  x1: number
  y1: number
  x2: number
  y2: number
  stops: GradientStop[]
}

export type GradientDef = RadialGradientDef | LinearGradientDef

export interface PaintStyle {
  /** Solid hex/CSS color, `url(#gradientId)`, or `null` for no fill. */
  fill: string | null
  /** Gradient id when fill uses a defined gradient. */
  gradientId?: string
  /** Outline stroke color (always present). */
  stroke: string
  /** Outline stroke width in scene coordinates. */
  strokeWidth: number
  /** Optional fill opacity in [0, 1]. */
  fillOpacity?: number
}

export interface CirclePrimitive {
  type: 'circle'
  cx: number
  cy: number
  r: number
  style: PaintStyle
}

export interface EllipsePrimitive {
  type: 'ellipse'
  cx: number
  cy: number
  rx: number
  ry: number
  /** Rotation in radians around (cx, cy). */
  rotation: number
  style: PaintStyle
}

export interface ArcPrimitive {
  type: 'arc'
  cx: number
  cy: number
  rx: number
  ry: number
  startAngle: number
  endAngle: number
  /** Rotation of the ellipse axes in radians. */
  rotation: number
  /** If true, closes the chord back to the start point. */
  closed: boolean
  style: PaintStyle
}

/**
 * Polygon with strictly 6 or more vertices (regular or star polygon).
 */
export interface PolygonPrimitive {
  type: 'polygon'
  points: Point2D[]
  style: PaintStyle
}

/**
 * Symmetric geometric petal/ogive constructed from two circular arcs
 * meeting at `base` and `tip`.
 */
export interface ArcPetalPrimitive {
  type: 'arc-petal'
  base: Point2D
  tip: Point2D
  /** Circular arc radius for each side of the petal. */
  arcRadius: number
  /** Large-arc flag for SVG arc command (always false for convex petals). */
  largeArc: boolean
  /** Left arc circle center (for p5 rendering without path-parsing). */
  leftCenter: Point2D
  leftStartAngle: number
  leftEndAngle: number
  /** Right arc circle center. */
  rightCenter: Point2D
  rightStartAngle: number
  rightEndAngle: number
  style: PaintStyle
}

export type ShapePrimitive =
  | CirclePrimitive
  | EllipsePrimitive
  | ArcPrimitive
  | PolygonPrimitive
  | ArcPetalPrimitive

export interface SceneLayer {
  id: string
  kind: PatternKind
  shapes: ShapePrimitive[]
}

export interface MandalaScene {
  spec: MandalaSpec
  /** Scene coordinate space is [-radius, +radius] centered at (0, 0). */
  radius: number
  background: string
  gradients: GradientDef[]
  /** Ordered back-to-front (outer rings first, inner rings on top). */
  layers: SceneLayer[]
}

export interface SavedMandalaEntry {
  id: string
  params: MandalaParams
  createdAt: number
}
