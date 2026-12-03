import { compose } from '@adonisjs/core/helpers'
import { withPermissions } from '@adonisplus/permissions'
import { RoleSchema } from '#database/schema'
import { permissions } from '#start/permissions'

export const ADMIN_ROLE_NAME = 'admin'

export default class Role extends compose(RoleSchema, withPermissions()) {
  static async ensureAdminRole(): Promise<Role> {
    const role = await Role.firstOrCreate({ name: ADMIN_ROLE_NAME }, { name: ADMIN_ROLE_NAME })

    await role.syncPermissions([
      permissions.getKey('admin:panel.access'),
      permissions.getKey('admin:poem.view'),
      permissions.getKey('admin:poem.expire'),
      permissions.getKey('admin:poem.delete'),
      permissions.getKey('admin:passkey.manage'),
    ])

    return role
  }
}
