import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import PasskeyTransformer from '#transformers/passkey_transformer'
import { passkeyNameValidator, passkeyRegistrationValidator } from '#validators/passkey'

export default class PasskeysController {
  index({ auth, inertia }: HttpContext) {
    inertia.encryptHistory()

    const user = auth.getUserOrFail()

    return inertia.render('admin/passkeys/index', {
      passkeys: async () => {
        const passkeys = await User.passkeys.all(user)
        return PasskeyTransformer.transform(passkeys)
      },
    })
  }

  async store({ auth, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(passkeyRegistrationValidator)
    const passkey = await user.registerPasskey(payload.response)

    session.flash('passkeySignals', await user.getPasskeySignals())
    session.flash('success', `Passkey "${passkey.name}" added.`)

    return response.redirect().toRoute('admin.passkeys.index')
  }

  async update({ auth, params, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const { name } = await request.validateUsing(passkeyNameValidator)

    if (!(await User.passkeys.rename(user, params.id, name))) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }

    session.flash('success', `Passkey renamed to "${name}".`)
    return response.redirect().back()
  }

  async destroy({ auth, params, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const passkeys = await User.passkeys.all(user)

    if (passkeys.length <= 1) {
      session.flash(
        'error',
        'Cannot remove your only passkey. Add another passkey first or run node ace admin:setup to recover access.'
      )
      return response.redirect().back()
    }

    if (!(await User.passkeys.delete(user, params.id))) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }

    session.flash('passkeySignals', await user.getPasskeySignals())
    session.flash('success', 'Passkey removed.')
    return response.redirect().back()
  }
}
