import { DateTime } from 'luxon'
import type { HttpContext } from '@adonisjs/core/http'
import Poem from '#models/poem'
import { MOODS_BY_ID } from '#shared/moods'
import PoemTransformer from '#transformers/poem_transformer'

const VALID_STATUSES = new Set(['active', 'expired'])
const VALID_LOCALES = new Set(['es', 'en'])

export default class PoemsController {
  async index({ inertia, request }: HttpContext) {
    inertia.encryptHistory()

    const rawStatus = String(request.input('status', '')).trim()
    const rawMood = String(request.input('mood', '')).trim()
    const rawLocale = String(request.input('locale', '')).trim()
    const search = String(request.input('q', '')).trim()

    const status = VALID_STATUSES.has(rawStatus) ? (rawStatus as 'active' | 'expired') : null
    const mood = rawMood in MOODS_BY_ID ? rawMood : null
    const locale = VALID_LOCALES.has(rawLocale) ? (rawLocale as 'es' | 'en') : null

    return inertia.render('admin/poems/index', {
      poems: async () => {
        const page = Math.max(1, Number(request.input('page', 1)) || 1)
        const perPage = Math.min(Math.max(1, Number(request.input('perPage', 20)) || 20), 100)
        const nowSql = DateTime.now().toSQL({ includeOffset: false })!

        // Global read: poems are anonymous public submissions moderated globally by the admin panel.
        const paginated = await Poem.query()
          .if(status === 'active', (query) => {
            query.whereNull('expiredAt').where('expiresAt', '>', nowSql)
          })
          .if(status === 'expired', (query) => {
            query.where((subQuery) => {
              subQuery.whereNotNull('expiredAt').orWhere('expiresAt', '<=', nowSql)
            })
          })
          .if(mood, (query) => query.where('mood', mood!))
          .if(locale, (query) => query.where('locale', locale!))
          .if(search, (query) => {
            const pattern = `%${search}%`
            query.where((subQuery) => {
              subQuery.where('slug', 'like', pattern).orWhere('title', 'like', pattern)
            })
          })
          .orderBy('created_at', 'desc')
          .orderBy('id', 'desc')
          .paginate(page, perPage)

        return PoemTransformer.paginate(paginated.all(), paginated.getMeta()).useVariant(
          'forAdminList'
        )
      },
      filters: {
        status,
        mood,
        locale,
        q: search || null,
      },
    })
  }

  show({ inertia, params }: HttpContext) {
    inertia.encryptHistory()

    return inertia.render('admin/poems/show', {
      poem: async () => {
        // Global read: poems are anonymous public submissions moderated globally by the admin panel.
        const poem = await Poem.findOrFail(params.id)
        return PoemTransformer.transform(poem).useVariant('forAdminDetail')
      },
    })
  }

  async destroy({ params, response, session }: HttpContext) {
    // Global write: poems are anonymous public submissions moderated globally by the admin panel.
    const poem = await Poem.findOrFail(params.id)
    await poem.deleteWithAssets()

    session.flash('success', `Poem ${poem.slug} deleted.`)
    return response.redirect().toRoute('admin.poems.index')
  }
}
