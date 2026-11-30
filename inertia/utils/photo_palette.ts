import type { MoodId } from '../data/moods.js'

export interface PhotoPalette {
  colorA: string
  colorB: string
  colorC: string
  seed: number
  inkTone: 'light' | 'dark'
  lifespanColorA: string
  lifespanColorB: string
  lifespanColorC: string
}

export const DEFAULT_PHOTO_PALETTE: PhotoPalette = {
  colorA: '#B06A2A',
  colorB: '#4F7690',
  colorC: '#33222C',
  seed: 3,
  inkTone: 'light',
  lifespanColorA: '#B06A2A',
  lifespanColorB: '#4F7690',
  lifespanColorC: '#33222C',
}

interface Rgb {
  r: number
  g: number
  b: number
}

interface Bucket {
  sumR: number
  sumG: number
  sumB: number
  count: number
}

function clampByte(n: number) {
  return Math.max(0, Math.min(255, Math.round(n)))
}

function rgbToHex({ r, g, b }: Rgb): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '')
  const value = Number.parseInt(clean, 16)
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  }
}

function rgbToHsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2

  if (max === min) {
    return { h: 0, s: 0, l }
  }

  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0)
  } else if (max === gn) {
    h = (bn - rn) / d + 2
  } else {
    h = (rn - gn) / d + 4
  }

  return { h: h / 6, s, l }
}

function hueToChannel(p: number, q: number, t: number): number {
  let u = t
  if (u < 0) u += 1
  if (u > 1) u -= 1
  if (u < 1 / 6) return p + (q - p) * 6 * u
  if (u < 1 / 2) return q
  if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6
  return p
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) {
    const v = l * 255
    return { r: v, g: v, b: v }
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return {
    r: hueToChannel(p, q, h + 1 / 3) * 255,
    g: hueToChannel(p, q, h) * 255,
    b: hueToChannel(p, q, h - 1 / 3) * 255,
  }
}

interface ToneAdjust {
  satMul?: number
  lumScale?: number
  lumDelta?: number
  minLum?: number
  minLumAmt?: number
  tintHex?: string
  tintAmt?: number
}

function adjustAnchor(rgb: Rgb, opts: ToneAdjust): Rgb {
  const hsl = rgbToHsl(rgb)
  const s = Math.max(0, Math.min(1, hsl.s * (opts.satMul ?? 1)))
  let l = hsl.l * (opts.lumScale ?? 1) + (opts.lumDelta ?? 0)
  if (opts.minLum !== undefined && l < opts.minLum) {
    l += (opts.minLum - l) * (opts.minLumAmt ?? 0)
  }
  l = Math.max(0.03, Math.min(0.96, l))
  let out = hslToRgb(hsl.h, s, l)
  if (opts.tintHex && opts.tintAmt && opts.tintAmt > 0) {
    out = mixRgb(out, hexToRgb(opts.tintHex), opts.tintAmt)
  }
  return out
}

function luminance({ r, g, b }: Rgb): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function saturation({ r, g, b }: Rgb): number {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  if (max === min) return 0
  const l = (max + min) / 2
  return (max - min) / (1 - Math.abs(2 * l - 1))
}

function colorDistanceSq(a: Rgb, b: Rgb): number {
  // Perceptually weighted RGB distance
  const rMean = (a.r + b.r) / 2
  const dr = a.r - b.r
  const dg = a.g - b.g
  const db = a.b - b.b
  return (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  }
}

function darkenForTrack(c: Rgb, factor: number): Rgb {
  // Gently deepen while preserving hue and slightly boosting chroma so thin 4px bar reads cleanly
  const avg = (c.r + c.g + c.b) / 3
  const boost = 1.25
  const cr = avg + (c.r - avg) * boost
  const cg = avg + (c.g - avg) * boost
  const cb = avg + (c.b - avg) * boost
  return {
    r: clampByte(cr * factor),
    g: clampByte(cg * factor),
    b: clampByte(cb * factor),
  }
}

