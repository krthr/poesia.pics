import type { HttpContext } from '@adonisjs/core/http'

export default class PoemsController {
  home({ inertia }: HttpContext) {
    return inertia.render('home', {})
  }

  sample({ inertia }: HttpContext) {
    return inertia.render('poem', { poemId: 'k3v9' })
  }

  show({ inertia, params }: HttpContext) {
    return inertia.render('poem', { poemId: String(params.id || 'k3v9') })
  }
}
