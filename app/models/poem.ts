import { DateTime } from 'luxon'
import { column, scope } from '@adonisjs/lucid/orm'
import drive from '@adonisjs/drive/services/main'
import { PoemSchema } from '#database/schema'
import { PhotoPalette } from '#shared/photo_palette'
import type { LocaleCode } from '#types/locale'
import type { MoodId } from '#types/moods'
import type { PhotoPaletteData } from '#types/photo_palette'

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

      const expiredIds: number[] = []
      try {
        for (const poem of batch) {
          if (options.signal?.aborted) {
            break
          }

          lastId = poem.id
          if (poem.photoKey) {
            await drive.use().delete(poem.photoKey)
          }
          await drive.use().delete(poem.ogImageKey())
          expiredIds.push(poem.id)
        }
      } finally {
        if (expiredIds.length > 0) {
          const nowSql = DateTime.now().toSQL({ includeOffset: false })
          const updated = await Poem.query()
            .whereIn('id', expiredIds)
            .whereNull('expired_at')
            .update({
              title: null,
              body: null,
              photo_key: null,
              photo_width: null,
              photo_height: null,
              palette_color_a: null,
              palette_color_b: null,
              palette_color_c: null,
              palette_seed: null,
              expired_at: nowSql,
              updated_at: nowSql,
            })
          expiredCount += Number(updated[0] ?? expiredIds.length)
        }
      }
    }

    return expiredCount
  }

  isExpired(now: DateTime = DateTime.now()): boolean {
    return this.expiredAt !== null || this.expiresAt <= now
  }

  ogImageKey(): string {
    return `poems/${this.slug}-og.jpg`
  }

  moodPalette(): PhotoPaletteData {
    const basePalette =
      this.paletteColorA && this.paletteColorB && this.paletteColorC && this.paletteSeed !== null
        ? PhotoPalette.fromHex(
            this.paletteColorA,
            this.paletteColorB,
            this.paletteColorC,
            this.paletteSeed
          )
        : PhotoPalette.default()

    return basePalette.forMood(this.mood).toData()
  }

  async expire(now: DateTime = DateTime.now()): Promise<boolean> {
    if (this.expiredAt !== null) {
      return false
    }

    if (this.photoKey) {
      await drive.use().delete(this.photoKey)
    }
    await drive.use().delete(this.ogImageKey())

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

  async deleteWithAssets(): Promise<void> {
    if (this.photoKey) {
      await drive.use().delete(this.photoKey)
    }
    await drive.use().delete(this.ogImageKey())
    await this.delete()
  }
}