function buildPaletteFromAnchors(a: Rgb, b: Rgb, c: Rgb, seed: number): PhotoPalette {
  const weightedLum = 0.42 * luminance(a) + 0.36 * luminance(b) + 0.22 * luminance(c)
  const inkTone: 'light' | 'dark' = weightedLum > 0.62 ? 'dark' : 'light'

  // For high-key photos (snow, mist, bright paper), deepen the 4px lifespan bar so it stays visible on #E6E6E6
  const lifespanA = inkTone === 'dark' ? darkenForTrack(a, 0.56) : a
  const lifespanB = inkTone === 'dark' ? darkenForTrack(b, 0.68) : b
  const lifespanC = inkTone === 'dark' ? darkenForTrack(c, 0.44) : c

  return {
    colorA: rgbToHex(a),
    colorB: rgbToHex(b),
    colorC: rgbToHex(c),
    seed,
    inkTone,
    lifespanColorA: rgbToHex(lifespanA),
    lifespanColorB: rgbToHex(lifespanB),
    lifespanColorC: rgbToHex(lifespanC),
  }
}

export function analyzeImagePixels(data: Uint8ClampedArray): PhotoPalette {
  const buckets = new Map<number, Bucket>()
  let totalR = 0
  let totalG = 0
  let totalB = 0
  let totalSat = 0
  let totalPixels = 0
  let seedHash = 0

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] ?? 255
    if (alpha < 128) continue

    const r = data[i] ?? 0
    const g = data[i + 1] ?? 0
    const b = data[i + 2] ?? 0

    totalR += r
    totalG += g
    totalB += b
    totalSat += saturation({ r, g, b })
    totalPixels++

    if (totalPixels % 17 === 0) {
      seedHash = (seedHash * 31 + r * 3 + g * 5 + b * 7) % 10000
    }

    // 4-bit per channel quantization (4096 bins)
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const existing = buckets.get(key)
    if (existing) {
      existing.sumR += r
      existing.sumG += g
      existing.sumB += b
      existing.count++
    } else {
      buckets.set(key, { sumR: r, sumG: g, sumB: b, count: 1 })
    }
  }

  if (totalPixels === 0) {
    return DEFAULT_PHOTO_PALETTE
  }

  const avgRgb: Rgb = {
    r: totalR / totalPixels,
    g: totalG / totalPixels,
    b: totalB / totalPixels,
  }
  const avgLum = luminance(avgRgb)
  const avgSat = totalSat / totalPixels
  const seed = Number(((seedHash % 460) / 10).toFixed(1))

  const clusters = Array.from(buckets.values())
    .map((b) => {
      const rgb: Rgb = {
        r: b.sumR / b.count,
        g: b.sumG / b.count,
        b: b.sumB / b.count,
      }
      const lum = luminance(rgb)
      const sat = saturation(rgb)
      const weight = b.count / totalPixels
      return { rgb, lum, sat, weight }
    })
    .filter((c) => c.weight > 0.002)

  if (clusters.length === 0) {
    return buildPaletteFromAnchors(avgRgb, avgRgb, darkenForTrack(avgRgb, 0.65), seed)
  }

  // Monochrome photo path (e.g., B&W film photography)
  if (avgSat < 0.08) {
    const sorted = [...clusters].sort((x, y) => x.lum - y.lum)
    const dark = sorted[Math.floor(sorted.length * 0.14)]!.rgb
    const mid = sorted[Math.floor(sorted.length * 0.48)]!.rgb
    const light = sorted[Math.floor(sorted.length * 0.78)]!.rgb
    return buildPaletteFromAnchors(mid, light, dark, seed)
  }

  // High-key photo path (e.g., snowy lake, bright mist, pastel studio)
  if (avgLum > 0.68) {
    const sorted = [...clusters].sort((x, y) => x.lum - y.lum)
    const coolShadow = sorted[Math.floor(sorted.length * 0.18)]!.rgb
    const midTone = sorted[Math.floor(sorted.length * 0.52)]!.rgb
    const highlight = sorted[Math.floor(sorted.length * 0.84)]!.rgb
    return buildPaletteFromAnchors(midTone, highlight, coolShadow, seed)
  }

  // Color A: primary character tone (rich midtone / dominant chromatic anchor)
  const scoredA = [...clusters].sort((x, y) => {
    const midBiasX = 1 - Math.abs(x.lum - 0.45) * 1.15
    const midBiasY = 1 - Math.abs(y.lum - 0.45) * 1.15
    const scoreX = Math.pow(x.weight, 0.55) * (0.35 + x.sat * 1.65) * Math.max(0.2, midBiasX)
    const scoreY = Math.pow(y.weight, 0.55) * (0.35 + y.sat * 1.65) * Math.max(0.2, midBiasY)
    return scoreY - scoreX
  })
  const anchorA = scoredA[0]!.rgb

  // Color B: secondary distinct anchor (contrasting hue or lighter atmospheric companion)
  const scoredB = [...clusters].sort((x, y) => {
    const distX = Math.sqrt(colorDistanceSq(x.rgb, anchorA)) / 765
    const distY = Math.sqrt(colorDistanceSq(y.rgb, anchorA)) / 765
    const scoreX = Math.pow(x.weight, 0.45) * (0.3 + x.sat * 0.9) * Math.pow(distX, 1.35)
    const scoreY = Math.pow(y.weight, 0.45) * (0.3 + y.sat * 0.9) * Math.pow(distY, 1.35)
    return scoreY - scoreX
  })
  const anchorB = scoredB[0]?.rgb ?? mixRgb(anchorA, avgRgb, 0.5)

  // Color C: rich shadow depth anchor from the darker third of the image
  const darkPool = clusters.filter((c) => c.lum < Math.max(0.32, avgLum * 0.72))
  const shadowCandidates = darkPool.length > 0 ? darkPool : clusters
  const scoredC = [...shadowCandidates].sort((x, y) => {
    const darkBiasX = 1 - x.lum
    const darkBiasY = 1 - y.lum
    const scoreX = Math.pow(x.weight, 0.45) * (0.4 + darkBiasX * 1.4) * (0.6 + x.sat * 0.6)
    const scoreY = Math.pow(y.weight, 0.45) * (0.4 + darkBiasY * 1.4) * (0.6 + y.sat * 0.6)
    return scoreY - scoreX
  })
  const anchorC = scoredC[0]?.rgb ?? darkenForTrack(anchorA, 0.35)

  return buildPaletteFromAnchors(anchorA, anchorB, anchorC, seed)
}

