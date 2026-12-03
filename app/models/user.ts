import { compose } from '@adonisjs/core/helpers'
import { withRoles } from '@adonisplus/permissions'
import { DbPasskeysProvider, withPasskeyManagement } from '@adonisplus/persona/passkeys'
import type { PasskeyUserDetails } from '@adonisplus/persona/passkeys/types'
import passkeyConfig from '#config/passkeys'
import { UserSchema } from '#database/schema'
import Role from '#models/role'

export default class User extends compose(
  UserSchema,
  withRoles({
    roleModel: () => Role,
    pivotTable: 'user_roles',
  }),
  withPasskeyManagement(passkeyConfig)
) {
  static passkeys = DbPasskeysProvider.forModel(User)

  getPasskeyUserDetails(): PasskeyUserDetails {
    return {
      name: this.email,
      displayName: this.fullName || this.email,
    }
  }
}
