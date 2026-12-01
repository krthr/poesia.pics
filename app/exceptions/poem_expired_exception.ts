import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import i18nManager from '@adonisjs/i18n/services/main'
import { getLocaleFromUrl } from '#shared/locale'

export default class PoemExpiredException extends Exception {
  static status = 410
  static code = 'E_POEM_EXPIRED'

  async handle(_error: this, ctx: HttpContext) {
    const i18n = ctx.i18n ?? i18nManager.locale(getLocaleFromUrl(ctx.request.url()))

    const rendered = await ctx.inertia.render('error', {
      status: PoemExpiredException.status,
      title: i18n.t('error.statuses.410.title'),
      description: i18n.t('error.statuses.410.description'),
    })

    return ctx.response.status(PoemExpiredException.status).send(rendered)
  }
}
