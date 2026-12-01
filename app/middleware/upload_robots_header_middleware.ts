import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class UploadRobotsHeaderMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    if (!request.url().startsWith('/uploads/')) {
      return next()
    }

    response.header('X-Robots-Tag', 'noindex, noimageindex')
    return next()
  }
}
