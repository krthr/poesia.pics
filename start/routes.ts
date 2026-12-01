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

router.get('/', [controllers.Poems, 'home']).as('home')
router.post('/poems', [controllers.Poems, 'store']).as('poems.store').use(poemCreationThrottle)
router.get('/poem', [controllers.Poems, 'sample']).as('poem.sample')
router.get('/p/:id', [controllers.Poems, 'show']).as('poem.show')

router.get('/en', [controllers.Poems, 'home']).as('en.home')
router
  .post('/en/poems', [controllers.Poems, 'store'])
  .as('en.poems.store')
  .use(poemCreationThrottle)
router.get('/en/poem', [controllers.Poems, 'sample']).as('en.poem.sample')
router.get('/en/p/:id', [controllers.Poems, 'show']).as('en.poem.show')

router.get('/health/live', [controllers.HealthChecks, 'live'])
router.get('/health/ready', [controllers.HealthChecks, 'ready'])
