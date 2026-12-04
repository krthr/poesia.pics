import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import { permissions } from '#start/permissions'
import { passkeyAuthenticationValidator } from '#validators/passkey'

export default class SessionsController {
  create({ inertia }: HttpContext) {
    return inertia.render('admin/login', {})
  }

  async store({ auth, request, response, session }: HttpContext) {
    const payload = await request.validateUsing(passkeyAuthenticationValidator)
    const user = await User.verifyPasskeyLogin(payload.response)
    const access = await permissions.createAccessFor(user)

    if (access.denies('admin:panel.access')) {
      session.flash('error', 'This account does not have permission to access the admin panel.')
      return response.redirect().toRoute('admin.login')
    }

    await auth.use('web').login(user)
    session.flash('passkeySignals', await user.getPasskeySignals())
    return response.redirect().toRoute('admin.dashboard')
  }

  async destroy({ auth, inertia, response, session }: HttpContext) {
    await auth.use('web').logout()
    inertia.clearHistory()
    session.flash('success', 'Signed out.')
    return response.redirect().toRoute('admin.login')
  }
}
