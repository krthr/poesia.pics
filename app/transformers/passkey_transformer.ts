import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { Passkey } from '@adonisplus/persona/passkeys'

export default class PasskeyTransformer extends BaseTransformer<Passkey> {
  @inject()
  toObject({ i18n }: HttpContext) {
    const passkey = this.resource
    const createdAt = DateTime.fromJSDate(passkey.createdAt)
    const lastUsedAt = passkey.lastUsedAt ? DateTime.fromJSDate(passkey.lastUsedAt) : null

    return {
      identifier: String(passkey.identifier),
      name: passkey.name,
      backedUp: passkey.backedUp,
      deviceType: passkey.deviceType,
      createdAt: {
        raw: createdAt.toISO() ?? '',
        formatted: i18n.formatDate(createdAt, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      },
      lastUsedAt: lastUsedAt
        ? {
            raw: lastUsedAt.toISO() ?? '',
            formatted: i18n.formatDate(lastUsedAt, {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          }
        : null,
    }
  }
}
