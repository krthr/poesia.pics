import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import Poem from '#models/poem'
import PoemGenerationService from '#services/poem_generation_service'
import {
  createTestImageBuffer,
  FakePoemGenerationService,
  fetchCsrfContext,
  postPoemUpload,
  setupExpiredPoem,
  setupPendingExpirationPoem,
} from '#tests/helpers/poem_fakes'

test.group('Poem creation and expiration', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    return () => limiter.clear(['memory'])
  })

  test('POST /poems persists the resized WebP photo and dimensions', async ({ assert, swap }) => {
    using fakeDisk = drive.fake('fs')
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 1600, height: 1000, format: 'jpeg' })

    const res = await postPoemUpload({
      baseUrl,
      path: '/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer,
      fileName: 'dusk.jpg',
      mood: 'romantic',
    })

    const slug = (res.headers.get('location') ?? '').split('/p/')[1]!
    const poem = await Poem.findByOrFail('slug', slug)
    assert.equal(poem.photoWidth, 1200)
    assert.equal(poem.photoHeight, 750)
    assert.isNotNull(poem.photoKey)
    fakeDisk.assertExists(poem.photoKey!)
  })

  test('rejects invalid submission ({label}) on {path} without persisting a poem')
    .with([
      { label: 'missing photo (es)', path: '/poems', homePath: '/', kind: 'missingPhoto' },
      { label: 'missing photo (en)', path: '/en/poems', homePath: '/en', kind: 'missingPhoto' },
      { label: 'gif extension (es)', path: '/poems', homePath: '/', kind: 'gif' },
      { label: 'gif extension (en)', path: '/en/poems', homePath: '/en', kind: 'gif' },
      { label: 'invalid mood (es)', path: '/poems', homePath: '/', kind: 'invalidMood' },
      { label: 'invalid mood (en)', path: '/en/poems', homePath: '/en', kind: 'invalidMood' },
    ] as const)
    .run(async ({ assert, db, swap }, { path, homePath, kind }) => {
      using fakeDisk = drive.fake('fs')
      void fakeDisk
      // Replace OpenRouter API calls so validation tests stay isolated from external network calls
      swap(PoemGenerationService, new FakePoemGenerationService())

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, homePath)

      const imageBuffer =
        kind === 'missingPhoto'
          ? undefined
          : await createTestImageBuffer({
              width: 200,
              height: 200,
              format: kind === 'gif' ? 'gif' : 'jpeg',
            })

      const res = await postPoemUpload({
        baseUrl,
        path,
        cookieHeader,
        xsrfToken,
        imageBuffer,
        mimeType: kind === 'gif' ? 'image/gif' : 'image/jpeg',
        fileName: kind === 'gif' ? 'anim.gif' : 'pic.jpg',
        mood: kind === 'invalidMood' ? 'unknown-mood' : 'romantic',
        referer: `${baseUrl}${homePath}`,
      })

      assert.equal(res.status, 302)
      assert.equal(res.headers.get('location'), `${baseUrl}${homePath}`)
      await db.assertEmpty('poems')
    })

  test('GET /p/:slug returns 410 Gone with the localized Spanish disappeared page for an expired poem', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupPendingExpirationPoem({ slug: 'gone123456' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}`)
    assert.equal(res.status, 410)
    const html = await res.text()
    assert.include(html, 'Este poema ya desapareció')
  })

  test('GET /en/p/:slug returns 410 Gone with the localized English disappeared page for an expired poem', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupPendingExpirationPoem({ slug: 'goneen1234', locale: 'en' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/en/p/${poem.slug}`)
    assert.equal(res.status, 410)
    const html = await res.text()
    assert.include(html, 'This poem has disappeared')
  })

  test('GET /p/:slug returns 410 without altering expiredAt for an already-expired poem', async ({
    assert,
  }) => {
    const poem = await setupExpiredPoem({ slug: 'alreadyexp' })
    await poem.refresh()
    const originalExpiredAt = poem.expiredAt!.toISO()

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}`)

    assert.equal(res.status, 410)
    await poem.refresh()
    assert.equal(poem.expiredAt!.toISO(), originalExpiredAt)
  })

  test('GET /p/:slug wipes expired poem columns on demand', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupPendingExpirationPoem({ slug: 'wipe123456' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    await fetch(`${baseUrl}/p/${poem.slug}`)

    await poem.refresh()
    assert.isNotNull(poem.expiredAt)
    assert.isNull(poem.title)
    assert.isNull(poem.body)
    assert.isNull(poem.photoKey)
  })

  test('GET /p/:slug deletes the expired poem photo from Drive on demand', async () => {
    using fakeDisk = drive.fake('fs')

    const poem = await setupPendingExpirationPoem({ slug: 'wipedrv123' })
    const photoKey = poem.photoKey!

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    await fetch(`${baseUrl}/p/${poem.slug}`)

    fakeDisk.assertMissing(photoKey)
  })

  test('GET /p/:slug returns 404 for unknown slugs', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/doesnotexist`)
    assert.equal(res.status, 404)
  })

  test('POST /poems leaves no DB rows when AI generation fails', async ({ assert, db, swap }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls with a failing fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService({ shouldFail: true }))

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 600, height: 600, format: 'jpeg' })

    const res = await postPoemUpload({
      baseUrl,
      path: '/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer,
      fileName: 'pic.jpg',
      mood: 'sad',
      referer: `${baseUrl}/`,
    })

    assert.equal(res.status, 302)
    await db.assertEmpty('poems')
  })

  test('POST /poems leaves no Drive files when AI generation fails', async ({ assert, swap }) => {
    using fakeDisk = drive.fake('fs')
    // Replace OpenRouter API calls with a failing fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService({ shouldFail: true }))

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 600, height: 600, format: 'jpeg' })

    const res = await postPoemUpload({
      baseUrl,
      path: '/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer,
      fileName: 'pic.jpg',
      mood: 'sad',
      referer: `${baseUrl}/`,
    })

    assert.equal(res.status, 302)
    const { objects } = await fakeDisk.listAll('poems')
    assert.isEmpty([...objects])
  })

  test('rate limits POST /poems after 10 requests from the same forwarded visitor IP', async ({
    assert,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 400, height: 300, format: 'jpeg' })

    for (let i = 0; i < 10; i++) {
      await postPoemUpload({
        baseUrl,
        path: '/poems',
        cookieHeader,
        xsrfToken,
        imageBuffer,
        fileName: 'pic.jpg',
        mood: 'hopeful',
        forwardedIp: '203.0.113.10',
        referer: `${baseUrl}/`,
      })
    }

    const limitedRes = await postPoemUpload({
      baseUrl,
      path: '/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer,
      fileName: 'pic.jpg',
      mood: 'hopeful',
      forwardedIp: '203.0.113.10',
      referer: `${baseUrl}/`,
    })

    assert.equal(limitedRes.status, 302)
    assert.equal(limitedRes.headers.get('location'), `${baseUrl}/`)
    assert.isNotNull(limitedRes.headers.get('retry-after'))
  })

  test('does not block a different forwarded visitor IP when one IP hits the rate limit', async ({
    assert,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 400, height: 300, format: 'jpeg' })

    for (let i = 0; i < 10; i++) {
      await postPoemUpload({
        baseUrl,
        path: '/poems',
        cookieHeader,
        xsrfToken,
        imageBuffer,
        fileName: 'pic.jpg',
        mood: 'hopeful',
        forwardedIp: '203.0.113.10',
        referer: `${baseUrl}/`,
      })
    }

    const otherVisitorRes = await postPoemUpload({
      baseUrl,
      path: '/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer,
      fileName: 'pic.jpg',
      mood: 'hopeful',
      forwardedIp: '203.0.113.20',
      referer: `${baseUrl}/`,
    })

    assert.equal(otherVisitorRes.status, 302)
    const otherLocation = otherVisitorRes.headers.get('location') ?? ''
    assert.match(otherLocation, /\/p\/[A-Za-z0-9_-]{10}$/)
    const otherSlug = otherLocation.split('/p/')[1]!
    fakeDisk.assertExists(`poems/${otherSlug}.webp`)
  })
})
