import type { BrowserContext, Page } from 'playwright'
import string from '@adonisjs/core/helpers/string'
import { UserFactory } from '#database/factories/user_factory'
import Role from '#models/role'
import User from '#models/user'
import type { PermissionKey } from '#start/permissions'

export async function attachVirtualAuthenticator(
  browserContext: BrowserContext,
  page: Page,
  options: { transport?: 'internal' | 'usb' } = {}
) {
  const cdp = await browserContext.newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: options.transport ?? 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })

  return {
    authenticatorId,
    async addBackupDevice() {
      const result = await cdp.send('WebAuthn.addVirtualAuthenticator', {
        options: {
          protocol: 'ctap2',
          transport: 'usb',
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      })
      return result.authenticatorId
    },
    async detach() {
      await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId }).catch(() => {})
      await cdp.detach().catch(() => {})
    },
  }
}

export async function setupAdminUser(
  overrides: { email?: string; fullName?: string | null } = {}
): Promise<User> {
  const role = await Role.ensureAdminRole()
  const user = await UserFactory.merge({
    email: overrides.email ?? 'admin@poesia.pics',
    fullName: overrides.fullName !== undefined ? overrides.fullName : 'Admin',
  }).create()

  await user.assignRole(role)
  return user
}

export async function setupUserWithPermissions(
  permissionKeys: PermissionKey[],
  overrides: { email?: string; roleName?: string } = {}
): Promise<User> {
  const role = await Role.create({
    name: overrides.roleName ?? `role-${string.random(8)}`,
  })
  await role.syncPermissions(permissionKeys)

  const user = await UserFactory.merge({
    email: overrides.email ?? `member-${string.random(6)}@poesia.pics`,
  }).create()
  await user.assignRole(role)
  return user
}

export async function seedStoredPasskey(
  user: User,
  overrides: { name?: string; backedUp?: boolean } = {}
) {
  const credentialId = string.random(32)
  return User.passkeys.create(user, {
    credentialId,
    publicKey: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
    counter: 0,
    transports: ['internal'],
    deviceType: overrides.backedUp === false ? 'singleDevice' : 'multiDevice',
    backedUp: overrides.backedUp ?? true,
    aaguid: null,
    name: overrides.name ?? 'MacBook Touch ID',
  })
}
