import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import cache from '@adonisjs/cache/services/main'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import AdminSetup from '#commands/admin_setup'
import { fetchCsrfContext } from '#tests/helpers/poem_fakes'

test.group('Admin auth and passkey endpoints', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async () => {
    await cache.clear()
    ace.ui.switchMode('raw')
    return async () => {
      ace.ui.switchMode('normal')
      await limiter.clear(['memory'])
    }
  })

  test('redirects guests from {$self} to /admin/login')
    .with(['/admin', '/admin/poems', '/admin/passkeys'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`, { redirect: 'manual' })

      assert.equal(res.status, 302)
      assert.equal(res.headers.get('location'), '/admin/login')
    })

  test('issues a WebAuthn login challenge and stores it in passkey_challenges', async ({
    assert,
    db,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/admin/login')

    const res = await fetch(`${baseUrl}/admin/login/passkey/challenge`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
      },
    })

    assert.equal(res.status, 200)
    const options = (await res.json()) as { challenge?: string; rpId?: string }
    assert.isString(options.challenge)
    assert.isString(options.rpId)

    await db.assertCount('passkey_challenges', 1)
  })

  test('throttles repeated login challenge requests from the same IP', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/admin/login')

    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${baseUrl}/admin/login/passkey/challenge`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Cookie': cookieHeader,
          'X-XSRF-TOKEN': xsrfToken,
          'X-Forwarded-For': '198.51.100.12',
        },
      })
      assert.equal(res.status, 200)
    }

    const blocked = await fetch(`${baseUrl}/admin/login/passkey/challenge`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
        'X-Forwarded-For': '198.51.100.12',
      },
      redirect: 'manual',
    })
    assert.equal(blocked.status, 302)
  })

  test('issues a registration challenge for a valid signed setup link and rejects tampered signatures', async ({
    assert,
    db,
  }) => {
    const command = await ace.create(AdminSetup, ['--email=owner@poesia.pics', '--json'])
    await command.exec()
    command.assertSucceeded()

    const { setupUrl, userId } = JSON.parse(command.logger.getLogs()[0].message) as {
      setupUrl: string
      userId: number
    }
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const parsedSetup = new URL(setupUrl)
    const localSetupPath = `${parsedSetup.pathname}${parsedSetup.search}`

    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, localSetupPath)

    const htmlRes = await fetch(`${baseUrl}${localSetupPath}`, {
      headers: { Cookie: cookieHeader },
    })
    assert.equal(htmlRes.status, 200)
    const html = await htmlRes.text()
    const scriptMatch = html.match(
      /<script[^>]*type="application\/json"[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>|<script[^>]*data-page="app"[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/
    )
    assert.isNotNull(scriptMatch)
    const pageJson = JSON.parse((scriptMatch![1] || scriptMatch![2]).trim()) as {
      props: { valid: boolean; challengeUrl: string | null }
    }
    assert.isTrue(pageJson.props.valid)
    assert.isString(pageJson.props.challengeUrl)
    const challengeUrl = pageJson.props.challengeUrl!

    const validChallenge = await fetch(`${baseUrl}${challengeUrl}`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
      },
    })
    assert.equal(validChallenge.status, 200)
    const options = (await validChallenge.json()) as {
      challenge?: string
      user?: { name?: string }
    }
    assert.isString(options.challenge)
    assert.equal(options.user?.name, 'owner@poesia.pics')
    await db.assertCount('passkey_challenges', 1)

    const tampered = await fetch(`${baseUrl}/admin/setup/${userId}/challenge?token=fake`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
      },
    })
    assert.equal(tampered.status, 400)
  })
})
