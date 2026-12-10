/**
 * Deterministic seeded PRNG (Mulberry32) with FNV-1a string hashing
 * and stream forking so procedural layers remain stable when modifiers change.
 */

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function generateRandomSeed(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(8)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length]
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`
}

export class SeededRng {
  private state: number
  private readonly baseSeed: string

  constructor(seed: string) {
    this.baseSeed = seed
    this.state = hashSeed(seed) || 0x9e3779b9
  }

  /** Returns a float in [0, 1). */
  next(): number {
    let t = (this.state += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Returns a float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min)
  }

  /** Returns an integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1))
  }

  /** Returns true with the given probability in [0, 1]. */
  chance(probability: number): boolean {
    return this.next() < probability
  }

  /** Picks one item uniformly from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]
  }

  /** Picks one item according to positive weights. */
  weightedPick<T>(entries: readonly { item: T; weight: number }[]): T {
    const total = entries.reduce((sum, e) => sum + Math.max(0, e.weight), 0)
    if (total <= 0) return entries[0].item
    let threshold = this.next() * total
    for (const entry of entries) {
      threshold -= Math.max(0, entry.weight)
      if (threshold <= 0) return entry.item
    }
    return entries[entries.length - 1].item
  }

  /**
   * Derives an independent deterministic sub-stream keyed by label.
   * Ensures toggling optional rings or changing density doesn't shift
   * the random sequence of existing rings.
   */
  fork(label: string): SeededRng {
    return new SeededRng(`${this.baseSeed}::${label}`)
  }
}
