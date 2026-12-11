import type p5 from 'p5'
import type {
  GradientDef,
  MandalaScene,
  PaintStyle,
  Point2D,
  ShapePrimitive,
} from '../core/types.ts'

export interface CanvasGradientLike {
  addColorStop(offset: number, color: string): void
}

export interface Canvas2DContextLike {
  fillStyle: string | CanvasGradientLike | CanvasPattern
  strokeStyle: string | CanvasGradientLike | CanvasPattern
  lineWidth: number
  lineJoin: CanvasLineJoin
  lineCap: CanvasLineCap
  globalAlpha: number
  save(): void
  restore(): void
  translate(x: number, y: number): void
  fillRect(x: number, y: number, w: number, h: number): void
  beginPath(): void
  closePath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean,
  ): void
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
  ): void
  fill(): void
  stroke(): void
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): CanvasGradientLike
  createLinearGradient(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): CanvasGradientLike
}

function buildCanvasGradients(
  ctx: Canvas2DContextLike,
  gradients: readonly GradientDef[],
): Map<string, CanvasGradientLike> {
  const map = new Map<string, CanvasGradientLike>()
  for (const def of gradients) {
    const grad =
      def.kind === 'radial'
        ? ctx.createRadialGradient(def.cx, def.cy, 0, def.cx, def.cy, def.r)
        : ctx.createLinearGradient(def.x1, def.y1, def.x2, def.y2)

    for (const stop of def.stops) {
      grad.addColorStop(stop.offset, stop.color)
    }
    map.set(def.id, grad)
  }
  return map
}

function applyPaint(
  ctx: Canvas2DContextLike,
  style: PaintStyle,
  gradients: Map<string, CanvasGradientLike>,
): void {
  let hasFill = false
  if (style.fill.kind === 'solid') {
    ctx.fillStyle = style.fill.color
    hasFill = true
  } else if (style.fill.kind === 'gradient') {
    const gradient = gradients.get(style.fill.id)
    if (gradient) {
      ctx.fillStyle = gradient
      hasFill = true
    }
  }

  if (hasFill) {
    if (style.fillOpacity !== undefined && style.fillOpacity < 1) {
      ctx.save()
      ctx.globalAlpha = style.fillOpacity
      ctx.fill()
      ctx.restore()
    } else {
      ctx.fill()
    }
  }

  // Outlines are ALWAYS drawn across all fill modes.
  ctx.strokeStyle = style.stroke
  ctx.lineWidth = style.strokeWidth
  ctx.stroke()
}

function computeArcPetalCenters(base: Point2D, tip: Point2D, arcRadius: number) {
  const dx = tip.x - base.x
  const dy = tip.y - base.y
  const chord = Math.hypot(dx, dy)
  const halfChord = chord / 2
  const r = Math.max(arcRadius, halfChord)
  const centerOffset = Math.sqrt(Math.max(0, r * r - halfChord * halfChord))

  const midX = (base.x + tip.x) / 2
  const midY = (base.y + tip.y) / 2
  const ux = chord > 0 ? dx / chord : 1
  const uy = chord > 0 ? dy / chord : 0
  const perpX = -uy
  const perpY = ux

  const leftCenter: Point2D = {
    x: midX - perpX * centerOffset,
    y: midY - perpY * centerOffset,
  }
  const rightCenter: Point2D = {
    x: midX + perpX * centerOffset,
    y: midY + perpY * centerOffset,
  }

  return {
    r,
    leftCenter,
    leftStartAngle: Math.atan2(base.y - leftCenter.y, base.x - leftCenter.x),
    leftEndAngle: Math.atan2(tip.y - leftCenter.y, tip.x - leftCenter.x),
    rightCenter,
    rightStartAngle: Math.atan2(tip.y - rightCenter.y, tip.x - rightCenter.x),
    rightEndAngle: Math.atan2(base.y - rightCenter.y, base.x - rightCenter.x),
  }
}

function drawShape(
  ctx: Canvas2DContextLike,
  shape: ShapePrimitive,
  gradients: Map<string, CanvasGradientLike>,
): void {
  ctx.beginPath()

  switch (shape.type) {
    case 'circle': {
      ctx.arc(shape.cx, shape.cy, shape.r, 0, Math.PI * 2)
      break
    }

    case 'ellipse': {
      ctx.ellipse(
        shape.cx,
        shape.cy,
        shape.rx,
        shape.ry,
        shape.rotation,
        0,
        Math.PI * 2,
      )
      break
    }

    case 'arc': {
      ctx.ellipse(
        shape.cx,
        shape.cy,
        shape.rx,
        shape.ry,
        shape.rotation,
        shape.startAngle,
        shape.endAngle,
      )
      if (shape.closed) {
        ctx.closePath()
      }
      break
    }

    case 'polygon': {
      if (shape.points.length < 6) return
      ctx.moveTo(shape.points[0].x, shape.points[0].y)
      for (let i = 1; i < shape.points.length; i++) {
        ctx.lineTo(shape.points[i].x, shape.points[i].y)
      }
      ctx.closePath()
      break
    }

    case 'arc-petal': {
      const arcs = computeArcPetalCenters(shape.base, shape.tip, shape.arcRadius)
      ctx.moveTo(shape.base.x, shape.base.y)
      ctx.arc(
        arcs.leftCenter.x,
        arcs.leftCenter.y,
        arcs.r,
        arcs.leftStartAngle,
        arcs.leftEndAngle,
        true,
      )
      ctx.arc(
        arcs.rightCenter.x,
        arcs.rightCenter.y,
        arcs.r,
        arcs.rightStartAngle,
        arcs.rightEndAngle,
        true,
      )
      ctx.closePath()
      break
    }
  }

  applyPaint(ctx, shape.style, gradients)
}

/**
 * Renders a MandalaScene onto any 2D canvas context.
 */
export function renderSceneToCanvas2D(
  ctx: Canvas2DContextLike,
  width: number,
  height: number,
  scene: MandalaScene,
): void {
  ctx.save()
  ctx.fillStyle = scene.background
  ctx.fillRect(0, 0, width, height)

  ctx.translate(width / 2, height / 2)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const gradients = buildCanvasGradients(ctx, scene.gradients)

  for (const layer of scene.layers) {
    for (const shape of layer.shapes) {
      drawShape(ctx, shape, gradients)
    }
  }

  ctx.restore()
}

/**
 * Renders a MandalaScene onto a p5.js 2D canvas.
 */
export function renderSceneToP5(p: p5, scene: MandalaScene): void {
  const ctx = p.drawingContext as CanvasRenderingContext2D
  renderSceneToCanvas2D(ctx, p.width, p.height, scene)
}
