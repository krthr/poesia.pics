import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import drive from '@adonisjs/drive/services/main'
import PoemExpiredException from '#exceptions/poem_expired_exception'
import Poem from '#models/poem'
import PhotoProcessingService from '#services/photo_processing_service'

const MAX_OG_CACHE_SECONDS = 3600

export default class PoemOgImagesController {
  @inject()
  async show({ params, response }: HttpContext, photoProcessing: PhotoProcessingService) {
    const poem = await Poem.findByOrFail('slug', String(params.id))

    if (poem.isExpired()) {
      await poem.expire()
      throw new PoemExpiredException()
    }

    if (!poem.photoKey) {
      throw new PoemExpiredException()
    }

    const disk = drive.use()
    if (!(await disk.exists(poem.photoKey))) {
      response.status(404)
      return ''
    }

    const photoBytes = await disk.getBytes(poem.photoKey)
    const image = await photoProcessing.composeOgImage(photoBytes, poem.moodPalette())
    const remainingSeconds = Math.floor(
      Math.max(0, poem.expiresAt.toMillis() - DateTime.now().toMillis()) / 1000
    )
    const maxAge = Math.min(MAX_OG_CACHE_SECONDS, remainingSeconds)

    response.header('Content-Type', 'image/jpeg')
    response.header('Cache-Control', `public, max-age=${maxAge}`)
    response.header('X-Robots-Tag', 'noindex')
    return image
  }
}
