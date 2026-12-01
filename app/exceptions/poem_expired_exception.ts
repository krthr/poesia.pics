import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import i18nManager from '@adonisjs/i18n/services/main'
import { Locale } from '#shared/locale'

export default class PoemExpiredException extends Exception {
  static status = 410
  static code = 'E_POEM_EXPIRED'

  async handle(_error: this, ctx: HttpContext) {
    const i18n = ctx.i18n ?? i18nManager.locale(Locale.fromUrl(ctx.request.url()).code)

    const rendered = await ctx.inertia.render('error', {
      status: PoemExpiredException.status,
      title: i18n.t('error.statuses.410.title'),
      description: i18n.t('error.statuses.410.description'),
    })

    // flow-allow response.md: Do not use response.send(...); Exception.handle() discards its return value in @adonisjs/http-server, so rendered Inertia output must be sent explicitly
    return ctx.response.status(PoemExpiredException.status).send(rendered)
  }
}
