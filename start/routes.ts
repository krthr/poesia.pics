/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'

router.get('/', [controllers.Poems, 'home']).as('home')
router.get('/poem', [controllers.Poems, 'sample']).as('poem.sample')
router.get('/p/:id', [controllers.Poems, 'show']).as('poem.show')

router.get('/en', [controllers.Poems, 'home']).as('en.home')
router.get('/en/poem', [controllers.Poems, 'sample']).as('en.poem.sample')
router.get('/en/p/:id', [controllers.Poems, 'show']).as('en.poem.show')

router
  .group(() => {
    router.get('signup', [controllers.NewAccount, 'create'])
    router.post('signup', [controllers.NewAccount, 'store'])

    router.get('login', [controllers.Session, 'create'])
    router.post('login', [controllers.Session, 'store'])
  })
  .use(middleware.guest())

router
  .group(() => {
    router.on('/dashboard').renderInertia('dashboard', {}).as('dashboard')
    router.post('logout', [controllers.Session, 'destroy'])
  })
  .use(middleware.auth())

router.get('/health/live', [controllers.HealthChecks, 'live'])
router.get('/health/ready', [controllers.HealthChecks, 'ready'])
