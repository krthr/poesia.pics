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

router
  .group(() => {
    router
      .group(() => {
        router.get('/login', [controllers.admin.Sessions, 'create']).as('login')
        router
          .post('/login/passkey/challenge', [controllers.admin.PasskeyLoginChallenges, 'store'])
          .as('passkey_login_challenges.store')
        router.post('/login/passkey', [controllers.admin.Sessions, 'store']).as('sessions.store')
      })
      .use(middleware.guest())

    router
      .get('/setup/:userId', [controllers.admin.PasskeySetups, 'create'])
      .where('userId', router.matchers.number())
      .as('setup.create')
    router
      .post('/setup/:userId/challenge', [controllers.admin.PasskeySetupChallenges, 'store'])
      .where('userId', router.matchers.number())
      .as('setup.challenges.store')
    router
      .post('/setup/:userId/passkeys', [controllers.admin.PasskeySetups, 'store'])
      .where('userId', router.matchers.number())
      .as('setup.store')

    router
      .group(() => {
        router.delete('/session', [controllers.admin.Sessions, 'destroy']).as('sessions.destroy')

        router
          .get('/', [controllers.admin.Dashboard, 'handle'])
          .use(middleware.authorize('admin:panel.access'))
          .as('dashboard')

        router
          .get('/poems', [controllers.admin.Poems, 'index'])
          .use(middleware.authorize('admin:poem.view'))
          .as('poems.index')
        router
          .get('/poems/:id', [controllers.admin.Poems, 'show'])
          .where('id', router.matchers.number())
          .use(middleware.authorize('admin:poem.view'))
          .as('poems.show')
        router
          .post('/poems/:id/expiration', [controllers.admin.PoemExpirations, 'store'])
          .where('id', router.matchers.number())
          .use(middleware.authorize('admin:poem.expire'))
          .as('poem_expirations.store')
        router
          .delete('/poems/:id', [controllers.admin.Poems, 'destroy'])
          .where('id', router.matchers.number())
          .use(middleware.authorize('admin:poem.delete'))
          .as('poems.destroy')

        router
          .get('/passkeys', [controllers.admin.Passkeys, 'index'])
          .use(middleware.authorize('admin:passkey.manage'))
          .as('passkeys.index')
        router
          .post('/passkeys/challenge', [controllers.admin.PasskeyRegistrationChallenges, 'store'])
          .use(middleware.authorize('admin:passkey.manage'))
          .as('passkey_registration_challenges.store')
        router
          .post('/passkeys', [controllers.admin.Passkeys, 'store'])
          .use(middleware.authorize('admin:passkey.manage'))
          .as('passkeys.store')
        router
          .put('/passkeys/:id', [controllers.admin.Passkeys, 'update'])
          .where('id', router.matchers.number())
          .use(middleware.authorize('admin:passkey.manage'))
          .as('passkeys.update')
        router
          .delete('/passkeys/:id', [controllers.admin.Passkeys, 'destroy'])
          .where('id', router.matchers.number())
          .use(middleware.authorize('admin:passkey.manage'))
          .as('passkeys.destroy')
      })
      .use(middleware.auth())
  })
  .prefix('/admin')
  .as('admin')
  .use([middleware.session(), middleware.bodyparser(), middleware.shield()])

router.get('/p/:id/og.jpg', [controllers.PoemOgImages, 'show'])
router.get('/health/live', () => ({ status: 'ok' })).as('health.live')
