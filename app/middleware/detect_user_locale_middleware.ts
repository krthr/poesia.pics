import { I18n } from '@adonisjs/i18n'
import i18nManager from '@adonisjs/i18n/services/main'
import type { NextFn } from '@adonisjs/core/types/http'
import { type HttpContext, RequestValidator } from '@adonisjs/core/http'
import { Locale } from '#shared/locale'

/**
 * The "DetectUserLocaleMiddleware" middleware uses the i18n service to share
 * a request-specific i18n instance with the HTTP Context and Edge views.
 */
export default class DetectUserLocaleMiddleware {
  static {
    RequestValidator.messagesProvider = (ctx) => {
      return ctx.i18n.createMessagesProvider()
    }
  }

  /**
   * Resolves the locale from the URL prefix using the `prefix_except_default`
   * strategy (`es` on `/`, `en` on `/en/...`).
   */
  protected getRequestLocale(ctx: HttpContext) {
    const pathname = ctx.request.url().split(/[?#]/, 1)[0] || '/'
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      return 'en'
    }

    return Locale.fromUrl(ctx.request.url()).code
  }

  async handle(ctx: HttpContext, next: NextFn) {
    const language = this.getRequestLocale(ctx)

    ctx.i18n = i18nManager.locale(language || i18nManager.defaultLocale)
    ctx.containerResolver.bindValue(I18n, ctx.i18n)

    if ('view' in ctx) {
      ctx.view.share({ i18n: ctx.i18n })
    }

    return next()
  }
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    i18n: I18n
  }
}
