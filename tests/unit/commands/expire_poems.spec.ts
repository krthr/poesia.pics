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

  test('wipes expired poems and deletes their photos while keeping active poems intact', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')

    const expired = await createSeededPoem({
      slug: 'exp1234567',
      expiresAt: DateTime.now().minus({ minutes: 5 }),
    })
    const active = await createSeededPoem({
      slug: 'act1234567',
      expiresAt: DateTime.now().plus({ hours: 12 }),
    })

    const expiredPhotoKey = expired.photoKey!
    const activePhotoKey = active.photoKey!

    fakeDisk.assertExists(expiredPhotoKey)
    fakeDisk.assertExists(activePhotoKey)

    const command = await ace.create(ExpirePoems, ['--json'])
    await command.exec()

    command.assertSucceeded()
    command.assertLog('{"expiredCount":1}')

    await expired.refresh()
    await active.refresh()

    fakeDisk.assertMissing(expiredPhotoKey)
    assert.isNotNull(expired.expiredAt)
    assert.isNull(expired.title)
    assert.isNull(expired.body)
    assert.isNull(expired.photoKey)
    assert.isNull(expired.paletteColorA)

    fakeDisk.assertExists(activePhotoKey)
    assert.isNull(active.expiredAt)
    assert.isNotNull(active.title)
    assert.isNotNull(active.body)
  })
})
