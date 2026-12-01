import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import ExpirePoemsJob from '#jobs/expire_poems_job'
import { createSeededPoem } from '#tests/helpers/poem_fakes'

test.group('ExpirePoemsJob', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('wipes expired poems and deletes their photos when dispatched', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')

    const expired = await createSeededPoem({
      slug: 'jobexp1234',
      expiresAt: DateTime.now().minus({ minutes: 10 }),
    })
    const active = await createSeededPoem({
      slug: 'jobact1234',
      expiresAt: DateTime.now().plus({ hours: 12 }),
    })

    const expiredPhotoKey = expired.photoKey!
    const activePhotoKey = active.photoKey!

    await ExpirePoemsJob.dispatch({})

    await expired.refresh()
    await active.refresh()

    fakeDisk.assertMissing(expiredPhotoKey)
    assert.isNotNull(expired.expiredAt)
    assert.isNull(expired.title)
    assert.isNull(expired.body)
    assert.isNull(expired.photoKey)

    fakeDisk.assertExists(activePhotoKey)
    assert.isNull(active.expiredAt)
    assert.isNotNull(active.title)
  })

  test('persists the recurring 15-minute schedule on the database adapter', async ({
    assert,
    db,
  }) => {
    const result = await ExpirePoemsJob.schedule({}).cron('*/15 * * * *').with('database').run()

    assert.isString(result.scheduleId)
    await db.assertCount('queue_schedules', 1)
  })
})
