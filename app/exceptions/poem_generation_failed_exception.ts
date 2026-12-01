import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import i18nManager from '@adonisjs/i18n/services/main'
import { getLocaleFromUrl } from '#shared/locale'

export default class PoemGenerationFailedException extends Exception {
  static status = 503
  static code = 'E_POEM_GENERATION_FAILED'

  async handle(_error: this, ctx: HttpContext) {
    const i18n = ctx.i18n ?? i18nManager.locale(getLocaleFromUrl(ctx.request.url()))

    ctx.session.flash('error', i18n.t('home.errorGenerationFailed'))
    return ctx.response.redirect().back()
  }

  async report(error: this, { logger }: HttpContext) {
    logger.error({ err: error.cause ?? error }, 'Poem generation failed')
  }
}
