import { clamp } from './geometry.ts'
import { DEFAULT_PALETTE_ID, hasPaletteId } from './palettes.ts'
import type { FillMode, MandalaParams } from './types.ts'

export type NumericParamKey = 'density' | 'sharpness' | 'overlap' | 'lineVariation'

export interface ParamBound {
  readonly min: number
  readonly max: number
  readonly step: number
}

export const PARAM_BOUNDS: Readonly<Record<NumericParamKey, ParamBound>> = {
  density: { min: -1, max: 1, step: 0.2 },
  sharpness: { min: -1, max: 1, step: 0.2 },
  overlap: { min: 0, max: 1, step: 0.15 },
  lineVariation: { min: 0, max: 1, step: 0.15 },
}

export const DEFAULT_PARAM_VALUES: Omit<MandalaParams, 'seed'> = {
  paletteId: DEFAULT_PALETTE_ID,
  density: 0,
  sharpness: 0,
  overlap: 0.25,
  lineVariation: 0.35,
  fillMode: 'gradient',
}

export function isFillMode(value: unknown): value is FillMode {
  return value === 'none' || value === 'solid' || value === 'gradient'
}

export function clampParam(key: NumericParamKey, value: number): number {
  const { min, max } = PARAM_BOUNDS[key]
  return clamp(value, min, max)
}

export function stepParam(key: NumericParamKey, current: number, direction: -1 | 1): number {
  const { step } = PARAM_BOUNDS[key]
  const next = Number((current + direction * step).toFixed(2))
  return clampParam(key, next)
}

function normalizeNumericParam(key: NumericParamKey, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_PARAM_VALUES[key]
  }
  return clampParam(key, value)
}

export function createDefaultMandalaParams(seed: string): MandalaParams {
  return {
    seed,
    ...DEFAULT_PARAM_VALUES,
  }
}

export function normalizeMandalaParams(
  input: Partial<MandalaParams> & { seed: string },
): MandalaParams {
  const paletteId =
    typeof input.paletteId === 'string' && hasPaletteId(input.paletteId)
      ? input.paletteId
      : DEFAULT_PARAM_VALUES.paletteId

  return {
    seed: input.seed,
    paletteId,
    density: normalizeNumericParam('density', input.density),
    sharpness: normalizeNumericParam('sharpness', input.sharpness),
    overlap: normalizeNumericParam('overlap', input.overlap),
    lineVariation: normalizeNumericParam('lineVariation', input.lineVariation),
    fillMode: isFillMode(input.fillMode) ? input.fillMode : DEFAULT_PARAM_VALUES.fillMode,
  }
}

/**
 * Parses and normalizes untrusted parameter objects (e.g. from persisted storage).
 * Returns null if `seed` is missing or invalid.
 */
export function parseMandalaParams(value: unknown): MandalaParams | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw.seed !== 'string' || raw.seed.trim().length === 0) return null
  if (typeof raw.paletteId !== 'string') return null
  if (typeof raw.density !== 'number' || !Number.isFinite(raw.density)) return null
  if (typeof raw.sharpness !== 'number' || !Number.isFinite(raw.sharpness)) return null
  if (!isFillMode(raw.fillMode)) return null

  return normalizeMandalaParams({
    seed: raw.seed,
    paletteId: raw.paletteId,
    density: raw.density,
    sharpness: raw.sharpness,
    overlap: typeof raw.overlap === 'number' ? raw.overlap : undefined,
    lineVariation: typeof raw.lineVariation === 'number' ? raw.lineVariation : undefined,
    fillMode: raw.fillMode,
  })
}
