import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import ExpirePoems from '#commands/expire_poems'
import { createSeededPoem } from '#tests/helpers/poem_fakes'

test.group('Command poems:expire', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('prints expired count as JSON when --json is passed', async () => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    await createSeededPoem({
      slug: 'exp1234567',
      expiresAt: DateTime.now().minus({ minutes: 5 }),
    })

    const command = await ace.create(ExpirePoems, ['--json'])
    await command.exec()

    command.assertSucceeded()
    command.assertLog('{"expiredCount":1}')
  })

  test('reports zero expired poems when only active poems exist', async () => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    await createSeededPoem({
      slug: 'act1234567',
      expiresAt: DateTime.now().plus({ hours: 12 }),
    })

    const command = await ace.create(ExpirePoems, ['--json'])
    await command.exec()

    command.assertSucceeded()
    command.assertLog('{"expiredCount":0}')
  })

  test('prints human-readable success summary by default', async () => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    await createSeededPoem({
      slug: 'hum1234567',
      expiresAt: DateTime.now().minus({ minutes: 5 }),
    })

    const command = await ace.create(ExpirePoems, [])
    await command.exec()

    command.assertSucceeded()
    command.assertLog('[ green(success) ] Expired 1 poems')
  })
})
