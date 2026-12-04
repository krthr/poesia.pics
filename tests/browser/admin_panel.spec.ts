import { DateTime } from 'luxon'
import { freezeTime, test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import { urlFor } from '@adonisjs/core/services/url_builder'
import cache from '@adonisjs/cache/services/main'
import drive from '@adonisjs/drive/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import AdminSetup from '#commands/admin_setup'
import User from '#models/user'
import {
  attachVirtualAuthenticator,
  seedStoredPasskey,
  setupAdminUser,
  setupUserWithPermissions,
} from '#tests/helpers/admin'
import { setupActivePoem, setupExpiredPoem } from '#tests/helpers/poem_fakes'

test.group('Admin panel browser flows', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async () => {
    await cache.clear()
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('redirects guests visiting /admin to the passkey sign-in screen', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('admin.dashboard'))

    await page.assertPath(route('admin.login'))
    await page.assertVisible(
      page.getByRole('heading', { name: 'Sign in with a passkey', exact: true })
    )
    await page.assertVisible(
      page.getByRole('button', { name: 'Sign in with passkey', exact: true })
    )
  })

  test('denies users who lack admin:panel.access permission', async ({
    visit,
    route,
    browserContext,
  }) => {
    const limitedUser = await setupUserWithPermissions([])
    await browserContext.loginAs(limitedUser)

    const page = await visit(route('admin.dashboard'))
    await page.assertNotVisible(page.getByRole('heading', { name: 'Editorial desk', exact: true }))
  })

  test('omits recentPoems from GET /admin and its partial reload when user lacks admin:poem.view', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const dashboardOnlyUser = await setupUserWithPermissions(['admin:panel.access'])
    await setupActivePoem({ slug: 'secret0001', title: 'Hidden from dashboard-only user' })
    await setupExpiredPoem({ slug: 'secret0002' })

    await browserContext.loginAs(dashboardOnlyUser)

    const page = await visit(route('admin.dashboard'))
    await page.assertVisible(page.getByRole('heading', { name: 'Editorial desk', exact: true }))
    await page.assertNotVisible(page.getByText('Hidden from dashboard-only user', { exact: true }))

    const initialRes = await browserContext.request.get(route('admin.dashboard'))
    assert.equal(initialRes.status(), 200)
    const html = await initialRes.text()
    const scriptMatch = html.match(
      /<script[^>]*type="application\/json"[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>|<script[^>]*data-page="app"[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/
    )
    assert.isNotNull(scriptMatch)
    const initialPage = JSON.parse((scriptMatch![1] || scriptMatch![2]).trim()) as {
      version: string
      props: { recentPoems: unknown[] }
    }
    assert.deepEqual(initialPage.props.recentPoems, [])

    const partialRes = await browserContext.request.get(route('admin.dashboard'), {
      headers: {
        'X-Inertia': 'true',
        'X-Inertia-Version': initialPage.version,
        'X-Inertia-Partial-Component': 'admin/dashboard',
        'X-Inertia-Partial-Data': 'recentPoems',
      },
    })
    assert.equal(partialRes.status(), 200)
    const partialJson = (await partialRes.json()) as { props: { recentPoems: unknown[] } }
    assert.deepEqual(partialJson.props.recentPoems, [])
  })

  test('renders accurate overview stats, mood/locale breakdowns, and recent poems', async ({
    visit,
    route,
    browserContext,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const now = DateTime.fromISO('2026-12-03T12:00:00.000Z')
    freezeTime(now.toJSDate())

    const admin = await setupAdminUser({ email: 'owner@poesia.pics' })
    await seedStoredPasskey(admin, { name: 'MacBook Pro' })
    await seedStoredPasskey(admin, { name: 'YubiKey', backedUp: false })

    await setupActivePoem({
      slug: 'livepoem01',
      title: 'Agua en calma',
      mood: 'nostalgic',
      locale: 'es',
      createdAt: now.minus({ hours: 2 }),
      expiresAt: now.plus({ hours: 22 }),
    })
    await setupActivePoem({
      slug: 'livepoem02',
      title: 'Warm evening',
      mood: 'romantic',
      locale: 'en',
      createdAt: now.minus({ hours: 5 }),
      expiresAt: now.plus({ hours: 19 }),
    })
    const oldPoem = await setupExpiredPoem({
      slug: 'oldpoem001',
      mood: 'nostalgic',
      locale: 'es',
    })
    oldPoem.createdAt = now.minus({ hours: 48 })
    await oldPoem.save()

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.dashboard'))

    await page.assertPath(route('admin.dashboard'))
    await page.assertVisible(page.getByRole('heading', { name: 'Editorial desk', exact: true }))
    await page.assertVisible(page.getByText('owner@poesia.pics', { exact: true }))
    await page.assertVisible(page.getByText('Agua en calma', { exact: true }))

    await page.assertTextContains('[data-testid="stat-active-poems"] strong', '2')
    await page.assertTextContains('[data-testid="stat-poems-last-24h"] strong', '2')
    await page.assertTextContains('[data-testid="stat-total-poems"] strong', '3')
    await page.assertTextContains('[data-testid="stat-total-poems"]', '1 expired')
    await page.assertTextContains('[data-testid="stat-passkeys"] strong', '2')

    const nostalgicRow = page
      .getByRole('listitem')
      .filter({ has: page.getByText('Nostalgic', { exact: true }) })
    await page.assertTextContains(nostalgicRow, '2')

    const romanticRow = page
      .getByRole('listitem')
      .filter({ has: page.getByText('Romantic', { exact: true }) })
    await page.assertTextContains(romanticRow, '1')

    const sadRow = page
      .getByRole('listitem')
      .filter({ has: page.getByText('Sad', { exact: true }) })
    await page.assertTextContains(sadRow, '0')

    const spanishRow = page
      .getByRole('listitem')
      .filter({ has: page.getByText('Español', { exact: true }) })
    await page.assertTextContains(spanishRow, '2')

    const englishRow = page
      .getByRole('listitem')
      .filter({ has: page.getByText('English', { exact: true }) })
    await page.assertTextContains(englishRow, '1')
  })

  test('filters poems by status, mood, and search query, and clears search input on reset', async ({
    visit,
    route,
    browserContext,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const admin = await setupAdminUser()
    await setupActivePoem({ slug: 'active1234', title: 'Luz de verano', mood: 'hopeful' })
    await setupExpiredPoem({ slug: 'expired999', mood: 'nostalgic' })

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.poems.index'))

    await page.assertElementsCount('[data-testid="admin-poem-row"]', 2)

    await page.getByLabel('Search slug or title', { exact: true }).fill('verano')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await page.assertQueryString({ q: 'verano' })
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 1)

    await page.getByRole('link', { name: 'Reset', exact: true }).click()
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 2)

    await page.getByLabel('Mood', { exact: true }).selectOption({ label: 'Nostalgic' })
    await page.assertQueryString({ mood: 'nostalgic' })
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 1)
    await page.assertVisible(page.getByText('expired999', { exact: true }))

    await page.getByRole('link', { name: 'Reset', exact: true }).click()
    await page.getByRole('link', { name: 'Active', exact: true }).click()
    await page.assertQueryString({ status: 'active' })
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 1)
    await page.assertVisible(page.getByText('Luz de verano', { exact: true }))
  })

  test('filters poems by language on /admin/poems', async ({ visit, route, browserContext }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const admin = await setupAdminUser()
    await setupActivePoem({ slug: 'espoem0001', title: 'Cielo de invierno', locale: 'es' })
    await setupActivePoem({ slug: 'enpoem0001', title: 'Winter sky', locale: 'en' })

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.poems.index'))

    await page.assertElementsCount('[data-testid="admin-poem-row"]', 2)

    await page.getByLabel('Language', { exact: true }).selectOption('en')
    await page.assertQueryString({ locale: 'en' })
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 1)
    await page.assertVisible(page.getByText('Winter sky', { exact: true }))
    await page.assertNotVisible(page.getByText('Cielo de invierno', { exact: true }))
  })

  test('paginates poems with Next and Previous while preserving active filters', async ({
    visit,
    route,
    browserContext,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const admin = await setupAdminUser()
    const baseTime = DateTime.fromISO('2026-12-03T10:00:00.000Z')

    for (let i = 1; i <= 22; i++) {
      await setupActivePoem({
        slug: `enpage${String(i).padStart(4, '0')}`,
        title: `English poem ${i}`,
        locale: 'en',
        createdAt: baseTime.plus({ minutes: i }),
        expiresAt: baseTime.plus({ hours: 24, minutes: i }),
      })
    }

    await setupActivePoem({
      slug: 'esother001',
      title: 'Spanish poem excluded',
      locale: 'es',
      createdAt: baseTime.plus({ minutes: 30 }),
      expiresAt: baseTime.plus({ hours: 24, minutes: 30 }),
    })

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.poems.index'))

    await page.getByLabel('Language', { exact: true }).selectOption('en')
    await page.assertQueryString({ locale: 'en' })
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 20)
    await page.assertVisible(page.getByText('Page 1 of 2', { exact: true }))
    await page.assertVisible(page.getByText('English poem 22', { exact: true }))

    await page.getByRole('link', { name: 'Next', exact: true }).click()
    await page.assertQueryString({ locale: 'en', page: '2' })
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 2)
    await page.assertVisible(page.getByText('Page 2 of 2', { exact: true }))
    await page.assertVisible(page.getByText('English poem 1', { exact: true }))
    await page.assertNotVisible(page.getByText('Spanish poem excluded', { exact: true }))

    await page.getByRole('link', { name: 'Previous', exact: true }).click()
    await page.assertQueryString({ locale: 'en', page: '1' })
    await page.assertElementsCount('[data-testid="admin-poem-row"]', 20)
    await page.assertVisible(page.getByText('English poem 22', { exact: true }))
  })

  test('inspects a poem and expires it immediately', async ({ visit, route, browserContext }) => {
    using fakeDisk = drive.fake('fs')

    const admin = await setupAdminUser()
    const poem = await setupActivePoem({
      slug: 'modpoem001',
      title: 'Tarde en el muelle',
      body: 'Verso uno.\n\nVerso dos.',
    })
    const photoKey = poem.photoKey!

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.poems.show', { id: poem.id }))

    await page.assertVisible(page.getByRole('heading', { name: 'Tarde en el muelle', exact: true }))
    await page.assertVisible(page.getByText('Verso uno.', { exact: true }))

    await page.getByRole('button', { name: 'Expire now', exact: true }).click()
    await page.assertVisible(
      page.getByText('Poem modpoem001 expired immediately.', { exact: true })
    )
    fakeDisk.assertMissing(photoKey)
  })

  test('permanently deletes an active poem and removes both its photo and cached OG image from Drive', async ({
    visit,
    route,
    browserContext,
    db,
  }) => {
    using fakeDisk = drive.fake('fs')

    const admin = await setupAdminUser()
    const poem = await setupActivePoem({
      slug: 'delact0001',
      title: 'Activo para borrar',
    })
    const photoKey = poem.photoKey!
    const ogKey = poem.ogImageKey()
    await drive.use().put(ogKey, Buffer.from('cached-og-bytes'), { contentType: 'image/jpeg' })

    fakeDisk.assertExists(photoKey)
    fakeDisk.assertExists(ogKey)

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.poems.show', { id: poem.id }))

    await page.getByRole('button', { name: 'Delete poem', exact: true }).click()
    await page.getByRole('button', { name: 'Confirm permanent delete', exact: true }).click()

    await page.assertPath(route('admin.poems.index'))
    await page.assertVisible(page.getByText('Poem delact0001 deleted.', { exact: true }))
    await db.assertModelMissing(poem)
    fakeDisk.assertMissing(photoKey)
    fakeDisk.assertMissing(ogKey)
  })

  test('renames and removes passkeys while protecting the last remaining passkey', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const admin = await setupAdminUser()
    await seedStoredPasskey(admin, { name: 'MacBook Touch ID' })
    await seedStoredPasskey(admin, { name: 'YubiKey Backup', backedUp: false })

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.passkeys.index'))

    await page.assertElementsCount('[data-testid="passkey-row"]', 2)
    await page.assertVisible(page.getByText('MacBook Touch ID', { exact: true }))
    await page.assertVisible(page.getByText('YubiKey Backup', { exact: true }))

    const firstRow = page.getByTestId('passkey-row').first()
    await firstRow.getByRole('button', { name: 'Rename', exact: true }).click()
    await firstRow.getByLabel('Passkey name', { exact: true }).fill('Primary MacBook')
    await firstRow.getByRole('button', { name: 'Save', exact: true }).click()

    await page.assertVisible(page.getByText('Primary MacBook', { exact: true }))

    const secondRow = page.getByTestId('passkey-row').nth(1)
    await secondRow.getByRole('button', { name: 'Remove', exact: true }).click()
    await secondRow.getByRole('button', { name: 'Confirm remove', exact: true }).click()

    await page.assertVisible(page.getByText('Passkey removed.', { exact: true }))
    await page.assertElementsCount('[data-testid="passkey-row"]', 1)

    const remaining = await User.passkeys.all(admin)
    assert.equal(remaining.length, 1)
    assert.equal(remaining[0].name, 'Primary MacBook')

    const isDisabled = await page
      .getByTestId('passkey-row')
      .first()
      .getByRole('button', { name: 'Remove', exact: true })
      .isDisabled()
    assert.isTrue(isDisabled)
  })

  test('renders the one-time setup page for a valid signed URL and rejects a tampered URL', async ({
    visit,
    route,
  }) => {
    const command = await ace.create(AdminSetup, [
      '--email=owner@poesia.pics',
      '--name=Site Owner',
      '--json',
    ])
    await command.exec()
    command.assertSucceeded()

    const { setupUrl, userId } = JSON.parse(command.logger.getLogs()[0].message) as {
      setupUrl: string
      userId: number
    }
    const parsed = new URL(setupUrl)

    const validPage = await visit(`${parsed.pathname}${parsed.search}`)
    await validPage.assertVisible(
      validPage.getByRole('heading', { name: 'Register your passkey', exact: true })
    )
    await validPage.assertVisible(validPage.getByText('owner@poesia.pics', { exact: true }))

    const invalidPage = await visit(route('admin.setup.create', { userId }))
    await invalidPage.assertVisible(
      invalidPage.getByRole('heading', { name: 'Setup link expired', exact: true })
    )
  })

  test('completes real WebAuthn passkey enrollment, consumes the setup link, adds a backup passkey, and signs back in', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const command = await ace.create(AdminSetup, [
      '--email=owner@poesia.pics',
      '--name=Site Owner',
      '--json',
    ])
    await command.exec()
    command.assertSucceeded()

    const { setupUrl, userId } = JSON.parse(command.logger.getLogs()[0].message) as {
      setupUrl: string
      userId: number
    }
    const parsed = new URL(setupUrl)
    const localSetupUrl = `${parsed.pathname}${parsed.search}`

    const page = await visit(localSetupUrl)
    const authenticator = await attachVirtualAuthenticator(browserContext, page)

    try {
      await page.getByRole('button', { name: 'Register passkey', exact: true }).click()

      await page.assertPath(route('admin.dashboard'))
      await page.assertVisible(page.getByRole('heading', { name: 'Editorial desk', exact: true }))
      await page.assertVisible(page.getByText('owner@poesia.pics', { exact: true }))

      const admin = await User.findOrFail(userId)
      const initialPasskeys = await User.passkeys.all(admin)
      assert.equal(initialPasskeys.length, 1)

      // Consumed one-time setup link cannot be reused
      const reusedPage = await visit(localSetupUrl)
      await reusedPage.assertVisible(
        reusedPage.getByRole('heading', { name: 'Setup link expired', exact: true })
      )

      // Add a backup passkey on a second authenticator device
      await page.getByRole('link', { name: 'Passkeys', exact: true }).click()
      await page.assertPath(route('admin.passkeys.index'))
      await page.assertElementsCount('[data-testid="passkey-row"]', 1)
      await authenticator.addBackupDevice()

      await page.getByRole('button', { name: 'Add passkey', exact: true }).click()
      await page.assertElementsCount('[data-testid="passkey-row"]', 2)
      const updatedPasskeys = await User.passkeys.all(admin)
      assert.equal(updatedPasskeys.length, 2)

      // Sign out and sign back in with the registered passkey
      await page.getByRole('button', { name: 'Sign out', exact: true }).click()
      await page.assertPath(route('admin.login'))

      await page.getByRole('button', { name: 'Sign in with passkey', exact: true }).click()
      await page.assertPath(route('admin.dashboard'))
      await page.assertVisible(page.getByRole('heading', { name: 'Editorial desk', exact: true }))
    } finally {
      await authenticator.detach()
    }
  })

  test('signs out, clears Inertia history, and prevents Back from restoring private passkeys page', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await setupAdminUser({ email: 'owner@poesia.pics' })
    await seedStoredPasskey(admin, { name: 'Private Work MacBook' })
    await browserContext.loginAs(admin)

    const page = await visit(route('admin.passkeys.index'))
    await page.assertVisible(page.getByText('Private Work MacBook', { exact: true }))

    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.assertPath(route('admin.login'))
    await page.assertVisible(page.getByText('Signed out.', { exact: true }))

    await page.goBack()
    await page.assertPath(route('admin.login'))
    await page.assertNotVisible(page.getByText('Private Work MacBook', { exact: true }))
    await page.assertNotVisible(page.getByText('owner@poesia.pics', { exact: true }))
  })

  test('hides moderation buttons and enforces 403 on write routes for a read-only viewer role', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const viewer = await setupUserWithPermissions(['admin:panel.access', 'admin:poem.view'])
    const poem = await setupActivePoem({ slug: 'viewonly01', title: 'Solo lectura' })

    await browserContext.loginAs(viewer)

    const showPage = await visit(route('admin.poems.show', { id: poem.id }))
    await showPage.assertVisible(
      showPage.getByRole('heading', { name: 'Solo lectura', exact: true })
    )
    await showPage.assertNotVisible(
      showPage.getByRole('button', { name: 'Expire now', exact: true })
    )
    await showPage.assertNotVisible(
      showPage.getByRole('button', { name: 'Delete poem', exact: true })
    )

    const cookies = await browserContext.cookies()
    const xsrfCookie = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')
    assert.isDefined(xsrfCookie)
    const headers = {
      'Accept': 'application/json',
      'X-XSRF-TOKEN': decodeURIComponent(xsrfCookie!.value),
    }

    const expireRes = await browserContext.request.post(
      urlFor('admin.poem_expirations.store', { id: poem.id }),
      { headers }
    )
    assert.equal(expireRes.status(), 403)

    const deleteRes = await browserContext.request.delete(
      urlFor('admin.poems.destroy', { id: poem.id }),
      { headers }
    )
    assert.equal(deleteRes.status(), 403)

    await poem.refresh()
    assert.isNull(poem.expiredAt)

    const passkeysPage = await visit(route('admin.passkeys.index'))
    await passkeysPage.assertNotVisible(
      passkeysPage.getByRole('heading', { name: 'Passkeys', exact: true })
    )
  })

  test('issues a passkey registration challenge for an authenticated admin', async ({
    visit,
    route,
    browserContext,
    assert,
    db,
  }) => {
    const admin = await setupAdminUser({ email: 'owner@poesia.pics' })
    await browserContext.loginAs(admin)

    await visit(route('admin.passkeys.index'))

    const cookies = await browserContext.cookies()
    const xsrfCookie = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')
    assert.isDefined(xsrfCookie)

    const res = await browserContext.request.post(
      urlFor('admin.passkey_registration_challenges.store'),
      {
        headers: {
          'Accept': 'application/json',
          'X-XSRF-TOKEN': decodeURIComponent(xsrfCookie!.value),
        },
      }
    )

    assert.equal(res.status(), 200)
    const options = (await res.json()) as { challenge?: string; user?: { name?: string } }
    assert.isString(options.challenge)
    assert.equal(options.user?.name, 'owner@poesia.pics')
    await db.assertCount('passkey_challenges', 1)
  })
})
