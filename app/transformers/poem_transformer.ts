import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import drive from '@adonisjs/drive/services/main'
import type Poem from '#models/poem'
import { MOODS_BY_ID } from '#shared/moods'
import { PhotoPalette } from '#shared/photo_palette'

const LIFESPAN_MS = 24 * 60 * 60 * 1000

export default class PoemTransformer extends BaseTransformer<Poem> {
  @inject()
  async toObject({ i18n }: HttpContext) {
    const poem = this.resource
    const createdAt = poem.createdAt
    const expiresAt = poem.expiresAt

    const basePalette =
      poem.paletteColorA && poem.paletteColorB && poem.paletteColorC && poem.paletteSeed !== null
        ? PhotoPalette.fromHex(
            poem.paletteColorA,
            poem.paletteColorB,
            poem.paletteColorC,
            poem.paletteSeed
          )
        : PhotoPalette.default()

    const palette = basePalette.forMood(poem.mood).toData()
    const photoUrl = poem.photoKey ? await drive.use().getUrl(poem.photoKey) : null
    const stanzas = (poem.body ?? '')
      .split(/\n{2,}/)
      .map((stanza) => stanza.trim())
      .filter(Boolean)

    const monthLong = i18n.formatDate(createdAt, { month: 'long' })
    const monthShort = i18n.formatDate(createdAt, { month: 'short' }).replace(/\.$/, '')
    const timeStr = i18n.formatTime(createdAt, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    const expiresTimeStr = i18n.formatTime(expiresAt, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })

    const remainingMs = Math.max(0, expiresAt.toMillis() - DateTime.now().toMillis())
    const totalMinutes = Math.floor(remainingMs / 60_000)
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    const remainingRatio = Math.max(0, Math.min(1, remainingMs / LIFESPAN_MS))

    const title = poem.title ?? ''
    const moodId = poem.mood in MOODS_BY_ID ? poem.mood : 'nostalgic'
    const moodLabel = i18n.t(`moods.${moodId}.label`)
    const metaDescription = i18n.t('poem.metaDescription', {
      title,
      moodId,
      mood: moodLabel.toLocaleLowerCase(i18n.locale),
    })

    return {
      ...this.pick(poem, ['slug', 'mood', 'locale', 'photoWidth', 'photoHeight']),
      title,
      metaDescription,
      stanzas,
      photoUrl,
      palette,
      createdAt: {
        raw: createdAt.toISO() ?? '',
        formattedDesktop: i18n.t('poem.writtenDesktop', {
          day: createdAt.day,
          month: monthLong,
          year: createdAt.year,
          time: timeStr,
        }),
        formattedMobile: i18n.t('poem.writtenMobile', {
          day: createdAt.day,
          month: monthShort,
          time: timeStr,
        }),
      },
      expiresAt: {
        raw: expiresAt.toISO() ?? '',
        countdown: i18n.t('poem.countdown', { hours, minutes }),
        formattedDetail: i18n.t('poem.expiresDetail', {
          time: expiresTimeStr,
          count: expiresAt.hour === 1 ? 1 : 2,
        }),
        remainingRatio,
      },
    }
  }
}
