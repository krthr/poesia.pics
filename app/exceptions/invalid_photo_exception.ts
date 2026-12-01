import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import i18nManager from '@adonisjs/i18n/services/main'
import { Locale } from '#shared/locale'

export default class InvalidPhotoException extends Exception {
  static status = 422
  static code = 'E_INVALID_PHOTO'

  async handle(_error: this, ctx: HttpContext) {
    const i18n = ctx.i18n ?? i18nManager.locale(Locale.fromUrl(ctx.request.url()).code)

    ctx.session.flash('error', i18n.t('home.errorInvalidPhoto'))
    return ctx.response.redirect().back()
  }
}
