import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import ExpirePoemsJob from '#jobs/expire_poems_job'
import Poem from '#models/poem'
import {
  setupActivePoem,
  setupPendingExpirationPoem,
  setupPendingExpirationPoemWithUnremovablePhoto,
} from '#tests/helpers/poem_fakes'

test.group('ExpirePoemsJob', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('wipes expired poem columns in the database when dispatched', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const expired = await setupPendingExpirationPoem({ slug: 'jobexp1234' })

    await ExpirePoemsJob.dispatch({})
    await expired.refresh()

    assert.isNotNull(expired.expiredAt)
    assert.isNull(expired.title)
    assert.isNull(expired.body)
    assert.isNull(expired.photoKey)
    assert.isNull(expired.paletteColorA)
  })

  test('deletes expired poem photos from Drive when dispatched', async () => {
    using fakeDisk = drive.fake('fs')

    const expired = await setupPendingExpirationPoem({ slug: 'jobexp5678' })
    const expiredPhotoKey = expired.photoKey!

    await ExpirePoemsJob.dispatch({})

    fakeDisk.assertMissing(expiredPhotoKey)
  })

  test('deletes cached expired poem OG previews from Drive when dispatched', async () => {
    using fakeDisk = drive.fake('fs')

    const expired = await setupPendingExpirationPoem({ slug: 'jobog00001' })
    const ogKey = expired.ogImageKey()
    await drive.use().put(ogKey, Buffer.from('cached-og'), { contentType: 'image/jpeg' })

    await ExpirePoemsJob.dispatch({})

    fakeDisk.assertMissing(ogKey)
  })

  test('leaves active poem columns untouched in the database when dispatched', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const active = await setupActivePoem({ slug: 'jobact1234' })

    await ExpirePoemsJob.dispatch({})
    await active.refresh()

    assert.isNull(active.expiredAt)
    assert.isNotNull(active.title)
    assert.isNotNull(active.body)
  })

  test('keeps active poem photos on Drive when dispatched', async () => {
    using fakeDisk = drive.fake('fs')

    const active = await setupActivePoem({ slug: 'jobact5678' })
    const activePhotoKey = active.photoKey!

    await ExpirePoemsJob.dispatch({})

    fakeDisk.assertExists(activePhotoKey)
  })

  test('expires all pending poems across multiple bounded keyset batches', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')

    const poems = await Promise.all([
      setupPendingExpirationPoem({ slug: 'batch00001' }),
      setupPendingExpirationPoem({ slug: 'batch00002' }),
      setupPendingExpirationPoem({ slug: 'batch00003' }),
      setupPendingExpirationPoem({ slug: 'batch00004' }),
      setupPendingExpirationPoem({ slug: 'batch00005' }),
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

  test('finalizes earlier expired poems in a batch when a later Drive deletion fails', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')

    const first = await setupPendingExpirationPoem({ slug: 'partok1234' })
    const second = await setupPendingExpirationPoemWithUnremovablePhoto({ slug: 'partfail12' })
    const firstPhotoKey = first.photoKey!

    await ExpirePoemsJob.dispatch({})

    await first.refresh()
    await second.refresh()

    fakeDisk.assertMissing(firstPhotoKey)
    assert.isNotNull(first.expiredAt)
    assert.isNull(first.title)
    assert.isNull(first.body)
    assert.isNull(first.photoKey)

    assert.isNull(second.expiredAt)
    assert.isNotNull(second.title)
    assert.isNotNull(second.photoKey)
  })
})
