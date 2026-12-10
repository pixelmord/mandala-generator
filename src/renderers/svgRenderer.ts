import type {
  GradientDef,
  MandalaScene,
  PaintStyle,
  ShapePrimitive,
} from '../core/types.ts'

function fmt(n: number): string {
  return Number(n.toFixed(3)).toString()
}

function escapeAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function styleAttrs(style: PaintStyle): string {
  const fill = style.fill === null ? 'none' : style.fill
  const parts = [
    `fill="${escapeAttr(fill)}"`,
    `stroke="${escapeAttr(style.stroke)}"`,
    `stroke-width="${fmt(style.strokeWidth)}"`,
    `stroke-linejoin="round"`,
    `stroke-linecap="round"`,
  ]
  if (style.fill !== null && style.fillOpacity !== undefined && style.fillOpacity < 1) {
    parts.push(`fill-opacity="${fmt(style.fillOpacity)}"`)
  }
  return parts.join(' ')
}

function renderGradientDef(def: GradientDef): string {
  const stops = def.stops
    .map(
      (s) =>
        `      <stop offset="${fmt(s.offset * 100)}%" stop-color="${escapeAttr(s.color)}" />`,
    )
    .join('\n')

  if (def.kind === 'radial') {
    return [
      `    <radialGradient id="${escapeAttr(def.id)}" gradientUnits="userSpaceOnUse" cx="${fmt(def.cx)}" cy="${fmt(def.cy)}" r="${fmt(def.r)}">`,
      stops,
      `    </radialGradient>`,
    ].join('\n')
  }

  return [
    `    <linearGradient id="${escapeAttr(def.id)}" gradientUnits="userSpaceOnUse" x1="${fmt(def.x1)}" y1="${fmt(def.y1)}" x2="${fmt(def.x2)}" y2="${fmt(def.y2)}">`,
    stops,
    `    </linearGradient>`,
  ].join('\n')
}

function renderShapeToSvg(shape: ShapePrimitive): string {
  const attrs = styleAttrs(shape.style)

  switch (shape.type) {
    case 'circle':
      return `    <circle cx="${fmt(shape.cx)}" cy="${fmt(shape.cy)}" r="${fmt(shape.r)}" ${attrs} />`

    case 'ellipse': {
      const deg = (shape.rotation * 180) / Math.PI
      const transform =
        Math.abs(deg) > 0.001
          ? ` transform="rotate(${fmt(deg)} ${fmt(shape.cx)} ${fmt(shape.cy)})"`
          : ''
      return `    <ellipse cx="${fmt(shape.cx)}" cy="${fmt(shape.cy)}" rx="${fmt(shape.rx)}" ry="${fmt(shape.ry)}"${transform} ${attrs} />`
    }

    case 'arc': {
      const cosR = Math.cos(shape.rotation)
      const sinR = Math.sin(shape.rotation)

      const lx1 = shape.rx * Math.cos(shape.startAngle)
      const ly1 = shape.ry * Math.sin(shape.startAngle)
      const x1 = shape.cx + lx1 * cosR - ly1 * sinR
      const y1 = shape.cy + lx1 * sinR + ly1 * cosR

      const lx2 = shape.rx * Math.cos(shape.endAngle)
      const ly2 = shape.ry * Math.sin(shape.endAngle)
      const x2 = shape.cx + lx2 * cosR - ly2 * sinR
      const y2 = shape.cy + lx2 * sinR + ly2 * cosR

      const delta = shape.endAngle - shape.startAngle
      const largeArc = Math.abs(delta) > Math.PI ? 1 : 0
      const sweep = delta >= 0 ? 1 : 0
      const deg = (shape.rotation * 180) / Math.PI
      const closeCmd = shape.closed ? ' Z' : ''

      const d = `M ${fmt(x1)} ${fmt(y1)} A ${fmt(shape.rx)} ${fmt(shape.ry)} ${fmt(deg)} ${largeArc} ${sweep} ${fmt(x2)} ${fmt(y2)}${closeCmd}`
      return `    <path d="${d}" ${attrs} />`
    }

    case 'polygon': {
      if (shape.points.length < 6) return ''
      const pts = shape.points.map((pt) => `${fmt(pt.x)},${fmt(pt.y)}`).join(' ')
      return `    <polygon points="${pts}" ${attrs} />`
    }

    case 'arc-petal': {
      const r = fmt(shape.arcRadius)
      const la = shape.largeArc ? 1 : 0
      const d = [
        `M ${fmt(shape.base.x)} ${fmt(shape.base.y)}`,
        `A ${r} ${r} 0 ${la} 0 ${fmt(shape.tip.x)} ${fmt(shape.tip.y)}`,
        `A ${r} ${r} 0 ${la} 0 ${fmt(shape.base.x)} ${fmt(shape.base.y)}`,
        'Z',
      ].join(' ')
      return `    <path d="${d}" ${attrs} />`
    }
  }
}

/**
 * Serializes a MandalaScene to clean, standalone SVG 1.1 markup.
 */
export function renderSceneToSvgString(scene: MandalaScene, size = 1000): string {
  const half = scene.radius * 1.08
  const span = half * 2

  const defsBlock =
    scene.gradients.length > 0
      ? `  <defs>\n${scene.gradients.map(renderGradientDef).join('\n')}\n  </defs>\n`
      : ''

  const layerBlocks = scene.layers
    .map((layer) => {
      const body = layer.shapes
        .map(renderShapeToSvg)
        .filter(Boolean)
        .join('\n')
      return `  <g id="${escapeAttr(layer.id)}" data-pattern="${escapeAttr(layer.kind)}">\n${body}\n  </g>`
    })
    .join('\n')

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${fmt(-half)} ${fmt(-half)} ${fmt(span)} ${fmt(span)}" data-seed="${escapeAttr(scene.spec.seed)}" data-palette="${escapeAttr(scene.spec.paletteId)}">`,
    `  <title>Mandala ${escapeAttr(scene.spec.seed)}</title>`,
    defsBlock +
      `  <rect x="${fmt(-half)}" y="${fmt(-half)}" width="${fmt(span)}" height="${fmt(span)}" fill="${escapeAttr(scene.background)}" />`,
    layerBlocks,
    `</svg>`,
    '',
  ].join('\n')
}

/**
 * Triggers a browser download of the rendered SVG file.
 */
export function downloadMandalaSvg(scene: MandalaScene): void {
  const svgMarkup = renderSceneToSvgString(scene, 1200)
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = `mandala-${scene.spec.seed.toLowerCase()}.svg`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
