/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { controllers } from '#generated/controllers'
import { middleware } from '#start/kernel'
import { poemCreationThrottle } from '#start/limiter'
import router from '@adonisjs/core/services/router'

router
  .group(() => {
    router.on('/').renderInertia('home', {}).as('home')
    router.on('/acerca').renderInertia('about', {}).as('about')
    router.on('/privacidad').renderInertia('privacy', {}).as('privacy')
    router
      .post('/poems', [controllers.Poems, 'store'])
      .use([poemCreationThrottle, middleware.bodyparser()])
    router.get('/p/:id', [controllers.Poems, 'show']).as('poem.show')

    router
      .group(() => {
        router.on('/').renderInertia('home', {}).as('home')
        router.on('/about').renderInertia('about', {}).as('about')
        router.on('/privacy').renderInertia('privacy', {}).as('privacy')
        router
          .post('/poems', [controllers.Poems, 'store'])
          .use([poemCreationThrottle, middleware.bodyparser()])
        router.get('/p/:id', [controllers.Poems, 'show']).as('poem.show')
      })
      .prefix('/en')
      .as('en')
  })
  .use([middleware.session(), middleware.shield()])

router.get('/p/:id/og.jpg', [controllers.PoemOgImages, 'show'])
router.get('/health/live', () => ({ status: 'ok' })).as('health.live')