interface MoodToneRecipe {
  a: ToneAdjust
  b: ToneAdjust & { mixFromA?: number }
  c: ToneAdjust
}

const MOOD_TONE_RECIPES: Record<MoodId, MoodToneRecipe | null> = {
  nostalgic: null,
  romantic: {
    a: { satMul: 0.92, lumDelta: 0.09, tintHex: '#D96B70', tintAmt: 0.26 },
    b: {
      mixFromA: 0.25,
      satMul: 0.95,
      lumDelta: 0.14,
      minLum: 0.72,
      minLumAmt: 0.35,
      tintHex: '#F0B5AD',
      tintAmt: 0.42,
    },
    c: { satMul: 1.05, lumDelta: 0.04, tintHex: '#5A2438', tintAmt: 0.3 },
  },
  erotic: {
    a: { satMul: 1.02, lumDelta: -0.05, tintHex: '#8C2230', tintAmt: 0.32 },
    b: { mixFromA: 0.55, satMul: 1.18, lumDelta: 0.06, tintHex: '#DF6B40', tintAmt: 0.42 },
    c: { satMul: 1.1, lumScale: 0.56, tintHex: '#1A0A12', tintAmt: 0.34 },
  },
  sad: {
    a: { satMul: 0.48, lumDelta: -0.05, tintHex: '#4D6A82', tintAmt: 0.34 },
    b: { satMul: 0.42, minLum: 0.68, minLumAmt: 0.42, tintHex: '#A2B5C2', tintAmt: 0.3 },
    c: { satMul: 0.52, lumDelta: -0.02, tintHex: '#1F2833', tintAmt: 0.36 },
  },
  tender: {
    a: { satMul: 0.72, minLum: 0.74, minLumAmt: 0.58, tintHex: '#E4B79E', tintAmt: 0.22 },
    b: { satMul: 0.72, minLum: 0.76, minLumAmt: 0.58, tintHex: '#BDD0D4', tintAmt: 0.22 },
    c: { satMul: 0.62, minLum: 0.48, minLumAmt: 0.58, tintHex: '#7E6B72', tintAmt: 0.24 },
  },
  restless: {
    a: { satMul: 1.2, lumDelta: 0.11, tintHex: '#E09A3E', tintAmt: 0.16 },
    b: { satMul: 1.15, lumScale: 0.68, lumDelta: -0.03, tintHex: '#2C5F66', tintAmt: 0.14 },
    c: { satMul: 1.05, lumScale: 0.56, tintHex: '#12181E', tintAmt: 0.24 },
  },
  hopeful: {
    a: { satMul: 1.15, lumDelta: 0.14, tintHex: '#F0BE59', tintAmt: 0.3 },
    b: { satMul: 1.12, lumDelta: 0.12, tintHex: '#7AB0C9', tintAmt: 0.26 },
    c: { satMul: 1.08, lumDelta: 0.05, tintHex: '#2A4158', tintAmt: 0.28 },
  },
  wry: {
    a: { satMul: 0.64, lumDelta: 0.05, tintHex: '#B88856', tintAmt: 0.18 },
    b: { satMul: 0.38, lumDelta: 0.02, tintHex: '#6C7D7E', tintAmt: 0.24 },
    c: { satMul: 0.4, tintHex: '#28292E', tintAmt: 0.26 },
  },
}

