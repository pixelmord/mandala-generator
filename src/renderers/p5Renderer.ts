import type p5 from 'p5'
import type {
  GradientDef,
  MandalaScene,
  PaintStyle,
  ShapePrimitive,
} from '../core/types.ts'

function buildCanvasGradients(
  ctx: CanvasRenderingContext2D,
  gradients: readonly GradientDef[],
): Map<string, CanvasGradient> {
  const map = new Map<string, CanvasGradient>()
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
  ctx: CanvasRenderingContext2D,
  style: PaintStyle,
  gradients: Map<string, CanvasGradient>,
): void {
  if (style.fill !== null) {
    if (style.gradientId && gradients.has(style.gradientId)) {
      ctx.fillStyle = gradients.get(style.gradientId)!
    } else {
      ctx.fillStyle = style.fill
    }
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

function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: ShapePrimitive,
  gradients: Map<string, CanvasGradient>,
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
      ctx.moveTo(shape.base.x, shape.base.y)
      ctx.arc(
        shape.leftCenter.x,
        shape.leftCenter.y,
        shape.arcRadius,
        shape.leftStartAngle,
        shape.leftEndAngle,
        true,
      )
      ctx.arc(
        shape.rightCenter.x,
        shape.rightCenter.y,
        shape.arcRadius,
        shape.rightStartAngle,
        shape.rightEndAngle,
        true,
      )
      ctx.closePath()
      break
    }
  }

  applyPaint(ctx, shape.style, gradients)
}

/**
 * Renders a MandalaScene onto a p5.js 2D canvas.
 */
export function renderSceneToP5(p: p5, scene: MandalaScene): void {
  p.background(scene.background)

  const ctx = p.drawingContext as CanvasRenderingContext2D
  ctx.save()
  ctx.translate(p.width / 2, p.height / 2)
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
