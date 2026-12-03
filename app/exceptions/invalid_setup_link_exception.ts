import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class InvalidSetupLinkException extends Exception {
  static status = 400
  static code = 'E_INVALID_SETUP_LINK'

  constructor(
    message = 'This setup link is invalid or has expired. Run node ace admin:setup to generate a new link.'
  ) {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    if (ctx.request.accepts(['html', 'json']) === 'json') {
      // flow-allow exception-handling.md: The passkey setup challenge endpoint is a JSON WebAuthn fetch consumed by the browser setup screen
      return ctx.response.status(InvalidSetupLinkException.status).send({
        errors: [{ message: this.message }],
      })
    }

    ctx.session.flash('error', this.message)
    return ctx.response.redirect().toRoute('admin.login')
  }
}
