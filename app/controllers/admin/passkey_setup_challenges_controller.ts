import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import InvalidSetupLinkException from '#exceptions/invalid_setup_link_exception'
import User from '#models/user'
import PasskeySetupLinkService from '#services/passkey_setup_link_service'
import { passkeySetupTokenValidator } from '#validators/passkey'

export default class PasskeySetupChallengesController {
  @inject()
  async store({ params, request }: HttpContext, setupLinks: PasskeySetupLinkService) {
    if (!request.hasValidSignature()) {
      throw new InvalidSetupLinkException()
    }

    const { token } = await request.validateUsing(passkeySetupTokenValidator)
    const verified = await setupLinks.verify(Number(params.userId), token)
    if (!verified) {
      throw new InvalidSetupLinkException()
    }

    await limiter
      .use({ requests: 10, duration: '1 minute' })
      .consume(`passkey_setup_challenges_${verified.user.id}`)

    await User.passkeys.clearExpiredChallenges()
    return verified.user.createChallengeForRegistration()
  }
}
