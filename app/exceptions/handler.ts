import app from '@adonisjs/core/services/app'
import i18nManager from '@adonisjs/i18n/services/main'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import type { StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'
import { getLocaleFromUrl } from '#shared/locale'

const KNOWN_STATUSES = new Set([403, 404, 410, 429, 500, 503])

export default class HttpExceptionHandler extends ExceptionHandler {
  /**
   * In debug mode, the exception handler will display verbose errors
   * with pretty printed stack traces.
   */
  protected debug = !app.inProduction

  /**
   * Status pages are used to display custom HTML pages for certain error codes.
   */
  protected renderStatusPages = app.inProduction

  /**
   * Expected client and expiry errors do not need error-level reporting.
   */
  protected ignoreStatuses = [404, 410, 422, 429]

  /**
   * Single dynamic Inertia error page covering all 4xx/5xx HTTP errors.
   */
  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    '400..599': (error, ctx) => {
      const status = error.status || 500
      const i18n = ctx.i18n ?? i18nManager.locale(getLocaleFromUrl(ctx.request.url()))
      const key = KNOWN_STATUSES.has(status) ? String(status) : status >= 500 ? '500' : 'default'

      return ctx.inertia.render('error', {
        status,
        title: i18n.t(`error.statuses.${key}.title`),
        description: i18n.t(`error.statuses.${key}.description`),
      })
    },
  }

  /**
   * The method is used for handling errors and returning
   * response to the client
   */
  async handle(error: unknown, ctx: HttpContext) {
    return super.handle(error, ctx)
  }

  /**
   * The method is used to report error to the logging service or
   * the third party error monitoring service.
   *
   * @note You should not attempt to send a response from this method.
   */
  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx)
  }
}
