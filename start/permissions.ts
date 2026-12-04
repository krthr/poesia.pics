import { definePermissions, prefix } from '@adonisplus/permissions'

export const permissions = definePermissions(
  prefix('admin', {
    panel: {
      access: 'Access the admin dashboard and overview metrics',
    },
    poem: {
      view: 'List and inspect poems in the admin panel',
      expire: 'Expire active poems immediately',
      delete: 'Permanently delete poem records and stored images',
    },
    passkey: {
      manage: 'Register, rename, and remove admin passkeys',
    },
  })
)

export type { PermissionKey } from '#types/permissions'
