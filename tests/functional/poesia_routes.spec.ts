import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import { createTestImageBuffer, setupActivePoem, setupExpiredPoem } from '#tests/helpers/poem_fakes'
import type { LocaleCode } from '#types/locale'

test.group('Poesia SSR routes', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('GET {path} server-renders HTML with lang="{locale}", title, and canonical URL')
    .with([
      {
        path: '/',
        locale: 'es' as LocaleCode,
        seedSlug: undefined,
        seedTitle: undefined,
        expectedTitle: '<title data-inertia="">poesia.pics</title>',
        expectedCanonical: 'https://poesia.pics/',
      },
      {
        path: '/en',
        locale: 'en' as LocaleCode,
        seedSlug: undefined,
        seedTitle: undefined,
        expectedTitle: '<title data-inertia="">poesia.pics</title>',
        expectedCanonical: 'https://poesia.pics/en',
      },
      {
        path: '/p/abc123',
        locale: 'es' as LocaleCode,
        seedSlug: 'abc123',
        seedTitle: 'Lo que guardó el agua',
        expectedTitle: 'Lo que guardó el agua — poesia.pics</title>',
        expectedCanonical: 'https://poesia.pics/p/abc123',
      },
      {
        path: '/en/p/abc123',
        locale: 'en' as LocaleCode,
        seedSlug: 'abc123',
        seedTitle: 'What the water kept',
        expectedTitle: 'What the water kept — poesia.pics</title>',
        expectedCanonical: 'https://poesia.pics/en/p/abc123',
      },
    ])
    .run(
      async (
        { assert },
        { path, locale, seedSlug, seedTitle, expectedTitle, expectedCanonical }
      ) => {
        using fakeDisk = drive.fake('fs')
        void fakeDisk

        if (seedSlug) {
          await setupActivePoem({ slug: seedSlug, locale, title: seedTitle })
        }

        const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
        const res = await fetch(`${baseUrl}${path}`)

        assert.equal(res.status, 200)
        const html = await res.text()
        assert.include(html, `lang="${locale}"`)
        assert.include(html, 'data-server-rendered="true"')
        assert.include(html, expectedTitle)
        assert.include(html, `href="${expectedCanonical}"`)
        assert.equal((html.match(/<title\b/g) ?? []).length, 1)
        // Unmounted <Teleport> placeholders break Vue SSR hydration when Inertia does not inject teleports
        assert.notInclude(html, '<!--teleport start-->')
      }
    )

  test('GET {path} emits a self-referencing canonical link')
    .with([
      { path: '/', expectedCanonical: 'https://poesia.pics/' },
      { path: '/en', expectedCanonical: 'https://poesia.pics/en' },
    ])
    .run(async ({ assert }, { path, expectedCanonical }) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.match(head, new RegExp(`<link[^>]*rel="canonical"[^>]*href="${expectedCanonical}"`))
    })

  test('GET {$self} emits es, en, and x-default hreflang alternates')
    .with(['/', '/en'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.match(
        head,
        /<link[^>]*rel="alternate"[^>]*hreflang="es"[^>]*href="https:\/\/poesia\.pics\/"/
      )
      assert.match(
        head,
        /<link[^>]*rel="alternate"[^>]*hreflang="en"[^>]*href="https:\/\/poesia\.pics\/en"/
      )
      assert.match(
        head,
        /<link[^>]*rel="alternate"[^>]*hreflang="x-default"[^>]*href="https:\/\/poesia\.pics\/"/
      )
    })

  test('GET {$self} omits meta robots tags on indexable pages')
    .with(['/', '/en'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.notInclude(head, 'name="robots"')
    })

  test('GET {$self} omits X-Robots-Tag header on non-upload pages')
    .with(['/', '/en'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      assert.isNull(res.headers.get('x-robots-tag'))
    })

  test('GET {path} emits noindex, nofollow on ephemeral poem pages')
    .with([
      { path: '/p/abc123', slug: 'abc123', locale: 'es' as LocaleCode },
      { path: '/en/p/abc123', slug: 'abc123', locale: 'en' as LocaleCode },
    ])
    .run(async ({ assert }, { path, slug, locale }) => {
      using fakeDisk = drive.fake('fs')
      void fakeDisk

      await setupActivePoem({ slug, locale })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.match(head, /<meta[^>]*name="robots"[^>]*content="noindex, nofollow"/)
    })

  test('GET {path} omits hreflang alternates on ephemeral poem pages')
    .with([
      { path: '/p/abc123', slug: 'abc123', locale: 'es' as LocaleCode },
      { path: '/en/p/abc123', slug: 'abc123', locale: 'en' as LocaleCode },
    ])
    .run(async ({ assert }, { path, slug, locale }) => {
      using fakeDisk = drive.fake('fs')
      void fakeDisk

      await setupActivePoem({ slug, locale })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.notInclude(head, 'rel="alternate"')
      assert.notInclude(head, 'hreflang=')
    })

  test('GET {path} emits noindex on error pages')
    .with([
      { path: '/p/expiredseo1', slug: 'expiredseo1', locale: 'es' as LocaleCode },
      { path: '/en/p/expiredseo2', slug: 'expiredseo2', locale: 'en' as LocaleCode },
    ])
    .run(async ({ assert }, { path, slug, locale }) => {
      await setupExpiredPoem({ slug, locale })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 410)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.match(head, /<meta[^>]*name="robots"[^>]*content="noindex"/)
    })

  test('GET {path} omits canonical link on error pages')
    .with([
      { path: '/p/expiredseo1', slug: 'expiredseo1', locale: 'es' as LocaleCode },
      { path: '/en/p/expiredseo2', slug: 'expiredseo2', locale: 'en' as LocaleCode },
    ])
    .run(async ({ assert }, { path, slug, locale }) => {
      await setupExpiredPoem({ slug, locale })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 410)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.notInclude(head, 'rel="canonical"')
    })

  test('GET {path} omits hreflang alternates on error pages')
    .with([
      { path: '/p/expiredseo1', slug: 'expiredseo1', locale: 'es' as LocaleCode },
      { path: '/en/p/expiredseo2', slug: 'expiredseo2', locale: 'en' as LocaleCode },
    ])
    .run(async ({ assert }, { path, slug, locale }) => {
      await setupExpiredPoem({ slug, locale })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 410)
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.notInclude(head, 'rel="alternate"')
      assert.notInclude(head, 'hreflang=')
    })

  test('GET {path} emits the localized error description instead of the homepage description')
    .with([
      {
        path: '/p/expiredseo1',
        slug: 'expiredseo1',
        locale: 'es' as LocaleCode,
        homepageDescription: 'Una foto, un poema. Dura 24 horas.',
        expectedErrorDescription:
          'Cada foto y su poema se borran después de 24 horas y no se pueden recuperar.',
      },
      {
        path: '/en/p/expiredseo2',
        slug: 'expiredseo2',
        locale: 'en' as LocaleCode,
        homepageDescription: 'One photo, one poem. It lasts 24 hours.',
        expectedErrorDescription:
          'Every photo and its poem are deleted after 24 hours and can’t be recovered.',
      },
    ])
    .run(
      async ({ assert }, { path, slug, locale, homepageDescription, expectedErrorDescription }) => {
        await setupExpiredPoem({ slug, locale })

        const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
        const res = await fetch(`${baseUrl}${path}`)

        assert.equal(res.status, 410)
        const html = await res.text()
        const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
        assert.notInclude(head, homepageDescription)
        assert.match(
          head,
          new RegExp(`<meta[^>]*name="description"[^>]*content="${expectedErrorDescription}"`)
        )
      }
    )

  test('GET /sitemap.xml serves an XML urlset containing only evergreen localized URLs', async ({
    assert,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/sitemap.xml`)

    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'application/xml; charset=utf-8')
    const xml = await res.text()
    assert.include(xml, '<?xml version="1.0" encoding="UTF-8"?>')
    assert.include(
      xml,
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
    )
    const locs = Array.from(xml.matchAll(/<url>[\s\S]*?<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g)).map(
      (match) => match[1]
    )
    assert.deepEqual(locs, ['https://poesia.pics/', 'https://poesia.pics/en'])
  })

  test('GET /sitemap.xml includes reciprocal es, en, and x-default alternates inside {$self}')
    .with(['https://poesia.pics/', 'https://poesia.pics/en'])
    .run(async ({ assert }, loc) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}/sitemap.xml`)

      assert.equal(res.status, 200)
      const xml = await res.text()
      const urlEntries = xml.match(/<url>[\s\S]*?<\/url>/g) ?? []
      const entry = urlEntries.find((block) => block.includes(`<loc>${loc}</loc>`))
      assert.isDefined(entry)
      assert.include(
        entry!,
        '<xhtml:link rel="alternate" hreflang="es" href="https://poesia.pics/" />'
      )
      assert.include(
        entry!,
        '<xhtml:link rel="alternate" hreflang="en" href="https://poesia.pics/en" />'
      )
      assert.include(
        entry!,
        '<xhtml:link rel="alternate" hreflang="x-default" href="https://poesia.pics/" />'
      )
    })

  test('GET /robots.txt disallows uploads and health while keeping poem pages crawlable', async ({
    assert,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/robots.txt`)

    assert.equal(res.status, 200)
    const body = await res.text()
    assert.include(body, 'User-agent: *')
    assert.include(body, 'Disallow: /uploads/')
    assert.include(body, 'Disallow: /health/')
    assert.notInclude(body, 'Disallow: /p/')
  })

  test('GET /robots.txt declares the XML sitemap', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/robots.txt`)

    assert.equal(res.status, 200)
    const body = await res.text()
    assert.include(body, 'Sitemap: https://poesia.pics/sitemap.xml')
  })

  test('GET /uploads/* attaches X-Robots-Tag: noindex, noimageindex', async ({
    assert,
    cleanup,
  }) => {
    const key = 'poems/seo-robots-header-test.webp'
    const imageBuffer = await createTestImageBuffer({ width: 16, height: 16, format: 'webp' })
    const disk = drive.use('fs')
    await disk.put(key, imageBuffer, { contentType: 'image/webp' })
    cleanup(() => disk.delete(key))

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/uploads/${key}`)

    assert.equal(res.status, 200)
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, noimageindex')
  })

  test('GET /uploads/* serves stored WebP file bytes intact', async ({ assert, cleanup }) => {
    const key = 'poems/seo-robots-bytes-test.webp'
    const imageBuffer = await createTestImageBuffer({ width: 16, height: 16, format: 'webp' })
    const disk = drive.use('fs')
    await disk.put(key, imageBuffer, { contentType: 'image/webp' })
    cleanup(() => disk.delete(key))

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/uploads/${key}`)

    assert.equal(res.status, 200)
    assert.include(res.headers.get('content-type') ?? '', 'image/webp')
    const receivedBytes = Buffer.from(await res.arrayBuffer())
    assert.deepEqual(receivedBytes, imageBuffer)
  })

  test('GET {$self} returns 404 after removing the sample poem routes')
    .with(['/poem', '/en/poem'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)
      assert.equal(res.status, 404)
    })
})
