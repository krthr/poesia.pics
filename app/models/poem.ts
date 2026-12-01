import { DateTime } from 'luxon'
import { column, scope } from '@adonisjs/lucid/orm'
import drive from '@adonisjs/drive/services/main'
import { PoemSchema } from '#database/schema'
import type { LocaleCode } from '#types/locale'
import type { MoodId } from '#types/moods'

const DEFAULT_EXPIRATION_BATCH_SIZE = 100

export default class Poem extends PoemSchema {
  @column()
  declare mood: MoodId

  @column()
  declare locale: LocaleCode

  static needsExpiration = scope((query) => {
    const nowSql = DateTime.now().toSQL({ includeOffset: false })
    if (!nowSql) {
      return
    }
    query.whereNull('expiredAt').where('expiresAt', '<=', nowSql)
  })

  static async expirePending(
    options: { batchSize?: number; signal?: AbortSignal } = {}
  ): Promise<number> {
    const batchSize = options.batchSize ?? DEFAULT_EXPIRATION_BATCH_SIZE
    let lastId = 0
    let expiredCount = 0

    while (!options.signal?.aborted) {
      const batch = await Poem.query()
        .withScopes((scopes) => scopes.needsExpiration())
        .where('id', '>', lastId)
        .orderBy('id', 'asc')
        .limit(batchSize)

      if (batch.length === 0) {
        break
      }

      for (const poem of batch) {
        if (options.signal?.aborted) {
          break
        }

        lastId = poem.id
        const didExpire = await poem.expire()
        if (didExpire) {
          expiredCount++
        }
      }
    }

    return expiredCount
  }

  isExpired(now: DateTime = DateTime.now()): boolean {
    return this.expiredAt !== null || this.expiresAt <= now
  }

  async expire(now: DateTime = DateTime.now()): Promise<boolean> {
    if (this.expiredAt !== null) {
      return false
    }

    if (this.photoKey) {
      await drive.use().delete(this.photoKey)
    }

    this.title = null
    this.body = null
    this.photoKey = null
    this.photoWidth = null
    this.photoHeight = null
    this.paletteColorA = null
    this.paletteColorB = null
    this.paletteColorC = null
    this.paletteSeed = null
    this.expiredAt = now
    await this.save()

    return true
  }
}
