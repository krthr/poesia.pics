import { test } from '@japa/runner'
import {
  analyzeImagePixels,
  DEFAULT_PHOTO_PALETTE,
  modulatePaletteForMood,
  type PhotoPalette,
} from '../../inertia/utils/photo_palette.js'
import type { MoodId } from '../../inertia/data/moods.js'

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
