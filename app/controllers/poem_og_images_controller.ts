import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import drive from '@adonisjs/drive/services/main'
import PoemExpiredException from '#exceptions/poem_expired_exception'
import Poem from '#models/poem'
import PhotoProcessingService from '#services/photo_processing_service'

const MAX_OG_CACHE_SECONDS = 3600
const MIN_CACHE_PERSIST_SECONDS = 60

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

    const remainingSeconds = Math.floor(
      Math.max(0, poem.expiresAt.toMillis() - DateTime.now().toMillis()) / 1000
    )
    const maxAge = Math.min(MAX_OG_CACHE_SECONDS, remainingSeconds)

    const disk = drive.use()
    const ogKey = poem.ogImageKey()
    let image: Buffer | null = null

    try {
      const cachedBytes = await disk.getBytes(ogKey)
      image = Buffer.from(cachedBytes.buffer, cachedBytes.byteOffset, cachedBytes.byteLength)
    } catch (error) {
      if ((error as { cause?: { code?: string } })?.cause?.code !== 'ENOENT') {
        throw error
      }
    }

    if (!image) {
      let photoBytes: Uint8Array
      try {
        photoBytes = await disk.getBytes(poem.photoKey)
      } catch (error) {
        if ((error as { cause?: { code?: string } })?.cause?.code === 'ENOENT') {
          response.status(404)
          return ''
        }
        throw error
      }

      image = await photoProcessing.composeOgImage(photoBytes, poem.moodPalette())
      if (remainingSeconds > MIN_CACHE_PERSIST_SECONDS) {
        await disk.put(ogKey, image, { contentType: 'image/jpeg' })
      }
    }

    response.header('Content-Type', 'image/jpeg')
    response.header('Cache-Control', `public, max-age=${maxAge}`)
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('X-Robots-Tag', 'noindex')
    return image
  }
}
