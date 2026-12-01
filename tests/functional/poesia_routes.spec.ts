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

  test('GET {path} emits es, en, and x-default hreflang alternates without noindex')
    .with([
      { path: '/', expectedCanonical: 'https://poesia.pics/' },
      { path: '/en', expectedCanonical: 'https://poesia.pics/en' },
    ])
    .run(async ({ assert }, { path, expectedCanonical }) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      assert.isNull(res.headers.get('x-robots-tag'))
      const html = await res.text()
      const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
      assert.match(head, new RegExp(`<link[^>]*rel="canonical"[^>]*href="${expectedCanonical}"`))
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
      assert.notInclude(head, 'name="robots"')
    })

  test('GET {path} emits noindex, nofollow and omits hreflang alternates on ephemeral poem pages')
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
      assert.notInclude(head, 'rel="alternate"')
      assert.notInclude(head, 'hreflang=')
    })

  test(
    'GET {path} emits noindex and omits canonical, hreflang, and homepage description on error pages'
  )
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
        assert.match(head, /<meta[^>]*name="robots"[^>]*content="noindex"/)
        assert.notInclude(head, 'rel="canonical"')
        assert.notInclude(head, 'rel="alternate"')
        assert.notInclude(head, 'hreflang=')
        assert.notInclude(head, homepageDescription)
        assert.match(
          head,
          new RegExp(`<meta[^>]*name="description"[^>]*content="${expectedErrorDescription}"`)
        )
      }
    )

  test('GET /sitemap.xml serves an XML sitemap with reciprocal hreflang entries', async ({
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
    assert.include(xml, '<loc>https://poesia.pics/</loc>')
    assert.include(xml, '<loc>https://poesia.pics/en</loc>')
    assert.equal(
      (
        xml.match(
          /<xhtml:link rel="alternate" hreflang="es" href="https:\/\/poesia\.pics\/" \/>/g
        ) ?? []
      ).length,
      2
    )
    assert.equal(
      (
        xml.match(
          /<xhtml:link rel="alternate" hreflang="en" href="https:\/\/poesia\.pics\/en" \/>/g
        ) ?? []
      ).length,
      2
    )
    assert.equal(
      (
        xml.match(
          /<xhtml:link rel="alternate" hreflang="x-default" href="https:\/\/poesia\.pics\/" \/>/g
        ) ?? []
      ).length,
      2
    )
    assert.notInclude(xml, '/p/')
    assert.notInclude(xml, '/uploads/')
    assert.notInclude(xml, '/health/')
  })

  test('GET /robots.txt disallows uploads and health, keeps poems crawlable, and declares the sitemap', async ({
    assert,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/robots.txt`)

    assert.equal(res.status, 200)
    const body = await res.text()
    assert.include(body, 'User-agent: *')
    assert.include(body, 'Disallow: /uploads/')
    assert.include(body, 'Disallow: /health/')
    assert.include(body, 'Sitemap: https://poesia.pics/sitemap.xml')
    assert.notInclude(body, 'Disallow: /p/')
  })

  test('GET /uploads/* serves uploaded files with X-Robots-Tag: noindex, noimageindex', async ({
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
