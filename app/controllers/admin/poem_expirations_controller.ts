import type { HttpContext } from '@adonisjs/core/http'
import Poem from '#models/poem'

export default class PoemExpirationsController {
  async store({ params, response, session }: HttpContext) {
    // Global write: poems are anonymous public submissions moderated globally by the admin panel.
    const poem = await Poem.findOrFail(params.id)
    const expired = await poem.expire()

    if (!expired) {
      session.flash('success', `Poem ${poem.slug} is already expired.`)
      return response.redirect().back()
    }

    session.flash('success', `Poem ${poem.slug} expired immediately.`)
    return response.redirect().back()
  }
}
