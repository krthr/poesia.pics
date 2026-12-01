import { Color } from '#shared/color'
import type { MoodId } from '#types/moods'
import type { InkTone, MoodToneRecipe, PhotoPaletteData, PixelSample } from '#types/photo_palette'

const DEFAULT_PHOTO_PALETTE: PhotoPaletteData = {
  colorA: '#B06A2A',
  colorB: '#4F7690',
  colorC: '#33222C',
  seed: 3,
  inkTone: 'light',
  lifespanColorA: '#B06A2A',
  lifespanColorB: '#4F7690',
  lifespanColorC: '#33222C',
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

const HUE_BINS = 36
const HUE_BIN_WIDTH = 360 / HUE_BINS
const MIN_CHROMA = 0.06
const FAMILY_HALF_WIDTH = 30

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
 * The three anchor colours a mood field is painted with, the ink that reads over
 * them and the colours of the lifespan bar.
 */
export class PhotoPalette implements PhotoPaletteData {
  readonly colorA: string
  readonly colorB: string
  readonly colorC: string
  readonly seed: number
  readonly inkTone: InkTone
  readonly lifespanColorA: string
  readonly lifespanColorB: string
  readonly lifespanColorC: string

  constructor(data: PhotoPaletteData) {
    this.colorA = data.colorA
    this.colorB = data.colorB
    this.colorC = data.colorC
    this.seed = data.seed
    this.inkTone = data.inkTone
    this.lifespanColorA = data.lifespanColorA
    this.lifespanColorB = data.lifespanColorB
    this.lifespanColorC = data.lifespanColorC
  }

  /** Reconstructs a palette from three stored hex anchor colours and a seed */
  static fromHex(colorA: string, colorB: string, colorC: string, seed: number): PhotoPalette {
    return PhotoPalette.fromAnchors(
      Color.fromHex(colorA),
      Color.fromHex(colorB),
      Color.fromHex(colorC),
      seed
    )
  }

  toData(): PhotoPaletteData {
    return {
      colorA: this.colorA,
      colorB: this.colorB,
      colorC: this.colorC,
      seed: this.seed,
      inkTone: this.inkTone,
      lifespanColorA: this.lifespanColorA,
      lifespanColorB: this.lifespanColorB,
      lifespanColorC: this.lifespanColorC,
    }
  }

  /** The palette shown until a photo's own colours are known */
  static default(): PhotoPalette {
    return new PhotoPalette(DEFAULT_PHOTO_PALETTE)
  }

  /** Reads a palette out of a photo's RGBA pixel data */
  static fromPixels(data: Uint8ClampedArray): PhotoPalette {
    const samples: PixelSample[] = []
    let totalR = 0
    let totalG = 0
    let totalB = 0
    let totalSat = 0
    let seedHash = 0

    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] ?? 255
      if (alpha < 128) continue

      const color = new Color(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)
      const hsl = color.toHsl()

      totalR += color.r
      totalG += color.g
      totalB += color.b
      totalSat += color.saturation()

      samples.push({
        color,
        hue: hsl.h * 360,
        sat: hsl.s,
        light: hsl.l,
        chroma: color.chroma(),
        lum: color.luminance(),
      })

      if (samples.length % 17 === 0) {
        seedHash = (seedHash * 31 + color.r * 3 + color.g * 5 + color.b * 7) % 10000
      }
    }

    const totalPixels = samples.length
    if (totalPixels === 0) {
      return PhotoPalette.default()
    }

    const avgLum = new Color(
      totalR / totalPixels,
      totalG / totalPixels,
      totalB / totalPixels
    ).luminance()
    const avgSat = totalSat / totalPixels
    const seed = Number(((seedHash % 460) / 10).toFixed(1))
    const sortedByLum = [...samples].sort((x, y) => x.lum - y.lum)

    // Monochrome photo path (e.g., B&W film photography)
    if (avgSat < 0.08) {
      return PhotoPalette.monochrome(sortedByLum, seed)
    }

    // High-key photo path (e.g., snowy lake, bright mist, pastel studio)
    if (avgLum > 0.68) {
      return PhotoPalette.fromAnchors(
        PhotoPalette.tonalBand(sortedByLum, 0.5, 0.75),
        PhotoPalette.tonalBand(sortedByLum, 0.82, 0.97),
        PhotoPalette.tonalBand(sortedByLum, 0.25, 0.45),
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
      return PhotoPalette.monochrome(sortedByLum, seed)
    }

    const binHue = (i: number) => (i + 0.5) * HUE_BIN_WIDTH
    // Tapered so a family's mass peaks on its own centre rather than anywhere within reach of it
    const windowSum = (values: number[], hue: number) =>
      values.reduce((sum, v, i) => {
        const distance = PhotoPalette.hueDistance(binHue(i), hue)
        return distance <= FAMILY_HALF_WIDTH
          ? sum + v * (1 - distance / (FAMILY_HALF_WIDTH + HUE_BIN_WIDTH))
          : sum
      }, 0)
    // Colour mass of the hue family centred on each bin
    const mass = hist.map((_, i) => windowSum(hist, binHue(i)))
    const meanSat = hist.map((_, i) =>
      mass[i]! > 0 ? windowSum(satHist, binHue(i)) / mass[i]! : 0
    )
    const isWarm = (i: number) => PhotoPalette.hueDistance(binHue(i), 10) <= 50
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
      chromatic.filter((s) => PhotoPalette.hueDistance(s.hue, hue) <= FAMILY_HALF_WIDTH)
    const vivid = (s: PixelSample) => s.chroma * s.chroma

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
    const anchorA = PhotoPalette.meanColor(familyA, vivid).retone({
      satMul: 1.35,
      sat: [0.3, 0.62],
      light: [0.27, 0.48],
    })
    const aHsl = anchorA.toHsl()

    // Color B: a second hue family when the photo has one, otherwise the lighter air of the first.
    const secondBin = argMax((i) =>
      PhotoPalette.hueDistance(binHue(i), hueA) >= 60 ? mass[i]! : 0
    )
    const familyB = secondBin >= 0 ? family(binHue(secondBin)) : []
    const hasSecondFamily =
      secondBin >= 0 &&
      familyB.length >= totalPixels * 0.03 &&
      mass[secondBin]! >= mass[leadBin]! * 0.2

    let anchorB: Color
    if (hasSecondFamily) {
      anchorB = PhotoPalette.meanColor(familyB, vivid).retone({
        satMul: 0.75,
        sat: [0.1, 0.5],
        light: [0.28, 0.58],
      })
    } else {
      const byLight = [...familyA].sort((x, y) => y.light - x.light)
      const airy = byLight.slice(0, Math.max(1, Math.ceil(byLight.length * 0.35)))
      anchorB = PhotoPalette.meanColor(airy).retone({
        satMul: 1.2,
        sat: [0.12, 0.58],
        light: [Math.min(0.63, Math.max(0.4, aHsl.l + 0.12)), 0.63],
      })
    }

    // Color C: the photo's shadows, warmed by Color A so depth never falls back to flat black.
    const shadow = PhotoPalette.tonalBand(sortedByLum, 0, 0.12)
    const deepA = Color.fromHsl(aHsl.h, Math.min(aHsl.s, 0.5), 0.14)
    const anchorC = shadow.mix(deepA, 0.35).retone({ sat: [0.15, 0.5], light: [0.08, 0.22] })

    return PhotoPalette.fromAnchors(anchorA, anchorB, anchorC, seed)
  }

  /**
   * Direction B background processing (poesiapics.pen):
   * Keeps the uploaded photo's extracted main colors (A, B, C) as the core palette
   * and applies each mood's subtle emotional temperature, contrast, and lift
   * before recomputing adaptive ink contrast and lifespan bar colors.
   */
  forMood(moodId: MoodId): PhotoPalette {
    const a = Color.fromHex(this.colorA)
    const b = Color.fromHex(this.colorB)
    const c = Color.fromHex(this.colorC)
    const recipe = MOOD_TONE_RECIPES[moodId]
    if (!recipe) {
      return PhotoPalette.fromAnchors(a, b, c, this.seed)
    }

    const bBase = recipe.b.mixFromA ? b.mix(a, recipe.b.mixFromA) : b
    return PhotoPalette.fromAnchors(
      a.adjust(recipe.a),
      bBase.adjust(recipe.b),
      c.adjust(recipe.c),
      this.seed
    )
  }

  /** Chooses the ink for three anchor colours and repaints the anchors that ink cannot sit on */
  private static fromAnchors(a: Color, b: Color, c: Color, seed: number): PhotoPalette {
    const anchors = [a, b, c]
    const lums = anchors.map((anchor) => anchor.relativeLuminance())

    // Pick the ink that needs the least repainting of the photo's colours, then repaint only
    // the anchors that would make that ink unreadable.
    let lightCost = 0
    let darkCost = 0
    lums.forEach((lum, i) => {
      lightCost += ANCHOR_WEIGHTS[i]! * Math.max(0, lum - LIGHT_INK_MAX_LUMINANCE)
      darkCost += ANCHOR_WEIGHTS[i]! * Math.max(0, DARK_INK_MIN_LUMINANCE - lum)
    })
    const inkTone: InkTone = darkCost < lightCost ? 'dark' : 'light'

    const [fa, fb, fc] = anchors.map((anchor, i) => {
      const lum = lums[i]!
      if (inkTone === 'light') {
        return lum > LIGHT_INK_MAX_LUMINANCE
          ? anchor.withRelativeLuminance(LIGHT_INK_MAX_LUMINANCE)
          : anchor
      }
      return lum < DARK_INK_MIN_LUMINANCE
        ? anchor.withRelativeLuminance(DARK_INK_MIN_LUMINANCE)
        : anchor
    }) as [Color, Color, Color]

    // For high-key photos (snow, mist, bright paper), deepen the 4px lifespan bar so it stays visible on #E6E6E6
    const lifespanA = inkTone === 'dark' ? fa.deepenForTrack(0.56) : fa
    const lifespanB = inkTone === 'dark' ? fb.deepenForTrack(0.68) : fb
    const lifespanC = inkTone === 'dark' ? fc.deepenForTrack(0.44) : fc

    return new PhotoPalette({
      colorA: fa.toHex(),
      colorB: fb.toHex(),
      colorC: fc.toHex(),
      seed,
      inkTone,
      lifespanColorA: lifespanA.toHex(),
      lifespanColorB: lifespanB.toHex(),
      lifespanColorC: lifespanC.toHex(),
    })
  }

  /** Neutral palette for a photo with no colour of its own (`sortedByLum` ascending) */
  private static monochrome(sortedByLum: PixelSample[], seed: number): PhotoPalette {
    const neutral: [number, number] = [0, 0.08]
    return PhotoPalette.fromAnchors(
      PhotoPalette.tonalBand(sortedByLum, 0.45, 0.65).retone({ sat: neutral, light: [0.25, 0.45] }),
      PhotoPalette.tonalBand(sortedByLum, 0.62, 0.82).retone({ sat: neutral, light: [0.45, 0.62] }),
      PhotoPalette.tonalBand(sortedByLum, 0.05, 0.2).retone({ sat: neutral, light: [0.09, 0.2] }),
      seed
    )
  }

  /** Mean colour of a slice of the image's tonal range (`sortedByLum` ascending, bounds as 0–1 fractions). */
  private static tonalBand(sortedByLum: PixelSample[], from: number, to: number): Color {
    const start = Math.min(sortedByLum.length - 1, Math.floor(sortedByLum.length * from))
    const end = Math.max(start + 1, Math.ceil(sortedByLum.length * to))
    return PhotoPalette.meanColor(sortedByLum.slice(start, end))
  }

  private static meanColor(
    samples: PixelSample[],
    weight: (s: PixelSample) => number = () => 1
  ): Color {
    let r = 0
    let g = 0
    let b = 0
    let total = 0
    for (const s of samples) {
      const w = weight(s)
      r += s.color.r * w
      g += s.color.g * w
      b += s.color.b * w
      total += w
    }
    if (total === 0) return new Color(0, 0, 0)
    return new Color(r / total, g / total, b / total)
  }

  /** Shortest way round the hue wheel between two hues, in degrees */
  private static hueDistance(a: number, b: number): number {
    const d = Math.abs(a - b) % 360
    return d > 180 ? 360 - d : d
  }
}
