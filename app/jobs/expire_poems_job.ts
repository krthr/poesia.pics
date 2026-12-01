import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import Poem from '#models/poem'

export default class ExpirePoemsJob extends Job<Record<string, never>> {
  static options: JobOptions = {
    queue: 'default',
    maxRetries: 3,
  }

  async execute() {
    const expiredPoems = await Poem.query().withScopes((scopes) => scopes.needsExpiration())

    let expiredCount = 0
    for (const poem of expiredPoems) {
      if (this.signal?.aborted) {
        break
      }

      const didExpire = await poem.expire()
      if (didExpire) {
        expiredCount++
      }
    }

    if (expiredCount > 0) {
      logger.info({ expiredCount }, 'Expired poems and deleted photos')
    }
  }

  async failed(error: Error) {
    logger.error({ err: error }, 'ExpirePoemsJob failed')
  }
}
