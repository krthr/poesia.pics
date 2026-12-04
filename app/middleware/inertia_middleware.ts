import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import BaseInertiaMiddleware from '@adonisjs/inertia/inertia_middleware'
import i18nManager from '@adonisjs/i18n/services/main'
import { Locale } from '#shared/locale'
import env from '#start/env'
import type { LocaleCode } from '#types/locale'

export default class InertiaMiddleware extends BaseInertiaMiddleware {
  share(ctx: HttpContext) {
    const locale: LocaleCode =
      ctx.i18n?.locale === 'en' || ctx.i18n?.locale === 'es'
        ? ctx.i18n.locale
        : Locale.fromUrl(ctx.request?.url()).code

    const translations: Record<string, string> =
      ctx.i18n?.localeTranslations ?? i18nManager.getTranslationsFor(locale)

    const siteBaseUrl = Locale.baseUrl({
      host: ctx.request?.hostname(),
      appUrl: env.get('APP_URL'),
    })

    return {
      errors: ctx.inertia.always(this.getValidationErrors(ctx)),
      locale: ctx.inertia.always(locale),
      siteBaseUrl: ctx.inertia.always(siteBaseUrl),
      translations: ctx.inertia.always(translations),
    }
  }

  flash(ctx: HttpContext) {
    const { session } = ctx as Partial<HttpContext>

    const success: string | undefined = session?.flashMessages.get('success')
    const error: string | undefined = session?.flashMessages.get('error')

    return { success, error }
  }

  async handle(ctx: HttpContext, next: NextFn) {
    await this.init(ctx)

    const output = await next()
    this.dispose(ctx)

    return output
  }
}

declare module '@adonisjs/inertia/types' {
  type MiddlewareSharedProps = InferSharedProps<InertiaMiddleware>
  export interface SharedProps extends MiddlewareSharedProps {}
}
