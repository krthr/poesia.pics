import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { urlFor } from '@adonisjs/core/services/url_builder'
import drive from '@adonisjs/drive/services/main'
import type Poem from '#models/poem'
import { Locale } from '#shared/locale'
import { MOODS_BY_ID } from '#shared/moods'
import env from '#start/env'

const LIFESPAN_MS = 24 * 60 * 60 * 1000

export default class PoemTransformer extends BaseTransformer<Poem> {
  @inject()
  async toObject({ i18n, request }: HttpContext) {
    const poem = this.resource
    const createdAt = poem.createdAt
    const expiresAt = poem.expiresAt

    const palette = poem.moodPalette()
    const photoUrl = poem.photoKey ? await drive.use().getUrl(poem.photoKey) : null
    const siteBaseUrl = Locale.baseUrl({
      host: request.hostname(),
      appUrl: env.get('APP_URL'),
    })
    const ogImageUrl = `${siteBaseUrl}/p/${encodeURIComponent(poem.slug)}/og.jpg`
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
      ogImageUrl,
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

  @inject()
  forAdminList({ i18n }: HttpContext) {
    const poem = this.resource
    const now = DateTime.now()
    const isExpired = poem.isExpired(now)
    const moodId = poem.mood in MOODS_BY_ID ? poem.mood : 'nostalgic'
    const moodLabel = i18n.t(`moods.${moodId}.label`)

    return {
      ...this.pick(poem, ['id', 'slug', 'mood', 'locale', 'model']),
      title: poem.title,
      moodLabel,
      status: isExpired ? ('expired' as const) : ('active' as const),
      hasPhoto: Boolean(poem.photoKey),
      createdAt: {
        raw: poem.createdAt.toISO() ?? '',
        formatted: i18n.formatDate(poem.createdAt, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      },
      expiresAt: {
        raw: poem.expiresAt.toISO() ?? '',
        formatted: i18n.formatDate(poem.expiresAt, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      },
      expiredAt: poem.expiredAt
        ? {
            raw: poem.expiredAt.toISO() ?? '',
            formatted: i18n.formatDate(poem.expiredAt, {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          }
        : null,
    }
  }

  @inject()
  async forAdminDetail(ctx: HttpContext) {
    const poem = this.resource
    const base = this.forAdminList(ctx)
    const photoUrl = poem.photoKey ? await drive.use().getUrl(poem.photoKey) : null
    const stanzas = (poem.body ?? '')
      .split(/\n{2,}/)
      .map((stanza) => stanza.trim())
      .filter(Boolean)

    return {
      ...base,
      body: poem.body,
      stanzas,
      photoUrl,
      photoWidth: poem.photoWidth,
      photoHeight: poem.photoHeight,
      palette: poem.moodPalette(),
      publicPath: urlFor(poem.locale === 'en' ? 'en.poem.show' : 'poem.show', { id: poem.slug }),
    }
  }
}
