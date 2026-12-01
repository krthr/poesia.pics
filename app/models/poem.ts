import { DateTime } from 'luxon'
import { column, scope } from '@adonisjs/lucid/orm'
import drive from '@adonisjs/drive/services/main'
import { PoemSchema } from '#database/schema'
import type { LocaleCode } from '#shared/locale'
import type { MoodId } from '#shared/moods'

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

  isExpired(now: DateTime = DateTime.now()): boolean {
    return this.expiredAt !== null || this.expiresAt <= now
  }

  async expire(now: DateTime = DateTime.now()): Promise<boolean> {
    if (this.expiredAt !== null) {
      return false
    }

    if (this.photoKey) {
      try {
        await drive.use().delete(this.photoKey)
      } catch {
        // Ignore missing files on disk so database tombstone still completes
      }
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
