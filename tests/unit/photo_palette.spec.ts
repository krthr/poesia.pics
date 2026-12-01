import { test } from '@japa/runner'
import {
  analyzeImagePixels,
  DEFAULT_PHOTO_PALETTE,
  modulatePaletteForMood,
  type PhotoPalette,
} from '#shared/photo_palette'
import type { MoodId } from '#shared/moods'

function makePixels(
  stops: Array<{ r: number; g: number; b: number; a?: number; count: number }>
): Uint8ClampedArray {
  const total = stops.reduce((sum, s) => sum + s.count, 0)
  const buf = new Uint8ClampedArray(total * 4)
  let offset = 0
  for (const stop of stops) {
    for (let i = 0; i < stop.count; i++) {
      buf[offset++] = stop.r
      buf[offset++] = stop.g
      buf[offset++] = stop.b
      buf[offset++] = stop.a ?? 255
    }
  }
  return buf
}

function hexLuminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16)
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function hexRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** WCAG relative luminance, the measure ink contrast is judged on */
function hexRelativeLuminance(hex: string): number {
  const [r, g, b] = hexRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// Bounds the field ink needs: white ink over anchors no lighter than 0.46,
// dark ink over anchors no darker than 0.5 (small tolerance for hex rounding)
function assertAnchorsCarryInk(
  assert: { isAtMost: Function; isAtLeast: Function },
  p: PhotoPalette
) {
  for (const hex of [p.colorA, p.colorB, p.colorC]) {
    if (p.inkTone === 'light') {
      assert.isAtMost(hexRelativeLuminance(hex), 0.47, `${hex} is too light for white ink`)
    } else {
      assert.isAtLeast(hexRelativeLuminance(hex), 0.49, `${hex} is too dark for dark ink`)
    }
  }
}

const ALL_MOODS: MoodId[] = [
  'romantic',
  'erotic',
  'sad',
  'nostalgic',
  'tender',
  'restless',
  'hopeful',
  'wry',
]

test.group('analyzeImagePixels', () => {
  test('returns DEFAULT_PHOTO_PALETTE for fully transparent input', ({ assert }) => {
    const pixels = makePixels([{ r: 200, g: 100, b: 50, a: 0, count: 100 }])
    assert.deepEqual(analyzeImagePixels(pixels), DEFAULT_PHOTO_PALETTE)
  })

  test('uses dark ink and deepens the lifespan bar on high-key snowy photos', ({ assert }) => {
    const pixels = makePixels([
      { r: 238, g: 242, b: 246, count: 500 },
      { r: 210, g: 224, b: 236, count: 400 },
      { r: 175, g: 192, b: 208, count: 200 },
    ])
    const palette = analyzeImagePixels(pixels)
    assert.equal(palette.inkTone, 'dark')
    assert.isAbove(hexLuminance(palette.colorA), 0.7)
    assert.isBelow(hexLuminance(palette.lifespanColorA), hexLuminance(palette.colorA) - 0.2)
  })

  test('uses light ink and preserves palette on dark chromatic night scenes', ({ assert }) => {
    const pixels = makePixels([
      { r: 184, g: 51, b: 91, count: 350 },
      { r: 37, g: 64, b: 107, count: 450 },
      { r: 18, g: 13, b: 26, count: 500 },
    ])
    const palette = analyzeImagePixels(pixels)
    assert.equal(palette.inkTone, 'light')
    assert.equal(palette.lifespanColorA, palette.colorA)
    assert.equal(palette.lifespanColorC, palette.colorC)
    assert.isBelow(hexLuminance(palette.colorC), 0.25)
  })

  test('leads with a small warm accent instead of the black of a night scene', ({ assert }) => {
    const pixels = makePixels([
      { r: 4, g: 8, b: 12, count: 1400 },
      { r: 19, g: 46, b: 63, count: 1900 },
      { r: 162, g: 59, b: 65, count: 350 },
      { r: 141, g: 49, b: 83, count: 300 },
    ])
    const palette = analyzeImagePixels(pixels)
    const [ar, ag, ab] = hexRgb(palette.colorA)
    const [br, , bb] = hexRgb(palette.colorB)

    assert.isAbove(ar, ag + 60, 'anchor A is the neon red, not near-black')
    assert.isAbove(ar, ab + 60)
    assert.isAbove(bb, br, 'anchor B is the navy of the street')
    assert.isAbove(hexLuminance(palette.colorB), 0.15, 'navy is lifted enough to read as colour')
    assert.equal(palette.inkTone, 'light')
  })

  test('never anchors on the near-white of a bright sky', ({ assert }) => {
    const pixels = makePixels([
      { r: 229, g: 231, b: 233, count: 1800 },
      { r: 1, g: 119, b: 168, count: 700 },
      { r: 214, g: 170, b: 150, count: 1000 },
      { r: 46, g: 47, b: 47, count: 600 },
    ])
    const palette = analyzeImagePixels(pixels)
    const [ar, , ab] = hexRgb(palette.colorA)
    const [br, , bb] = hexRgb(palette.colorB)

    assert.equal(palette.inkTone, 'light')
    assert.isAbove(ar, ab, 'anchor A is the warm dusk light')
    assert.isAbove(bb, br, 'anchor B is the sky blue')
    assertAnchorsCarryInk(assert, palette)
  })

  test('keeps monochrome B&W images neutral and selects contrast by brightness', ({ assert }) => {
    const darkMono = makePixels([
      { r: 24, g: 24, b: 24, count: 500 },
      { r: 96, g: 96, b: 96, count: 400 },
      { r: 176, g: 176, b: 176, count: 200 },
    ])
    const palette = analyzeImagePixels(darkMono)
    assert.equal(palette.inkTone, 'light')
    assert.notEqual(palette.colorA, palette.colorC)
  })
})

test.group('modulatePaletteForMood', () => {
  test('preserves the photo main colors on nostalgic and produces valid hex for all 8 moods', ({
    assert,
  }) => {
    const nostalgic = modulatePaletteForMood(DEFAULT_PHOTO_PALETTE, 'nostalgic')
    assert.equal(nostalgic.colorA, DEFAULT_PHOTO_PALETTE.colorA)
    assert.equal(nostalgic.colorB, DEFAULT_PHOTO_PALETTE.colorB)
    assert.equal(nostalgic.colorC, DEFAULT_PHOTO_PALETTE.colorC)
    assert.equal(nostalgic.seed, DEFAULT_PHOTO_PALETTE.seed)

    const hexPattern = /^#[0-9A-F]{6}$/
    for (const moodId of ALL_MOODS) {
      const mod = modulatePaletteForMood(DEFAULT_PHOTO_PALETTE, moodId)
      assert.match(mod.colorA, hexPattern)
      assert.match(mod.colorB, hexPattern)
      assert.match(mod.colorC, hexPattern)
      assert.match(mod.lifespanColorA, hexPattern)
      assert.match(mod.lifespanColorB, hexPattern)
      assert.match(mod.lifespanColorC, hexPattern)
      assert.equal(mod.seed, DEFAULT_PHOTO_PALETTE.seed)
    }
  })

  test('keeps each photo’s color identity across moods rather than collapsing to a fixed mood color', ({
    assert,
  }) => {
    const terracotta: PhotoPalette = {
      colorA: '#C96A3B',
      colorB: '#D8A66C',
      colorC: '#5E2B1E',
      seed: 27,
      inkTone: 'light',
      lifespanColorA: '#C96A3B',
      lifespanColorB: '#D8A66C',
      lifespanColorC: '#5E2B1E',
    }
    const forest: PhotoPalette = {
      colorA: '#2E5A44',
      colorB: '#7E9A8A',
      colorC: '#16241E',
      seed: 11,
      inkTone: 'light',
      lifespanColorA: '#2E5A44',
      lifespanColorB: '#7E9A8A',
      lifespanColorC: '#16241E',
    }

    const terraRestless = modulatePaletteForMood(terracotta, 'restless')
    const forestRestless = modulatePaletteForMood(forest, 'restless')
    const [tr, tg] = hexRgb(terraRestless.colorA)
    const [fr, fg] = hexRgb(forestRestless.colorA)

    assert.isAbove(tr, tg, 'terracotta restless anchor A stays warm red-orange')
    assert.isAbove(fg, fr, 'forest restless anchor A stays green')

    const terraRomantic = modulatePaletteForMood(terracotta, 'romantic')
    const forestRomantic = modulatePaletteForMood(forest, 'romantic')
    assert.notEqual(terraRomantic.colorA, forestRomantic.colorA)
  })

  test('applies distinct emotional tone shifts: tender lifts, erotic deepens, sad cools and mutes', ({
    assert,
  }) => {
    const base = DEFAULT_PHOTO_PALETTE
    const tender = modulatePaletteForMood(base, 'tender')
    const erotic = modulatePaletteForMood(base, 'erotic')
    const sad = modulatePaletteForMood(base, 'sad')

    assert.isAbove(hexLuminance(tender.colorA), hexLuminance(base.colorA))
    assert.isAbove(hexLuminance(tender.colorC), hexLuminance(base.colorC))
    assert.isBelow(hexLuminance(erotic.colorC), hexLuminance(base.colorC))

    const [baseR, , baseB] = hexRgb(base.colorA)
    const [sadR, , sadB] = hexRgb(sad.colorA)
    assert.isAbove(baseR - baseB, sadR - sadB, 'sad cools warm photo anchors')
  })

  test('keeps every anchor readable under the chosen ink for all moods', ({ assert }) => {
    const mixed: PhotoPalette = {
      colorA: '#0177A8',
      colorB: '#E5E7E9',
      colorC: '#2E2F2F',
      seed: 3.5,
      inkTone: 'light',
      lifespanColorA: '#0177A8',
      lifespanColorB: '#E5E7E9',
      lifespanColorC: '#2E2F2F',
    }
    const winterFog: PhotoPalette = {
      colorA: '#D5E1EC',
      colorB: '#ECEFF2',
      colorC: '#B9C6D2',
      seed: 34,
      inkTone: 'dark',
      lifespanColorA: '#708496',
      lifespanColorB: '#9EA8B2',
      lifespanColorC: '#4D5C69',
    }

    for (const base of [DEFAULT_PHOTO_PALETTE, mixed, winterFog]) {
      for (const moodId of ALL_MOODS) {
        assertAnchorsCarryInk(assert, modulatePaletteForMood(base, moodId))
      }
    }
  })

  test('recomputes adaptive dark ink and deeper lifespan colors on high-key photos without darkening tender', ({
    assert,
  }) => {
    const winterFog: PhotoPalette = {
      colorA: '#D5E1EC',
      colorB: '#ECEFF2',
      colorC: '#B9C6D2',
      seed: 34,
      inkTone: 'dark',
      lifespanColorA: '#708496',
      lifespanColorB: '#9EA8B2',
      lifespanColorC: '#4D5C69',
    }

    const tender = modulatePaletteForMood(winterFog, 'tender')
    assert.equal(tender.inkTone, 'dark')
    assert.isAbove(hexLuminance(tender.colorA), 0.78)
    assert.isBelow(hexLuminance(tender.lifespanColorA), hexLuminance(tender.colorA) - 0.2)

    const hopeful = modulatePaletteForMood(winterFog, 'hopeful')
    assert.equal(hopeful.inkTone, 'dark')
    assert.isBelow(hexLuminance(hopeful.lifespanColorA), hexLuminance(hopeful.colorA) - 0.2)
  })
})
