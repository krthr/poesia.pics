import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import Poem from '#models/poem'

export const PoemFactory = factory
  .define(Poem, async ({ faker }) => {
    const slug = faker.string.alphanumeric(10)

    return {
      slug,
      mood: 'nostalgic' as const,
      locale: 'es' as const,
      title: 'Lo que guardó el agua',
      body: 'Los barcos no se han movido\ndesde la última vez\nque contaste las luces.',
      photoKey: `poems/${slug}.webp`,
      photoWidth: 800,
      photoHeight: 600,
      paletteColorA: '#B06A2A',
      paletteColorB: '#4F7690',
      paletteColorC: '#33222C',
      paletteSeed: 3,
      model: 'x-ai/grok-4.1-fast',
      expiresAt: DateTime.now().plus({ hours: 24 }),
      expiredAt: null,
    }
  })
  .state('pastExpiry', (poem) => {
    poem.expiresAt = DateTime.now().minus({ minutes: 10 })
    poem.expiredAt = null
  })
  .state('expired', (poem) => {
    poem.title = null
    poem.body = null
    poem.photoKey = null
    poem.photoWidth = null
    poem.photoHeight = null
    poem.paletteColorA = null
    poem.paletteColorB = null
    poem.paletteColorC = null
    poem.paletteSeed = null
    poem.expiresAt = DateTime.now().minus({ hours: 1 }).startOf('second')
    poem.expiredAt = DateTime.now().minus({ minutes: 5 }).startOf('second')
  })
  .state('withoutPalette', (poem) => {
    poem.paletteColorA = null
    poem.paletteColorB = null
    poem.paletteColorC = null
    poem.paletteSeed = null
  })
  .build()
