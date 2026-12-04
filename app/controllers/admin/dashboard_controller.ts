import { DateTime } from 'luxon'
import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import Poem from '#models/poem'
import User from '#models/user'
import { MOODS } from '#shared/moods'
import { permissions } from '#start/permissions'
import PoemTransformer from '#transformers/poem_transformer'

export default class DashboardController {
  async handle({ auth, i18n, inertia }: HttpContext) {
    inertia.encryptHistory()

    const user = auth.getUserOrFail()
    const now = DateTime.now()
    const nowSql = now.toSQL({ includeOffset: false })!
    const last24hSql = now.minus({ hours: 24 }).toSQL({ includeOffset: false })!

    return inertia.render('admin/dashboard', {
      stats: async () => {
        // Global read: poems are anonymous public submissions moderated globally by the admin panel.
        const [totalRow, activeRow, last24hRow, moodRows, localeRows, passkeys] = await Promise.all(
          [
            db.from('poems').count('* as total').first(),
            db
              .from('poems')
              .whereNull('expired_at')
              .where('expires_at', '>', nowSql)
              .count('* as total')
              .first(),
            db.from('poems').where('created_at', '>=', last24hSql).count('* as total').first(),
            db.from('poems').select('mood').count('* as total').groupBy('mood'),
            db.from('poems').select('locale').count('* as total').groupBy('locale'),
            User.passkeys.all(user),
          ]
        )

        const totalPoems = Number(totalRow?.total ?? 0)
        const activePoems = Number(activeRow?.total ?? 0)
        const expiredPoems = Math.max(0, totalPoems - activePoems)
        const poemsLast24h = Number(last24hRow?.total ?? 0)

        const moodCounts = new Map<string, number>()
        for (const row of moodRows) {
          moodCounts.set(String(row.mood), Number(row.total ?? 0))
        }

        const localeCounts = new Map<string, number>()
        for (const row of localeRows) {
          localeCounts.set(String(row.locale), Number(row.total ?? 0))
        }

        return {
          totalPoems,
          activePoems,
          expiredPoems,
          poemsLast24h,
          passkeysCount: passkeys.length,
          moodBreakdown: MOODS.map((mood) => ({
            id: mood.id,
            label: i18n.t(`moods.${mood.id}.label`),
            count: moodCounts.get(mood.id) ?? 0,
          })),
          localeBreakdown: [
            { code: 'es' as const, label: 'Español', count: localeCounts.get('es') ?? 0 },
            { code: 'en' as const, label: 'English', count: localeCounts.get('en') ?? 0 },
          ],
        }
      },
      recentPoems: async () => {
        const access = await permissions.createAccessFor(user)
        if (access.denies('admin:poem.view')) {
          return []
        }

        // Global read: poems are anonymous public submissions moderated globally by the admin panel.
        const poems = await Poem.query()
          .orderBy('created_at', 'desc')
          .orderBy('id', 'desc')
          .limit(6)
        return PoemTransformer.transform(poems).useVariant('forAdminList')
      },
    })
  }
}
