# Code style

## Contents

Read when writing or changing any code in the app.

- Use early returns (guard clauses)

## Recommended Defaults

- Use early returns (guard clauses). Check each condition that stops the work at the top of the function, and return or throw there. The main logic then stays at the top level of the function.

## Avoid By Default

- Do not wrap the main logic of a function in an `if`, such as `if (invitation) { … }` or `if (!existing) { … }`. Use an early return, such as `if (!invitation) { return }` or `if (existing) { return }`.

## Recipes

### Use an early return

```ts title="app/models/invitation.ts"
import { DateTime } from 'luxon'
import { hasOne } from '@adonisjs/lucid/orm'
import type { HasOne } from '@adonisjs/lucid/types/relations'
import type User from '#models/user'
import Membership from '#models/membership'
import { InvitationSchema } from '#database/schema'

export default class Invitation extends InvitationSchema {
  @hasOne(() => Membership)
  declare membership: HasOne<typeof Membership>

  async accept(this: Invitation, user: User) {
    if (this.acceptedAt) {
      return
    }

    await this.related('membership').create({ userId: user.id, role: this.role })
    this.acceptedAt = DateTime.now()
    await this.save()
  }
}
```
