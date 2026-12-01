import { test } from '@japa/runner'
import { PhotoPalette } from '#shared/photo_palette'
import {
  assertAnchorsCarryInk,
  hexLuminance,
  hexRgb,
  makePixels,
} from '#tests/helpers/photo_palette'
import type { MoodId } from '#types/moods'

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

const MIXED_PALETTE = new PhotoPalette({
  colorA: '#0177A8',
  colorB: '#E5E7E9',
  colorC: '#2E2F2F',
  seed: 3.5,
  inkTone: 'light',
  lifespanColorA: '#0177A8',
  lifespanColorB: '#E5E7E9',
  lifespanColorC: '#2E2F2F',
})

const WINTER_FOG_PALETTE = new PhotoPalette({
  colorA: '#D5E1EC',
  colorB: '#ECEFF2',
  colorC: '#B9C6D2',
  seed: 34,
  inkTone: 'dark',
  lifespanColorA: '#708496',
  lifespanColorB: '#9EA8B2',
  lifespanColorC: '#4D5C69',
})

const READABILITY_CASES = [
  { name: 'default', base: PhotoPalette.default() },
  { name: 'mixed', base: MIXED_PALETTE },
  { name: 'winterFog', base: WINTER_FOG_PALETTE },
].flatMap(({ name, base }) => ALL_MOODS.map((moodId) => ({ name, base, moodId })))

test.group('PhotoPalette.fromPixels', () => {
  test('returns the default palette for fully transparent input', ({ assert }) => {
    const pixels = makePixels([{ r: 200, g: 100, b: 50, a: 0, count: 100 }])
    assert.deepEqual(PhotoPalette.fromPixels(pixels), PhotoPalette.default())
  })

  test('uses dark ink and deepens the lifespan bar on high-key snowy photos', ({ assert }) => {
    const pixels = makePixels([
      { r: 238, g: 242, b: 246, count: 500 },
      { r: 210, g: 224, b: 236, count: 400 },
      { r: 175, g: 192, b: 208, count: 200 },
    ])
    const palette = PhotoPalette.fromPixels(pixels)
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
    const palette = PhotoPalette.fromPixels(pixels)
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
    const palette = PhotoPalette.fromPixels(pixels)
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
    const palette = PhotoPalette.fromPixels(pixels)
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
    const palette = PhotoPalette.fromPixels(darkMono)
    assert.equal(palette.inkTone, 'light')
    assert.notEqual(palette.colorA, palette.colorC)
  })
})

test.group('PhotoPalette.forMood', () => {
  test('preserves the photo main colors on nostalgic', ({ assert }) => {
    const nostalgic = PhotoPalette.default().forMood('nostalgic')
    assert.equal(nostalgic.colorA, PhotoPalette.default().colorA)
    assert.equal(nostalgic.colorB, PhotoPalette.default().colorB)
    assert.equal(nostalgic.colorC, PhotoPalette.default().colorC)
    assert.equal(nostalgic.seed, PhotoPalette.default().seed)
  })

  test('produces valid hex colors and keeps seed for mood {$self}')
    .with(ALL_MOODS)
    .run(({ assert }, moodId) => {
      const hexPattern = /^#[0-9A-F]{6}$/
      const mod = PhotoPalette.default().forMood(moodId)

      assert.match(mod.colorA, hexPattern)
      assert.match(mod.colorB, hexPattern)
      assert.match(mod.colorC, hexPattern)
      assert.match(mod.lifespanColorA, hexPattern)
      assert.match(mod.lifespanColorB, hexPattern)
      assert.match(mod.lifespanColorC, hexPattern)
      assert.equal(mod.seed, PhotoPalette.default().seed)
    })

  test('keeps each photo’s color identity across moods rather than collapsing to a fixed mood color', ({
    assert,
  }) => {
    const terracotta = new PhotoPalette({
      colorA: '#C96A3B',
      colorB: '#D8A66C',
      colorC: '#5E2B1E',
      seed: 27,
      inkTone: 'light',
      lifespanColorA: '#C96A3B',
      lifespanColorB: '#D8A66C',
      lifespanColorC: '#5E2B1E',
    })
    const forest = new PhotoPalette({
      colorA: '#2E5A44',
      colorB: '#7E9A8A',
      colorC: '#16241E',
      seed: 11,
      inkTone: 'light',
      lifespanColorA: '#2E5A44',
      lifespanColorB: '#7E9A8A',
      lifespanColorC: '#16241E',
    })

    const terraRestless = terracotta.forMood('restless')
    const forestRestless = forest.forMood('restless')
    const [tr, tg] = hexRgb(terraRestless.colorA)
    const [fr, fg] = hexRgb(forestRestless.colorA)

    assert.isAbove(tr, tg, 'terracotta restless anchor A stays warm red-orange')
    assert.isAbove(fg, fr, 'forest restless anchor A stays green')

    const terraRomantic = terracotta.forMood('romantic')
    const forestRomantic = forest.forMood('romantic')
    assert.notEqual(terraRomantic.colorA, forestRomantic.colorA)
  })

  test('lifts luminance on tender mood', ({ assert }) => {
    const base = PhotoPalette.default()
    const tender = base.forMood('tender')

    assert.isAbove(hexLuminance(tender.colorA), hexLuminance(base.colorA))
    assert.isAbove(hexLuminance(tender.colorC), hexLuminance(base.colorC))
  })

  test('deepens dark anchor luminance on erotic mood', ({ assert }) => {
    const base = PhotoPalette.default()
    const erotic = base.forMood('erotic')

    assert.isBelow(hexLuminance(erotic.colorC), hexLuminance(base.colorC))
  })

  test('cools warm photo anchors on sad mood', ({ assert }) => {
    const base = PhotoPalette.default()
    const sad = base.forMood('sad')
    const [baseR, , baseB] = hexRgb(base.colorA)
    const [sadR, , sadB] = hexRgb(sad.colorA)

    assert.isAbove(baseR - baseB, sadR - sadB, 'sad cools warm photo anchors')
  })

  test('keeps every anchor readable under the chosen ink for {name} / {moodId}')
    .with(READABILITY_CASES)
    .run(({ assert }, { base, moodId }) => {
      assertAnchorsCarryInk(assert, base.forMood(moodId))
    })

  test('keeps dark ink and deeper lifespan colors without darkening tender on high-key photos', ({
    assert,
  }) => {
    const tender = WINTER_FOG_PALETTE.forMood('tender')

    assert.equal(tender.inkTone, 'dark')
    assert.isAbove(hexLuminance(tender.colorA), 0.78)
    assert.isBelow(hexLuminance(tender.lifespanColorA), hexLuminance(tender.colorA) - 0.2)
  })

  test('recomputes adaptive dark ink and deeper lifespan colors for hopeful on high-key photos', ({
    assert,
  }) => {
    const hopeful = WINTER_FOG_PALETTE.forMood('hopeful')

    assert.equal(hopeful.inkTone, 'dark')
    assert.isBelow(hexLuminance(hopeful.lifespanColorA), hexLuminance(hopeful.colorA) - 0.2)
  })
})