/**
 * Direction B background processing (poesiapics.pen):
 * Keeps the uploaded photo's extracted main colors (A, B, C) as the core palette
 * and applies each mood's subtle emotional temperature, contrast, and lift
 * before recomputing adaptive ink contrast and lifespan bar colors.
 */
export function modulatePaletteForMood(palette: PhotoPalette, moodId: MoodId): PhotoPalette {
  const a = hexToRgb(palette.colorA)
  const b = hexToRgb(palette.colorB)
  const c = hexToRgb(palette.colorC)
  const recipe = MOOD_TONE_RECIPES[moodId]
  if (!recipe) {
    return buildPaletteFromAnchors(a, b, c, palette.seed)
  }

  const bBase = recipe.b.mixFromA ? mixRgb(b, a, recipe.b.mixFromA) : b
  return buildPaletteFromAnchors(
    adjustAnchor(a, recipe.a),
    adjustAnchor(bBase, recipe.b),
    adjustAnchor(c, recipe.c),
    palette.seed
  )
}

export function extractPaletteFromImageUrl(imageUrl: string): Promise<PhotoPalette> {
  if (typeof document === 'undefined') {
    return Promise.resolve(DEFAULT_PHOTO_PALETTE)
  }

  return new Promise((resolve) => {
    const img = new Image()
    if (!imageUrl.startsWith('blob:') && !imageUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous'
    }

    img.onload = () => {
      try {
        const size = 64
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) {
          resolve(DEFAULT_PHOTO_PALETTE)
          return
        }
        ctx.drawImage(img, 0, 0, size, size)
        const imageData = ctx.getImageData(0, 0, size, size)
        resolve(analyzeImagePixels(imageData.data))
      } catch {
        resolve(DEFAULT_PHOTO_PALETTE)
      }
    }

    img.onerror = () => resolve(DEFAULT_PHOTO_PALETTE)
    img.src = imageUrl
  })
}
