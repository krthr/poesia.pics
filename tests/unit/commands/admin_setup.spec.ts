import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import cache from '@adonisjs/cache/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import AdminSetup from '#commands/admin_setup'
import Role from '#models/role'
import User from '#models/user'
import { permissions } from '#start/permissions'

test.group('Command admin:setup', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async () => {
    await cache.clear()
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('creates the admin account, syncs admin permissions, and outputs a signed setup URL as JSON', async ({
    assert,
  }) => {
    const command = await ace.create(AdminSetup, [
      '--email=owner@poesia.pics',
      '--name=Poesia Owner',
      '--json',
    ])

    await command.exec()
    command.assertSucceeded()

    const payload = JSON.parse(command.logger.getLogs()[0].message) as {
      userId: number
      email: string
      fullName: string | null
      expiresIn: string
      setupUrl: string
    }

    assert.equal(payload.email, 'owner@poesia.pics')
    assert.equal(payload.fullName, 'Poesia Owner')
    assert.include(payload.setupUrl, `/admin/setup/${payload.userId}?`)
    assert.include(payload.setupUrl, 'token=')
    assert.include(payload.setupUrl, 'signature=')

    const user = await User.findOrFail(payload.userId)
    const access = await permissions.createAccessFor(user)
    assert.isTrue(access.allows('admin:panel.access'))
    assert.isTrue(access.allows('admin:poem.view'))
    assert.isTrue(access.allows('admin:poem.expire'))
    assert.isTrue(access.allows('admin:poem.delete'))
    assert.isTrue(access.allows('admin:passkey.manage'))

    const roles = await Role.all()
    assert.equal(roles.length, 1)
    assert.equal(roles[0].name, 'admin')
  })

  test('reuses the existing admin account when run without --email for recovery', async ({
    assert,
  }) => {
    const first = await ace.create(AdminSetup, ['--email=owner@poesia.pics', '--json'])
    await first.exec()
    first.assertSucceeded()

    const second = await ace.create(AdminSetup, ['--json'])
    await second.exec()
    second.assertSucceeded()

    const payload = JSON.parse(second.logger.getLogs()[0].message) as {
      email: string
      setupUrl: string
    }
    assert.equal(payload.email, 'owner@poesia.pics')
    assert.include(payload.setupUrl, 'signature=')

    const users = await User.all()
    assert.equal(users.length, 1)
  })

  test('refuses to create a second admin account when a different --email is passed', async ({
    assert,
  }) => {
    const first = await ace.create(AdminSetup, ['--email=owner@poesia.pics', '--json'])
    await first.exec()
    first.assertSucceeded()

    const second = await ace.create(AdminSetup, ['--email=other@poesia.pics'])
    await second.exec()
    second.assertFailed()
    second.assertExitCode(1)
    second.assertLogMatches(/An admin account already exists \(owner@poesia\.pics\)/)

    const users = await User.all()
    assert.equal(users.length, 1)
  })

  test('exits with code 1 when given an invalid email address', async () => {
    const command = await ace.create(AdminSetup, ['--email=not-an-email'])
    await command.exec()

    command.assertFailed()
    command.assertExitCode(1)
    command.assertLogMatches(/valid email address/)
  })

  test('prompts for email and name when no admin exists and flags are omitted', async ({
    assert,
  }) => {
    const command = await ace.create(AdminSetup, [])
    command.prompt.trap('Admin email address').replyWith('prompted@poesia.pics')
    command.prompt.trap('Admin display name (optional)').replyWith('Editor')

    await command.exec()
    command.assertSucceeded()
    command.assertLogMatches(/Admin account ready: prompted@poesia\.pics/)

    const user = await User.findByOrFail('email', 'prompted@poesia.pics')
    assert.equal(user.fullName, 'Editor')
  })
})
