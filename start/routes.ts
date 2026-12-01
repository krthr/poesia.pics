/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { controllers } from '#generated/controllers'
import { poemCreationThrottle } from '#start/limiter'
import router from '@adonisjs/core/services/router'

router.on('/').renderInertia('home', {}).as('home')
router.post('/poems', [controllers.Poems, 'store']).use(poemCreationThrottle)
router.on('/poem').renderInertia('poem', { poem: null }).as('poem.sample')
router.get('/p/:id', [controllers.Poems, 'show']).as('poem.show')

router
  .group(() => {
    router.on('/').renderInertia('home', {}).as('home')
    router.post('/poems', [controllers.Poems, 'store']).use(poemCreationThrottle)
    router.on('/poem').renderInertia('poem', { poem: null }).as('poem.sample')
    router.get('/p/:id', [controllers.Poems, 'show']).as('poem.show')
  })
  .prefix('/en')
  .as('en')

router.get('/health/live', () => ({ status: 'ok' })).as('health.live')
