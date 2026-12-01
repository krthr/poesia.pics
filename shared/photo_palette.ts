import type { MoodId } from './moods.js'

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

/** WCAG relative luminance (linearised), used for ink contrast decisions. */
function relativeLuminance({ r, g, b }: Rgb): number {
  const lin = (v: number) => {
    const c = Math.max(0, Math.min(255, v)) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Re-light a colour to a target relative luminance, keeping its hue and saturation. */
function withRelativeLuminance(rgb: Rgb, target: number): Rgb {
  const { h, s } = rgbToHsl(rgb)
  let lo = 0
  let hi = 1
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (relativeLuminance(hslToRgb(h, s, mid)) < target) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return hslToRgb(h, s, (lo + hi) / 2)
}

function saturation({ r, g, b }: Rgb): number {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  if (max === min) return 0
  const l = (max + min) / 2
  return (max - min) / (1 - Math.abs(2 * l - 1))
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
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

/**
 * Field text is a single ink (white, or dark with a #4A5560 secondary), so every anchor the
 * shader can put behind it must stay on the readable side of that ink.
 * 0.46 is the lightest tone poesiapics.pen places under white ink (≈2:1 worst case, on a pure patch);
 * 0.5 keeps the dark secondary ink at ≈4:1 or better.
 */
const LIGHT_INK_MAX_LUMINANCE = 0.46
const DARK_INK_MIN_LUMINANCE = 0.5
const ANCHOR_WEIGHTS = [0.42, 0.36, 0.22] as const

function buildPaletteFromAnchors(a: Rgb, b: Rgb, c: Rgb, seed: number): PhotoPalette {
  const anchors = [a, b, c]
  const lums = anchors.map(relativeLuminance)

  // Pick the ink that needs the least repainting of the photo's colours, then repaint only
  // the anchors that would make that ink unreadable.
  let lightCost = 0
  let darkCost = 0
  lums.forEach((lum, i) => {
    lightCost += ANCHOR_WEIGHTS[i]! * Math.max(0, lum - LIGHT_INK_MAX_LUMINANCE)
    darkCost += ANCHOR_WEIGHTS[i]! * Math.max(0, DARK_INK_MIN_LUMINANCE - lum)
  })
  const inkTone: 'light' | 'dark' = darkCost < lightCost ? 'dark' : 'light'

  const [fa, fb, fc] = anchors.map((rgb, i) => {
    const lum = lums[i]!
    if (inkTone === 'light') {
      return lum > LIGHT_INK_MAX_LUMINANCE
        ? withRelativeLuminance(rgb, LIGHT_INK_MAX_LUMINANCE)
        : rgb
    }
    return lum < DARK_INK_MIN_LUMINANCE ? withRelativeLuminance(rgb, DARK_INK_MIN_LUMINANCE) : rgb
  }) as [Rgb, Rgb, Rgb]

  // For high-key photos (snow, mist, bright paper), deepen the 4px lifespan bar so it stays visible on #E6E6E6
  const lifespanA = inkTone === 'dark' ? darkenForTrack(fa, 0.56) : fa
  const lifespanB = inkTone === 'dark' ? darkenForTrack(fb, 0.68) : fb
  const lifespanC = inkTone === 'dark' ? darkenForTrack(fc, 0.44) : fc

  return {
    colorA: rgbToHex(fa),
    colorB: rgbToHex(fb),
    colorC: rgbToHex(fc),
    seed,
    inkTone,
    lifespanColorA: rgbToHex(lifespanA),
    lifespanColorB: rgbToHex(lifespanB),
    lifespanColorC: rgbToHex(lifespanC),
  }
}

interface Sample {
  rgb: Rgb
  /** Hue in degrees, 0–360 */
  hue: number
  sat: number
  light: number
  /** (max − min) / 255: unlike HSL saturation it vanishes for near-black and near-white pixels */
  chroma: number
  lum: number
}

interface ToneRange {
  satMul?: number
  sat: [number, number]
  light: [number, number]
}

const HUE_BINS = 36
const HUE_BIN_WIDTH = 360 / HUE_BINS
const MIN_CHROMA = 0.06
const FAMILY_HALF_WIDTH = 30

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

function meanRgb(samples: Sample[], weight: (s: Sample) => number = () => 1): Rgb {
  let r = 0
  let g = 0
  let b = 0
  let total = 0
  for (const s of samples) {
    const w = weight(s)
    r += s.rgb.r * w
    g += s.rgb.g * w
    b += s.rgb.b * w
    total += w
  }
  if (total === 0) return { r: 0, g: 0, b: 0 }
  return { r: r / total, g: g / total, b: b / total }
}

/** Mean colour of a slice of the image's tonal range (`sortedByLum` ascending, bounds as 0–1 fractions). */
function lumBand(sortedByLum: Sample[], from: number, to: number): Rgb {
  const start = Math.min(sortedByLum.length - 1, Math.floor(sortedByLum.length * from))
  const end = Math.max(start + 1, Math.ceil(sortedByLum.length * to))
  return meanRgb(sortedByLum.slice(start, end))
}

/** Keep a colour's hue but move it into a tonal range the mood field can carry. */
function retone(rgb: Rgb, range: ToneRange): Rgb {
  const hsl = rgbToHsl(rgb)
  const s = clamp(hsl.s * (range.satMul ?? 1), range.sat[0], range.sat[1])
  const l = clamp(hsl.l, range.light[0], range.light[1])
  return hslToRgb(hsl.h, s, l)
}

function monochromePalette(sortedByLum: Sample[], seed: number): PhotoPalette {
  const neutral: [number, number] = [0, 0.08]
  const mid = retone(lumBand(sortedByLum, 0.45, 0.65), { sat: neutral, light: [0.25, 0.45] })
  const light = retone(lumBand(sortedByLum, 0.62, 0.82), { sat: neutral, light: [0.45, 0.62] })
  const dark = retone(lumBand(sortedByLum, 0.05, 0.2), { sat: neutral, light: [0.09, 0.2] })
  return buildPaletteFromAnchors(mid, light, dark, seed)
}

export function analyzeImagePixels(data: Uint8ClampedArray): PhotoPalette {
  const samples: Sample[] = []
  let totalR = 0
  let totalG = 0
  let totalB = 0
  let totalSat = 0
  let seedHash = 0

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] ?? 255
    if (alpha < 128) continue

    const rgb: Rgb = { r: data[i] ?? 0, g: data[i + 1] ?? 0, b: data[i + 2] ?? 0 }
    const hsl = rgbToHsl(rgb)

    totalR += rgb.r
    totalG += rgb.g
    totalB += rgb.b
    totalSat += saturation(rgb)

    samples.push({
      rgb,
      hue: hsl.h * 360,
      sat: hsl.s,
      light: hsl.l,
      chroma: (Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b)) / 255,
      lum: luminance(rgb),
    })

    if (samples.length % 17 === 0) {
      seedHash = (seedHash * 31 + rgb.r * 3 + rgb.g * 5 + rgb.b * 7) % 10000
    }
  }

  const totalPixels = samples.length
  if (totalPixels === 0) {
    return DEFAULT_PHOTO_PALETTE
  }

  const avgLum = luminance({
    r: totalR / totalPixels,
    g: totalG / totalPixels,
    b: totalB / totalPixels,
  })
  const avgSat = totalSat / totalPixels
  const seed = Number(((seedHash % 460) / 10).toFixed(1))
  const sortedByLum = [...samples].sort((x, y) => x.lum - y.lum)

  // Monochrome photo path (e.g., B&W film photography)
  if (avgSat < 0.08) {
    return monochromePalette(sortedByLum, seed)
  }

  // High-key photo path (e.g., snowy lake, bright mist, pastel studio)
  if (avgLum > 0.68) {
    return buildPaletteFromAnchors(
      lumBand(sortedByLum, 0.5, 0.75),
      lumBand(sortedByLum, 0.82, 0.97),
      lumBand(sortedByLum, 0.25, 0.45),
      seed
    )
  }

  // Chromatic path: anchor on the photo's hue families rather than on its most common pixels,
  // so near-black night scenes and near-white skies still yield a coloured field.
  const chromatic = samples.filter((s) => s.chroma >= MIN_CHROMA)
  const hist = new Array<number>(HUE_BINS).fill(0)
  const satHist = new Array<number>(HUE_BINS).fill(0)
  for (const s of chromatic) {
    // Luminous colour reads as the photo’s character more than colour buried in shadow
    const weight = s.chroma * (0.3 + s.light)
    const bin = Math.floor(s.hue / HUE_BIN_WIDTH) % HUE_BINS
    hist[bin]! += weight
    satHist[bin]! += weight * s.sat
  }
  const colourMass = hist.reduce((sum, v) => sum + v, 0)
  if (colourMass / totalPixels < 0.004) {
    return monochromePalette(sortedByLum, seed)
  }

  const binHue = (i: number) => (i + 0.5) * HUE_BIN_WIDTH
  // Tapered so a family's mass peaks on its own centre rather than anywhere within reach of it
  const windowSum = (values: number[], hue: number) =>
    values.reduce((sum, v, i) => {
      const distance = hueDistance(binHue(i), hue)
      return distance <= FAMILY_HALF_WIDTH
        ? sum + v * (1 - distance / (FAMILY_HALF_WIDTH + HUE_BIN_WIDTH))
        : sum
    }, 0)
  // Colour mass of the hue family centred on each bin
  const mass = hist.map((_, i) => windowSum(hist, binHue(i)))
  const meanSat = hist.map((_, i) => (mass[i]! > 0 ? windowSum(satHist, binHue(i)) / mass[i]! : 0))
  const isWarm = (i: number) => hueDistance(binHue(i), 10) <= 50
  const argMax = (score: (i: number) => number) => {
    let best = -1
    let bestScore = 0
    for (let i = 0; i < HUE_BINS; i++) {
      const value = score(i)
      if (value > bestScore) {
        bestScore = value
        best = i
      }
    }
    return best
  }
  const family = (hue: number) =>
    chromatic.filter((s) => hueDistance(s.hue, hue) <= FAMILY_HALF_WIDTH)
  const vivid = (s: Sample) => s.chroma * s.chroma

  // Color A: the photo’s character hue. Warm light (dusk, skin, neon, clay) leads whenever it
  // carries a real share of the colour; otherwise the strongest, most saturated family does.
  const strongest = argMax((i) => mass[i]!)
  const warmest = argMax((i) => (isWarm(i) ? mass[i]! : 0))
  const leadBin =
    warmest >= 0 && mass[warmest]! >= mass[strongest]! * 0.4
      ? warmest
      : argMax((i) => mass[i]! * meanSat[i]!)
  const hueA = binHue(leadBin)
  const familyA = family(hueA)
  const anchorA = retone(meanRgb(familyA, vivid), {
    satMul: 1.35,
    sat: [0.3, 0.62],
    light: [0.27, 0.48],
  })

  // Color B: a second hue family when the photo has one, otherwise the lighter air of the first.
  const secondBin = argMax((i) => (hueDistance(binHue(i), hueA) >= 60 ? mass[i]! : 0))
  const familyB = secondBin >= 0 ? family(binHue(secondBin)) : []
  const hasSecondFamily =
    secondBin >= 0 &&
    familyB.length >= totalPixels * 0.03 &&
    mass[secondBin]! >= mass[leadBin]! * 0.2

  let anchorB: Rgb
  if (hasSecondFamily) {
    anchorB = retone(meanRgb(familyB, vivid), {
      satMul: 0.75,
      sat: [0.1, 0.5],
      light: [0.28, 0.58],
    })
  } else {
    const byLight = [...familyA].sort((x, y) => y.light - x.light)
    const airy = byLight.slice(0, Math.max(1, Math.ceil(byLight.length * 0.35)))
    const aLight = rgbToHsl(anchorA).l
    anchorB = retone(meanRgb(airy), {
      satMul: 1.2,
      sat: [0.12, 0.58],
      light: [Math.min(0.63, Math.max(0.4, aLight + 0.12)), 0.63],
    })
  }

  // Color C: the photo's shadows, warmed by Color A so depth never falls back to flat black.
  const aHsl = rgbToHsl(anchorA)
  const shadow = lumBand(sortedByLum, 0, 0.12)
  const deepA = hslToRgb(aHsl.h, Math.min(aHsl.s, 0.5), 0.14)
  const anchorC = retone(mixRgb(shadow, deepA, 0.35), { sat: [0.15, 0.5], light: [0.08, 0.22] })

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
