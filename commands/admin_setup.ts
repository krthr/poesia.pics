import { inject } from '@adonisjs/core'
import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import vine from '@vinejs/vine'
import passkeyConfig from '#config/passkeys'
import Role from '#models/role'
import User from '#models/user'
import PasskeySetupLinkService from '#services/passkey_setup_link_service'
import env from '#start/env'

const emailValidator = vine.create({
  email: vine.string().trim().toLowerCase().email(),
})

export default class AdminSetup extends BaseCommand {
  static commandName = 'admin:setup'
  static description =
    'Ensure the single admin account + role exist and issue a short-lived signed passkey setup URL'
  static options: CommandOptions = { startApp: true }

  @flags.string({ description: 'Admin email address (uses existing admin account if omitted)' })
  declare email?: string

  @flags.string({ description: 'Display name for the admin account' })
  declare name?: string

  @flags.string({
    description: 'Setup link lifetime (e.g. "15 minutes", "1 hour")',
    default: '15 minutes',
  })
  declare expires: string

  @flags.boolean({ description: 'Print structured JSON output only' })
  declare json?: boolean

  #resolvedEmail?: string
  #resolvedName?: string

  async interact() {
    if (this.email) {
      this.#resolvedEmail = this.email
      this.#resolvedName = this.name
      return
    }

    const existing = await User.query().orderBy('id', 'asc').first()
    if (existing) {
      this.#resolvedEmail = existing.email
      this.#resolvedName = this.name ?? existing.fullName ?? undefined
      return
    }

    this.#resolvedEmail = await this.prompt.ask('Admin email address', {
      validate: (value) => (value.trim().length > 0 ? true : 'Email is required'),
    })

    if (!this.name) {
      const promptedName = await this.prompt.ask('Admin display name (optional)')
      this.#resolvedName = promptedName.trim() || undefined
    } else {
      this.#resolvedName = this.name
    }
  }

  @inject()
  async run(setupLinks: PasskeySetupLinkService) {
    let normalizedEmail: string
    try {
      const validated = await emailValidator.validate({ email: this.#resolvedEmail ?? '' })
      normalizedEmail = validated.email
    } catch {
      this.logger.error('Please provide a valid email address via --email or the prompt.')
      this.exitCode = 1
      return
    }

    const existingUser = await User.query().orderBy('id', 'asc').first()
    if (existingUser && existingUser.email !== normalizedEmail) {
      this.logger.error(
        `An admin account already exists (${existingUser.email}). Re-run without --email or pass --email=${existingUser.email} to issue a recovery passkey link.`
      )
      this.exitCode = 1
      return
    }

    const adminRole = await Role.ensureAdminRole()
    let user = existingUser

    if (!user) {
      user = await User.create({
        email: normalizedEmail,
        fullName: this.#resolvedName ?? null,
      })
    } else if (this.#resolvedName !== undefined && this.#resolvedName !== user.fullName) {
      user.fullName = this.#resolvedName || null
      await user.save()
    }

    await user.assignRole(adminRole)

    const prefixUrl = env.get('APP_URL') || passkeyConfig.origins[0]
    const { url } = await setupLinks.issue(user, {
      expiresIn: this.expires,
      prefixUrl,
    })

    if (this.json) {
      this.logger.log(
        JSON.stringify({
          userId: user.id,
          email: user.email,
          fullName: user.fullName,
          expiresIn: this.expires,
          setupUrl: url,
        })
      )
      return
    }

    this.logger.success(`Admin account ready: ${user.email}`)
    this.logger.info(
      `Open this one-time link in your browser within ${this.expires} to register a passkey:`
    )
    this.logger.log(url)
  }
}
