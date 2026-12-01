import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import Poem from '#models/poem'
import PoemGenerationService from '#services/poem_generation_service'
import {
  createSeededPoem,
  createTestImageBuffer,
  FakePoemGenerationService,
  fetchCsrfContext,
  postPoemUpload,
} from '#tests/helpers/poem_fakes'

test.group('Poem creation and expiration', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    return () => limiter.clear(['memory'])
  })

  test('POST /poems redirects to a Spanish poem page with the chosen mood', async ({
    assert,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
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

    assert.equal(res.status, 302)
    const location = res.headers.get('location') ?? ''
    assert.match(location, /\/p\/[A-Za-z0-9_-]{10}$/)

    const showRes = await fetch(`${baseUrl}${location}`)
    assert.equal(showRes.status, 200)
    const showHtml = await showRes.text()
    assert.include(showHtml, 'Sal sobre el cristal')
    assert.include(showHtml, 'Romántico')
    assert.include(showHtml, 'lang="es"')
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

  test('POST /en/poems redirects to an English poem page with the chosen mood', async ({
    assert,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/en')
    const imageBuffer = await createTestImageBuffer({ width: 900, height: 1200, format: 'png' })

    const res = await postPoemUpload({
      baseUrl,
      path: '/en/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer,
      mimeType: 'image/png',
      fileName: 'rain.png',
      mood: 'erotic',
    })

    assert.equal(res.status, 302)
    const location = res.headers.get('location') ?? ''
    assert.match(location, /\/en\/p\/[A-Za-z0-9_-]{10}$/)

    const showRes = await fetch(`${baseUrl}${location}`)
    assert.equal(showRes.status, 200)
    const showHtml = await showRes.text()
    assert.include(showHtml, 'Salt on the glass')
    assert.include(showHtml, 'Erotic')
    assert.include(showHtml, 'lang="en"')
  })

  test('GET /p/:slug returns 410 Gone with the localized disappeared page for an expired poem', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await createSeededPoem({
      slug: 'gone123456',
      expiresAt: DateTime.now().minus({ minutes: 1 }),
    })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}`)
    assert.equal(res.status, 410)
    const html = await res.text()
    assert.include(html, 'Este poema ya desapareció')
  })

  test('GET /p/:slug wipes expired poem content and deletes its photo on demand', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')

    const poem = await createSeededPoem({
      slug: 'wipe123456',
      expiresAt: DateTime.now().minus({ minutes: 1 }),
    })
    const photoKey = poem.photoKey!

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    await fetch(`${baseUrl}/p/${poem.slug}`)

    await poem.refresh()
    assert.isNotNull(poem.expiredAt)
    assert.isNull(poem.title)
    assert.isNull(poem.body)
    assert.isNull(poem.photoKey)
    fakeDisk.assertMissing(photoKey)
  })

  test('GET /p/:slug returns 404 for unknown slugs', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/doesnotexist`)
    assert.equal(res.status, 404)
  })

  test('POST /poems leaves no DB rows or files when AI generation fails', async ({
    assert,
    db,
    swap,
  }) => {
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
    await db.assertEmpty('poems')
    assert.isFalse(await fakeDisk.exists('poems'))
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
