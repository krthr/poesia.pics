import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import ExpirePoemsJob from '#jobs/expire_poems_job'
import Poem from '#models/poem'
import { createSeededPoem } from '#tests/helpers/poem_fakes'

test.group('ExpirePoemsJob', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('wipes expired poem content and deletes its photo when dispatched', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')

    const expired = await createSeededPoem({
      slug: 'jobexp1234',
      expiresAt: DateTime.now().minus({ minutes: 10 }),
    })
    const expiredPhotoKey = expired.photoKey!

    await ExpirePoemsJob.dispatch({})
    await expired.refresh()

    fakeDisk.assertMissing(expiredPhotoKey)
    assert.isNotNull(expired.expiredAt)
    assert.isNull(expired.title)
    assert.isNull(expired.body)
    assert.isNull(expired.photoKey)
    assert.isNull(expired.paletteColorA)
  })

  test('leaves active poems and their photos untouched when dispatched', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')

    const active = await createSeededPoem({
      slug: 'jobact1234',
      expiresAt: DateTime.now().plus({ hours: 12 }),
    })
    const activePhotoKey = active.photoKey!

    await ExpirePoemsJob.dispatch({})
    await active.refresh()

    fakeDisk.assertExists(activePhotoKey)
    assert.isNull(active.expiredAt)
    assert.isNotNull(active.title)
    assert.isNotNull(active.body)
  })

  test('expires all pending poems across multiple bounded keyset batches', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')

    const poems = await Promise.all([
      createSeededPoem({ slug: 'batch00001', expiresAt: DateTime.now().minus({ minutes: 30 }) }),
      createSeededPoem({ slug: 'batch00002', expiresAt: DateTime.now().minus({ minutes: 20 }) }),
      createSeededPoem({ slug: 'batch00003', expiresAt: DateTime.now().minus({ minutes: 10 }) }),
      createSeededPoem({ slug: 'batch00004', expiresAt: DateTime.now().minus({ minutes: 5 }) }),
      createSeededPoem({ slug: 'batch00005', expiresAt: DateTime.now().minus({ minutes: 1 }) }),
    ])
    const photoKeys = poems.map((poem) => poem.photoKey!)

    const expiredCount = await Poem.expirePending({ batchSize: 2 })

    assert.equal(expiredCount, 5)
    for (const [index, poem] of poems.entries()) {
      await poem.refresh()
      assert.isNotNull(poem.expiredAt)
      assert.isNull(poem.photoKey)
      fakeDisk.assertMissing(photoKeys[index]!)
    }
  })
})
