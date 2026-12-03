import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { signedUrlFor } from '@adonisjs/core/services/url_builder'
import InvalidSetupLinkException from '#exceptions/invalid_setup_link_exception'
import PasskeySetupLinkService from '#services/passkey_setup_link_service'
import UserTransformer from '#transformers/user_transformer'
import { passkeyRegistrationValidator } from '#validators/passkey'

export default class PasskeySetupsController {
  @inject()
  async create({ inertia, params, request }: HttpContext, setupLinks: PasskeySetupLinkService) {
    if (!request.hasValidSignature()) {
      return inertia.render('admin/setup', {
        valid: false,
        account: null,
        challengeUrl: null,
        registerUrl: null,
      })
    }

    const userId = Number(params.userId)
    const token = typeof request.qs().token === 'string' ? request.qs().token : undefined
    const user = Number.isInteger(userId) ? await setupLinks.verify(userId, token) : null

    if (!user || !token) {
      return inertia.render('admin/setup', {
        valid: false,
        account: null,
        challengeUrl: null,
        registerUrl: null,
      })
    }

    const challengeUrl = signedUrlFor(
      'admin.setup.challenges.store',
      { userId: user.id },
      {
        qs: { token },
        expiresIn: '15 minutes',
      }
    )

    const registerUrl = signedUrlFor(
      'admin.setup.store',
      { userId: user.id },
      {
        qs: { token },
        expiresIn: '15 minutes',
      }
    )

    return inertia.render('admin/setup', {
      valid: true,
      account: UserTransformer.transform(user),
      challengeUrl,
      registerUrl,
    })
  }

  @inject()
  async store(
    { auth, params, request, response, session }: HttpContext,
    setupLinks: PasskeySetupLinkService
  ) {
    if (!request.hasValidSignature()) {
      throw new InvalidSetupLinkException()
    }

    const userId = Number(params.userId)
    const token = typeof request.qs().token === 'string' ? request.qs().token : undefined
    const user = Number.isInteger(userId) ? await setupLinks.verify(userId, token) : null

    if (!user || !token) {
      throw new InvalidSetupLinkException()
    }

    const payload = await request.validateUsing(passkeyRegistrationValidator)
    const passkey = await user.registerPasskey(payload.response)
    await setupLinks.consume(token)

    await auth.use('web').login(user)
    session.flash('passkeySignals', await user.getPasskeySignals())
    session.flash('success', `Passkey "${passkey.name}" registered. Welcome back.`)

    return response.redirect().toRoute('admin.dashboard')
  }
}
