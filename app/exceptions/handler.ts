import app from '@adonisjs/core/services/app'
import { Exception } from '@adonisjs/core/exceptions'
import i18nManager from '@adonisjs/i18n/services/main'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import type { StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { Locale } from '#shared/locale'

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
  protected ignoreStatuses = [401, 403, 404, 410, 413, 422, 429]

  /**
   * Single dynamic Inertia error page covering all 4xx/5xx HTTP errors.
   */
  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    '400..599': (error, ctx) => {
      const status = error.status || 500
      const i18n = ctx.i18n ?? i18nManager.locale(Locale.fromUrl(ctx.request.url()).code)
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
    const requestLocale = Locale.fromUrl(ctx.request.url())

    if (
      error instanceof Exception &&
      (error.status === 413 || error.code === 'E_REQUEST_ENTITY_TOO_LARGE') &&
      ctx.request.method() !== 'GET' &&
      ctx.session
    ) {
      const i18n = ctx.i18n ?? i18nManager.locale(requestLocale.code)
      ctx.session.flash('error', i18n.t('validator.shared.messages.file.size'))
      return ctx.response.redirect().back(requestLocale.pathTo('/'))
    }

    if (!(error instanceof limiterErrors.E_TOO_MANY_REQUESTS)) {
      return super.handle(error, ctx)
    }

    const headers = error.headers || error.getDefaultHeaders()
    for (const [header, value] of Object.entries(headers)) {
      ctx.response.header(header, value)
    }

    const i18n = ctx.i18n ?? i18nManager.locale(requestLocale.code)
    const message = i18n.t('error.statuses.429.description')

    if (ctx.request.accepts(['html', 'json']) === 'json') {
      // flow-allow response.md: JSON challenge endpoints expect a JSON 429 body instead of an HTML redirect
      return ctx.response.status(429).send({ errors: [{ message }] })
    }

    if (ctx.request.method() !== 'GET') {
      ctx.session.flash('error', message)
      return ctx.response.redirect().back(requestLocale.pathTo('/'))
    }

    const rendered = await ctx.inertia.render('error', {
      status: 429,
      title: i18n.t('error.statuses.429.title'),
      description: i18n.t('error.statuses.429.description'),
    })
    // flow-allow response.md: Do not use response.send(...); ExceptionHandler.handle() discards its return value in @adonisjs/http-server, so rendered Inertia output must be sent explicitly
    return ctx.response.status(429).send(rendered)
  }

  /**
   * The method is used to report error to the logging service or
   * the third party error monitoring service.
   *
   * @note You should not attempt to send a response from this method.
   */
  async report(error: unknown, ctx: HttpContext) {
    if (error instanceof Exception && error.code === 'E_INVALID_PASSKEY' && error.cause) {
      ctx.logger.warn({ err: error.cause }, error.message)
      return
    }

    return super.report(error, ctx)
  }
}
