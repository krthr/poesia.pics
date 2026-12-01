import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import Poem from '#models/poem'

export default class ExpirePoems extends BaseCommand {
  static commandName = 'poems:expire'
  static description = 'Delete photos and wipe content of poems past their 24-hour lifespan'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Print the result as JSON' })
  declare json?: boolean

  async run() {
    const expiredPoems = await Poem.query().withScopes((scopes) => scopes.needsExpiration())

    let expiredCount = 0
    for (const poem of expiredPoems) {
      const didExpire = await poem.expire()
      if (didExpire) {
        expiredCount++
      }
    }

    if (this.json) {
      this.logger.log(JSON.stringify({ expiredCount }))
      return
    }

    this.logger.success(`Expired ${expiredCount} poems`)
  }
}
