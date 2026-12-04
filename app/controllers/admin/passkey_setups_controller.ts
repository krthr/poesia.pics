import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { signedUrlFor } from '@adonisjs/core/services/url_builder'
import InvalidSetupLinkException from '#exceptions/invalid_setup_link_exception'
import PasskeySetupLinkService from '#services/passkey_setup_link_service'
import UserTransformer from '#transformers/user_transformer'
import { passkeySetupRegistrationValidator, passkeySetupTokenValidator } from '#validators/passkey'

export default class PasskeySetupsController {
  @inject()
  async create({ inertia, params, request }: HttpContext, setupLinks: PasskeySetupLinkService) {
    inertia.encryptHistory()

    if (!request.hasValidSignature()) {
      return inertia.render('admin/setup', {
        valid: false,
        account: null,
        challengeUrl: null,
        registerUrl: null,
      })
    }

    const { token } = await request.validateUsing(passkeySetupTokenValidator)
    const verified = await setupLinks.verify(Number(params.userId), token)
    if (!verified) {
      return inertia.render('admin/setup', {
        valid: false,
        account: null,
        challengeUrl: null,
        registerUrl: null,
      })
    }

    const { user, remainingSeconds } = verified
    const expiresIn = `${remainingSeconds}s`
    const challengeUrl = signedUrlFor(
      'admin.setup.challenges.store',
      { userId: user.id },
      {
        qs: { token },
        expiresIn,
      }
    )

    const registerUrl = signedUrlFor(
      'admin.setup.store',
      { userId: user.id },
      {
        qs: { token },
        expiresIn,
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

    const payload = await request.validateUsing(passkeySetupRegistrationValidator)
    const verified = await setupLinks.verify(Number(params.userId), payload.token)
    if (!verified) {
      throw new InvalidSetupLinkException()
    }

    const passkey = await verified.user.registerPasskey(payload.response)
    await setupLinks.consume(verified.token)

    await auth.use('web').login(verified.user)
    session.flash('passkeySignals', await verified.user.getPasskeySignals())
    session.flash('success', `Passkey "${passkey.name}" registered. Welcome back.`)

    return response.redirect().toRoute('admin.dashboard')
  }
}
