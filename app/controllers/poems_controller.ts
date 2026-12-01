import { rm } from 'node:fs/promises'
import { DateTime } from 'luxon'
// flow-allow cryptography.md: User explicitly requested nanoid for public poem URL slugs instead of string.random
import { nanoid } from 'nanoid'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import drive from '@adonisjs/drive/services/main'
import InvalidPhotoException from '#exceptions/invalid_photo_exception'
import PoemExpiredException from '#exceptions/poem_expired_exception'
import Poem from '#models/poem'
import PhotoProcessingService from '#services/photo_processing_service'
import PoemGenerationService from '#services/poem_generation_service'
import PoemTransformer from '#transformers/poem_transformer'
import { createPoemValidator } from '#validators/poem'
import type { LocaleCode } from '#shared/locale'

const POEM_LIFESPAN_HOURS = 24
const SLUG_LENGTH = 10

export default class PoemsController {
  home({ inertia }: HttpContext) {
    return inertia.render('home', {})
  }

  sample({ inertia }: HttpContext) {
    return inertia.render('poem', { poem: null })
  }

  @inject()
  async store(
    { request, response, i18n }: HttpContext,
    photoProcessing: PhotoProcessingService,
    poemGeneration: PoemGenerationService
  ) {
    try {
      const { photo, mood } = await request.validateUsing(createPoemValidator)
      if (!photo.tmpPath) {
        throw new InvalidPhotoException()
      }

      const locale: LocaleCode = i18n.locale === 'en' ? 'en' : 'es'
      const processed = await photoProcessing.process(photo.tmpPath)
      const generated = await poemGeneration.generate({
        imageBuffer: processed.aiBuffer,
        imageMediaType: processed.aiMediaType,
        mood,
        locale,
      })

      // flow-allow cryptography.md: User explicitly requested nanoid for public poem URL slugs instead of string.random
      const slug = nanoid(SLUG_LENGTH)
      const photoKey = `poems/${slug}.${processed.displayExtension}`
      await drive.use().put(photoKey, processed.displayBuffer, {
        contentType: 'image/webp',
      })

      try {
        await Poem.create({
          slug,
          mood,
          locale,
          title: generated.title,
          body: generated.body,
          photoKey,
          photoWidth: processed.width,
          photoHeight: processed.height,
          paletteColorA: processed.palette.colorA,
          paletteColorB: processed.palette.colorB,
          paletteColorC: processed.palette.colorC,
          paletteSeed: processed.palette.seed,
          model: generated.model,
          expiresAt: DateTime.now().plus({ hours: POEM_LIFESPAN_HOURS }),
        })
      } catch (error) {
        await drive
          .use()
          .delete(photoKey)
          .catch(() => {})
        throw error
      }

      const targetRoute = locale === 'en' ? 'en.poem.show' : 'poem.show'
      return response.redirect().toRoute(targetRoute, { id: slug })
    } finally {
      const files = Object.values(request.allFiles()).flat()
      await Promise.all(
        files
          .map((file) => file.tmpPath)
          .filter((tmpPath): tmpPath is string => Boolean(tmpPath))
          .map((tmpPath) => rm(tmpPath, { force: true }).catch(() => {}))
      )
    }
  }

  show({ inertia, params }: HttpContext) {
    return inertia.render('poem', {
      poem: async () => {
        const poem = await Poem.findByOrFail('slug', String(params.id))

        if (poem.isExpired()) {
          await poem.expire()
          throw new PoemExpiredException()
        }

        return PoemTransformer.transform(poem)
      },
    })
  }
}
