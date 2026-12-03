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
  mergeCookieHeaders,
  parseInertiaPage,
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

  test('rejects disallowed GIF uploads on {path} without persisting a poem')
    .with([
      { path: '/poems', homePath: '/' },
      { path: '/en/poems', homePath: '/en' },
    ] as const)
    .run(async ({ assert, db, swap }, { path, homePath }) => {
      using fakeDisk = drive.fake('fs')
      void fakeDisk
      // Replace OpenRouter API calls so validation tests stay isolated from external network calls
      swap(PoemGenerationService, new FakePoemGenerationService())

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, homePath)
      const imageBuffer = await createTestImageBuffer({ width: 200, height: 200, format: 'gif' })

      const res = await postPoemUpload({
        baseUrl,
        path,
        cookieHeader,
        xsrfToken,
        imageBuffer,
        mimeType: 'image/gif',
        fileName: 'anim.gif',
        mood: 'romantic',
        referer: `${baseUrl}${homePath}`,
      })

      assert.equal(res.status, 302)
      assert.equal(res.headers.get('location'), `${baseUrl}${homePath}`)
      await db.assertEmpty('poems')
    })

  test('accepts a 20 MB photo upload even with multipart overhead', async ({ assert, swap }) => {
    using fakeDisk = drive.fake('fs')
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
    const baseJpeg = await createTestImageBuffer({ width: 200, height: 200, format: 'jpeg' })
    const exactLimitBuffer = Buffer.concat([
      baseJpeg,
      Buffer.alloc(20 * 1024 * 1024 - baseJpeg.length),
    ])

    const res = await postPoemUpload({
      baseUrl,
      path: '/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer: exactLimitBuffer,
      fileName: 'exact-20mb.jpg',
      mood: 'romantic',
      referer: `${baseUrl}/`,
    })

    assert.equal(res.status, 302)
    const location = res.headers.get('location') ?? ''
    assert.match(location, /\/p\/[A-Za-z0-9_-]{10}$/)
    const slug = location.split('/p/')[1]!
    fakeDisk.assertExists(`poems/${slug}.webp`)
  })

  test('rejects uploads exceeding the 20 MB limit on {path} ({caseLabel}) with localized feedback')
    .with([
      {
        caseLabel: 'Vine 20 MB limit, es',
        path: '/poems',
        homePath: '/',
        sizeBytes: 20 * 1024 * 1024 + 64 * 1024,
        expectedChannel: 'validation' as const,
        expectedMessage: 'Elige una foto de hasta 20 MB.',
      },
      {
        caseLabel: 'Vine 20 MB limit, en',
        path: '/en/poems',
        homePath: '/en',
        sizeBytes: 20 * 1024 * 1024 + 64 * 1024,
        expectedChannel: 'validation' as const,
        expectedMessage: 'Please choose a photo up to 20 MB.',
      },
      {
        caseLabel: 'bodyparser 413 limit, es',
        path: '/poems',
        homePath: '/',
        sizeBytes: 21 * 1024 * 1024 + 64 * 1024,
        expectedChannel: 'flash' as const,
        expectedMessage: 'Elige una foto de hasta 20 MB.',
      },
      {
        caseLabel: 'bodyparser 413 limit, en',
        path: '/en/poems',
        homePath: '/en',
        sizeBytes: 21 * 1024 * 1024 + 64 * 1024,
        expectedChannel: 'flash' as const,
        expectedMessage: 'Please choose a photo up to 20 MB.',
      },
    ] as const)
    .run(
      async (
        { assert, db, swap },
        { path, homePath, sizeBytes, expectedChannel, expectedMessage }
      ) => {
        using fakeDisk = drive.fake('fs')
        void fakeDisk
        // Replace OpenRouter API calls so oversized upload tests stay isolated from external calls
        swap(PoemGenerationService, new FakePoemGenerationService())

        const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
        const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, homePath)
        const oversizedBuffer = Buffer.alloc(sizeBytes)

        const res = await postPoemUpload({
          baseUrl,
          path,
          cookieHeader,
          xsrfToken,
          imageBuffer: oversizedBuffer,
          fileName: 'oversized.jpg',
          mood: 'romantic',
          referer: `${baseUrl}${homePath}`,
        })

        assert.equal(res.status, 302)
        assert.equal(res.headers.get('location'), `${baseUrl}${homePath}`)
        await db.assertEmpty('poems')

        const nextCookieHeader = mergeCookieHeaders(cookieHeader, res.headers.getSetCookie())
        const redirectedRes = await fetch(`${baseUrl}${homePath}`, {
          headers: { Cookie: nextCookieHeader },
        })

        assert.equal(redirectedRes.status, 200)
        const html = await redirectedRes.text()
        const page = parseInertiaPage(html)
        assert.equal(page.component, 'home')

        if (expectedChannel === 'flash') {
          assert.equal(page.flash?.error, expectedMessage)
          assert.include(html, 'role="alert"')
          return
        }

        assert.equal(page.props.errors?.photo, expectedMessage)
      }
    )

  test('redirects oversized POST /en/poems back to /en when Referer header is absent', async ({
    assert,
    db,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/en')
    const oversizedBuffer = Buffer.alloc(21 * 1024 * 1024 + 64 * 1024)

    const res = await postPoemUpload({
      baseUrl,
      path: '/en/poems',
      cookieHeader,
      xsrfToken,
      imageBuffer: oversizedBuffer,
      fileName: 'oversized.jpg',
      mood: 'romantic',
    })

    assert.equal(res.status, 302)
    assert.equal(res.headers.get('location'), '/en')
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
