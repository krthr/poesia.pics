import cache from '@adonisjs/cache/services/main'
import string from '@adonisjs/core/helpers/string'
import type { HttpContext } from '@adonisjs/core/http'
import router from '@adonisjs/core/services/router'
import { signedUrlFor } from '@adonisjs/core/services/url_builder'
import User from '#models/user'
import { permissions } from '#start/permissions'
import type { SetupTokenRecord, VerifiedSetupRequest } from '#types/passkey_setup'

const SETUP_CACHE_NAMESPACE = 'admin_passkey_setup'

export default class PasskeySetupLinkService {
  async issue(
    user: User,
    options: { expiresIn: string; prefixUrl?: string }
  ): Promise<{ token: string; url: string }> {
    const token = string.random(32)
    const ttlSeconds = string.seconds.parse(options.expiresIn)
    const expiresAt = Date.now() + ttlSeconds * 1000
    const setupCache = cache.namespace(SETUP_CACHE_NAMESPACE)

    await setupCache.set({
      key: token,
      value: { userId: user.id, expiresAt } satisfies SetupTokenRecord,
      ttl: options.expiresIn,
    })

    router.commit()

    const url = signedUrlFor(
      'admin.setup.create',
      { userId: user.id },
      {
        qs: { token },
        expiresIn: options.expiresIn,
        ...(options.prefixUrl ? { prefixUrl: options.prefixUrl } : {}),
      }
    )

    return { token, url }
  }

  async verifyRequest(
    request: HttpContext['request'],
    rawUserId: unknown
  ): Promise<VerifiedSetupRequest | null> {
    if (!request.hasValidSignature()) {
      return null
    }

    const userId = Number(rawUserId)
    const token = typeof request.qs().token === 'string' ? request.qs().token : undefined
    if (!Number.isInteger(userId) || !token) {
      return null
    }

    const setupCache = cache.namespace(SETUP_CACHE_NAMESPACE)
    const record = await setupCache.get<SetupTokenRecord | null>({ key: token })
    if (!record || record.userId !== userId) {
      return null
    }

    const remainingSeconds = Math.floor((record.expiresAt - Date.now()) / 1000)
    if (remainingSeconds <= 0) {
      return null
    }

    const user = await User.find(userId)
    if (!user) {
      return null
    }

    const access = await permissions.createAccessFor(user)
    if (access.denies('admin:panel.access')) {
      return null
    }

    return { user, token, remainingSeconds }
  }

  async consume(token: string): Promise<void> {
    const setupCache = cache.namespace(SETUP_CACHE_NAMESPACE)
    await setupCache.delete({ key: token })
  }
}
