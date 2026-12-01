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
} from '#tests/helpers/poem_fakes'

test.group('Poem creation and expiration', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    return () => limiter.clear(['memory'])
  })

  test('POST /poems processes photo, generates Spanish poem, saves WebP, and redirects to /p/:slug', async ({
    assert,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    const fakeAi = new FakePoemGenerationService()
    swap(PoemGenerationService, fakeAi)

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 1600, height: 1000, format: 'jpeg' })

    const formData = new FormData()
    formData.append(
      'photo',
      new Blob([new Uint8Array(imageBuffer)], { type: 'image/jpeg' }),
      'dusk.jpg'
    )
    formData.append('mood', 'romantic')

    const res = await fetch(`${baseUrl}/poems`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
        'X-Inertia': 'true',
      },
      body: formData,
    })

    assert.equal(res.status, 302)
    const location = res.headers.get('location') ?? ''
    assert.match(location, /\/p\/[A-Za-z0-9_-]{10}$/)

    assert.equal(fakeAi.calls.length, 1)
    assert.equal(fakeAi.calls[0]?.mood, 'romantic')
    assert.equal(fakeAi.calls[0]?.locale, 'es')

    const slug = location.split('/p/')[1]!
    const poem = await Poem.findByOrFail('slug', slug)
    assert.equal(poem.mood, 'romantic')
    assert.equal(poem.locale, 'es')
    assert.equal(poem.title, 'Sal sobre el cristal')
    assert.equal(poem.photoWidth, 1200)
    assert.equal(poem.photoHeight, 750)
    assert.isNotNull(poem.photoKey)
    fakeDisk.assertExists(poem.photoKey!)

    const showRes = await fetch(`${baseUrl}/p/${slug}`)
    assert.equal(showRes.status, 200)
    const showHtml = await showRes.text()
    assert.include(showHtml, 'Sal sobre el cristal')
    assert.include(showHtml, 'lang="es"')
  })

  test('POST /en/poems generates an English poem and redirects to /en/p/:slug', async ({
    assert,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    const fakeAi = new FakePoemGenerationService()
    swap(PoemGenerationService, fakeAi)

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/en')
    const imageBuffer = await createTestImageBuffer({ width: 900, height: 1200, format: 'png' })

    const formData = new FormData()
    formData.append(
      'photo',
      new Blob([new Uint8Array(imageBuffer)], { type: 'image/png' }),
      'rain.png'
    )
    formData.append('mood', 'erotic')

    const res = await fetch(`${baseUrl}/en/poems`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
        'X-Inertia': 'true',
      },
      body: formData,
    })

    assert.equal(res.status, 302)
    const location = res.headers.get('location') ?? ''
    assert.match(location, /\/en\/p\/[A-Za-z0-9_-]{10}$/)
    assert.equal(fakeAi.calls[0]?.locale, 'en')
    assert.equal(fakeAi.calls[0]?.mood, 'erotic')

    const slug = location.split('/en/p/')[1]!
    const poem = await Poem.findByOrFail('slug', slug)
    assert.equal(poem.title, 'Salt on the glass')
    assert.equal(poem.photoWidth, 900)
    assert.equal(poem.photoHeight, 1200)
    fakeDisk.assertExists(poem.photoKey!)
  })

  test('GET /p/:slug wipes expired poem content and returns 410 Gone', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')

    const poem = await createSeededPoem({
      slug: 'gone123456',
      expiresAt: DateTime.now().minus({ minutes: 1 }),
    })
    const photoKey = poem.photoKey!
    fakeDisk.assertExists(photoKey)

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}`)
    assert.equal(res.status, 410)
    const html = await res.text()
    assert.include(html, 'Este poema ya desapareció')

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
    swap(PoemGenerationService, new FakePoemGenerationService({ shouldFail: true }))

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 600, height: 600, format: 'jpeg' })

    const formData = new FormData()
    formData.append(
      'photo',
      new Blob([new Uint8Array(imageBuffer)], { type: 'image/jpeg' }),
      'pic.jpg'
    )
    formData.append('mood', 'sad')

    const res = await fetch(`${baseUrl}/poems`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
        'Referer': `${baseUrl}/`,
        'X-Inertia': 'true',
      },
      body: formData,
    })

    assert.equal(res.status, 302)
    await db.assertEmpty('poems')
    assert.isFalse(await fakeDisk.exists('poems'))
  })

  test('rate limits per forwarded visitor IP and redirects back with localized Inertia flash on 429', async ({
    assert,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    swap(PoemGenerationService, new FakePoemGenerationService())

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const imageBuffer = await createTestImageBuffer({ width: 400, height: 300, format: 'jpeg' })

    const makeRequest = (forwardedIp: string) => {
      const formData = new FormData()
      formData.append(
        'photo',
        new Blob([new Uint8Array(imageBuffer)], { type: 'image/jpeg' }),
        'pic.jpg'
      )
      formData.append('mood', 'hopeful')

      return fetch(`${baseUrl}/poems`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Cookie': cookieHeader,
          'X-XSRF-TOKEN': xsrfToken,
          'X-Forwarded-For': forwardedIp,
          'Referer': `${baseUrl}/`,
          'X-Inertia': 'true',
        },
        body: formData,
      })
    }

    for (let i = 0; i < 10; i++) {
      const okRes = await makeRequest('203.0.113.10')
      assert.equal(okRes.status, 302)
      assert.match(okRes.headers.get('location') ?? '', /\/p\/[A-Za-z0-9_-]{10}$/)
    }

    const limitedRes = await makeRequest('203.0.113.10')
    assert.equal(limitedRes.status, 302)
    assert.equal(limitedRes.headers.get('location'), `${baseUrl}/`)
    assert.isNotNull(limitedRes.headers.get('retry-after'))

    const otherVisitorRes = await makeRequest('203.0.113.20')
    assert.equal(otherVisitorRes.status, 302)
    const otherLocation = otherVisitorRes.headers.get('location') ?? ''
    assert.match(otherLocation, /\/p\/[A-Za-z0-9_-]{10}$/)
    const otherSlug = otherLocation.split('/p/')[1]!
    fakeDisk.assertExists(`poems/${otherSlug}.webp`)
  })
})
