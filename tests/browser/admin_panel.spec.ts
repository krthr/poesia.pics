import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import { urlFor } from '@adonisjs/core/services/url_builder'
import cache from '@adonisjs/cache/services/main'
import drive from '@adonisjs/drive/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import AdminSetup from '#commands/admin_setup'
import User from '#models/user'
import { seedStoredPasskey, setupAdminUser, setupUserWithPermissions } from '#tests/helpers/admin'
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

  test('renders overview stats and recent poems for an authorized admin', async ({
    visit,
    route,
    browserContext,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const admin = await setupAdminUser({ email: 'owner@poesia.pics' })
    await seedStoredPasskey(admin, { name: 'MacBook Pro' })
    await setupActivePoem({ slug: 'livepoem01', title: 'Agua en calma', mood: 'nostalgic' })
    await setupExpiredPoem({ slug: 'oldpoem001' })

    await browserContext.loginAs(admin)
    const page = await visit(route('admin.dashboard'))

    await page.assertPath(route('admin.dashboard'))
    await page.assertVisible(page.getByRole('heading', { name: 'Editorial desk', exact: true }))
    await page.assertVisible(page.getByText('Agua en calma', { exact: true }))
    await page.assertVisible(page.getByText('owner@poesia.pics', { exact: true }))
  })

  test('filters poems by status and search query, and clears search input on reset', async ({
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

  test('inspects a poem, expires it immediately, and deletes it permanently', async ({
    visit,
    route,
    browserContext,
    db,
  }) => {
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

    await page.getByRole('button', { name: 'Delete poem', exact: true }).click()
    await page.getByRole('button', { name: 'Confirm permanent delete', exact: true }).click()

    await page.assertPath(route('admin.poems.index'))
    await page.assertVisible(page.getByText('Poem modpoem001 deleted.', { exact: true }))
    await db.assertModelMissing(poem)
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

  test('signs out an authenticated admin and returns to /admin/login', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await setupAdminUser()
    await browserContext.loginAs(admin)

    const page = await visit(route('admin.dashboard'))
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()

    await page.assertPath(route('admin.login'))
    await page.assertVisible(page.getByText('Signed out.', { exact: true }))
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
