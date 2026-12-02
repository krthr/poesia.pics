import { access, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DateTime } from 'luxon'
import sharp from 'sharp'
import app from '@adonisjs/core/services/app'
import { freezeTime, test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import {
  createTestImageBuffer,
  setupActivePoem,
  setupActivePoemWithoutPalette,
  setupExpiredPoem,
  setupPendingExpirationPoem,
} from '#tests/helpers/poem_fakes'
import type { LocaleCode } from '#types/locale'
import type { MoodId } from '#types/moods'

const ES_HOME_TITLE = 'Convierte una foto en un poema gratis | poesia.pics'
const EN_HOME_TITLE = 'Turn a Photo into a Poem — Free, No Account | poesia.pics'
const ES_HOME_DESCRIPTION =
  'Convierte una foto en un poema único, gratis y sin cuenta. Elige una imagen y su tono para recibir un poema que dura 24 horas. Empieza con una foto.'
const EN_HOME_DESCRIPTION =
  'Turn a photo into a unique poem for free, with no account needed. Drop an image, choose how it should feel, and get a poem that lasts 24 hours. Start now.'

test.group('Poesia SSR routes', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test(
    'GET {path} server-renders HTML with lang="{locale}", title, meta description, and social tags'
  )
    .with([
      {
        path: '/',
        locale: 'es' as LocaleCode,
        seedSlug: undefined,
        seedTitle: undefined,
        seedMood: undefined as MoodId | undefined,
        expectedTitle: ES_HOME_TITLE,
        expectedDescription: ES_HOME_DESCRIPTION,
        expectedOgType: 'website',
        expectedOgLocale: 'es_ES',
        expectedOgLocaleAlternate: 'en_US',
        expectedOgImage: 'https://poesia.pics/og-es.png',
        expectedOgImageAlt: 'poesia.pics — Convierte una foto en un poema',
        expectedCanonical: 'https://poesia.pics/',
      },
      {
        path: '/en',
        locale: 'en' as LocaleCode,
        seedSlug: undefined,
        seedTitle: undefined,
        seedMood: undefined as MoodId | undefined,
        expectedTitle: EN_HOME_TITLE,
        expectedDescription: EN_HOME_DESCRIPTION,
        expectedOgType: 'website',
        expectedOgLocale: 'en_US',
        expectedOgLocaleAlternate: 'es_ES',
        expectedOgImage: 'https://poesia.pics/og-en.png',
        expectedOgImageAlt: 'poesia.pics — Turn a photo into a poem',
        expectedCanonical: 'https://poesia.pics/en',
      },
      {
        path: '/p/abc123',
        locale: 'es' as LocaleCode,
        seedSlug: 'abc123',
        seedTitle: 'Lo que guardó el agua',
        seedMood: 'nostalgic' as MoodId,
        expectedTitle: 'Lo que guardó el agua — poesia.pics',
        expectedDescription:
          '«Lo que guardó el agua» — un poema en tono nostálgico escrito para una fotografía en poesia.pics. Desaparece después de 24 horas.',
        expectedOgType: 'article',
        expectedOgLocale: 'es_ES',
        expectedOgLocaleAlternate: 'en_US',
        expectedOgImage: 'https://poesia.pics/p/abc123/og.jpg',
        expectedOgImageAlt: 'Lo que guardó el agua',
        expectedCanonical: 'https://poesia.pics/p/abc123',
      },
      {
        path: '/en/p/abc123',
        locale: 'en' as LocaleCode,
        seedSlug: 'abc123',
        seedTitle: 'What the water kept',
        seedMood: 'nostalgic' as MoodId,
        expectedTitle: 'What the water kept — poesia.pics',
        expectedDescription:
          '“What the water kept” — a nostalgic poem written for a photograph on poesia.pics. It disappears after 24 hours.',
        expectedOgType: 'article',
        expectedOgLocale: 'en_US',
        expectedOgLocaleAlternate: 'es_ES',
        expectedOgImage: 'https://poesia.pics/p/abc123/og.jpg',
        expectedOgImageAlt: 'What the water kept',
        expectedCanonical: 'https://poesia.pics/en/p/abc123',
      },
      {
        path: '/en/p/erotic1',
        locale: 'en' as LocaleCode,
        seedSlug: 'erotic1',
        seedTitle: 'Salt on the glass',
        seedMood: 'erotic' as MoodId,
        expectedTitle: 'Salt on the glass — poesia.pics',
        expectedDescription:
          '“Salt on the glass” — an erotic poem written for a photograph on poesia.pics. It disappears after 24 hours.',
        expectedOgType: 'article',
        expectedOgLocale: 'en_US',
        expectedOgLocaleAlternate: 'es_ES',
        expectedOgImage: 'https://poesia.pics/p/erotic1/og.jpg',
        expectedOgImageAlt: 'Salt on the glass',
        expectedCanonical: 'https://poesia.pics/en/p/erotic1',
      },
    ])
    .run(
      async (
        { assert },
        {
          path,
          locale,
          seedSlug,
          seedTitle,
          seedMood,
          expectedTitle,
          expectedDescription,
          expectedOgType,
          expectedOgLocale,
          expectedOgLocaleAlternate,
          expectedOgImage,
          expectedOgImageAlt,
          expectedCanonical,
        }
      ) => {
        using fakeDisk = drive.fake('fs')
        void fakeDisk

        if (seedSlug) {
          await setupActivePoem({ slug: seedSlug, locale, title: seedTitle, mood: seedMood })
        }

        const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
        const res = await fetch(`${baseUrl}${path}`)

        assert.equal(res.status, 200)
        const html = await res.text()
        assert.include(html, `lang="${locale}"`)
        assert.include(html, 'data-server-rendered="true"')
        assert.include(html, `<title data-inertia="">${expectedTitle}</title>`)
        assert.equal((html.match(/<title\b/g) ?? []).length, 1)
        assert.include(html, `name="description" content="${expectedDescription}"`)
        assert.include(html, `rel="canonical" href="${expectedCanonical}"`)

        // Open Graph tags
        assert.include(html, `property="og:title" content="${expectedTitle}"`)
        assert.include(html, `property="og:description" content="${expectedDescription}"`)
        assert.include(html, `property="og:type" content="${expectedOgType}"`)
        assert.include(html, `property="og:url" content="${expectedCanonical}"`)
        assert.include(html, `property="og:image" content="${expectedOgImage}"`)
        assert.include(html, 'property="og:image:width" content="1200"')
        assert.include(html, 'property="og:image:height" content="630"')
        assert.include(html, `property="og:image:alt" content="${expectedOgImageAlt}"`)
        assert.include(html, `property="og:locale" content="${expectedOgLocale}"`)
        assert.include(
          html,
          `property="og:locale:alternate" content="${expectedOgLocaleAlternate}"`
        )
        assert.include(html, 'property="og:site_name" content="poesia.pics"')

        // Twitter / X Card tags
        assert.include(html, 'name="twitter:card" content="summary_large_image"')
        assert.include(html, `name="twitter:title" content="${expectedTitle}"`)
        assert.include(html, `name="twitter:description" content="${expectedDescription}"`)
        assert.include(html, `name="twitter:image" content="${expectedOgImage}"`)

        // Unmounted <Teleport> placeholders break Vue SSR hydration when Inertia does not inject teleports
        assert.notInclude(html, '<!--teleport start-->')
      }
    )

  test('GET /p/:id uses the preview subdomain origin for og:image, twitter:image, and og:url', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    await setupActivePoem({ slug: 'prevog001', locale: 'es', title: 'Luz en el banco' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/prevog001`, {
      headers: { 'X-Forwarded-Host': 'pr-12.poesia.pics' },
    })

    assert.equal(res.status, 200)
    const html = await res.text()
    assert.include(html, 'property="og:url" content="https://pr-12.poesia.pics/p/prevog001"')
    assert.include(
      html,
      'property="og:image" content="https://pr-12.poesia.pics/p/prevog001/og.jpg"'
    )
    assert.include(
      html,
      'name="twitter:image" content="https://pr-12.poesia.pics/p/prevog001/og.jpg"'
    )
  })

  test('GET /p/:id ignores untrusted Host headers when building og:image and og:url', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    await setupActivePoem({ slug: 'evilhost1', locale: 'es', title: 'Luz en el banco' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/evilhost1`, {
      headers: { 'X-Forwarded-Host': 'evil.example' },
    })

    assert.equal(res.status, 200)
    const html = await res.text()
    assert.include(html, 'property="og:url" content="https://poesia.pics/p/evilhost1"')
    assert.include(html, 'property="og:image" content="https://poesia.pics/p/evilhost1/og.jpg"')
  })

  test(
    'GET {path} server-renders editorial content, unique metadata, canonical, and reciprocal hreflang'
  )
    .with([
      {
        path: '/acerca',
        locale: 'es' as LocaleCode,
        expectedTitle: '<title data-inertia="">Acerca de — poesia.pics</title>',
        expectedDescriptionSnippet: 'Cómo funciona poesia.pics',
        expectedCanonical: 'https://poesia.pics/acerca',
        expectedEsHref: 'https://poesia.pics/acerca',
        expectedEnHref: 'https://poesia.pics/en/about',
        expectedSwitchHref: 'href="/en/about"',
        expectedContentSnippets: ['Los ocho tonos', 'JPG, PNG, WebP, AVIF o HEIC', '20 MB'],
      },
      {
        path: '/en/about',
        locale: 'en' as LocaleCode,
        expectedTitle: '<title data-inertia="">About — poesia.pics</title>',
        expectedDescriptionSnippet: 'How poesia.pics works',
        expectedCanonical: 'https://poesia.pics/en/about',
        expectedEsHref: 'https://poesia.pics/acerca',
        expectedEnHref: 'https://poesia.pics/en/about',
        expectedSwitchHref: 'href="/acerca"',
        expectedContentSnippets: ['The eight moods', 'JPG, PNG, WebP, AVIF, and HEIC', '20 MB'],
      },
      {
        path: '/privacidad',
        locale: 'es' as LocaleCode,
        expectedTitle: '<title data-inertia="">Política de privacidad — poesia.pics</title>',
        expectedDescriptionSnippet: 'Política de privacidad de poesia.pics',
        expectedCanonical: 'https://poesia.pics/privacidad',
        expectedEsHref: 'https://poesia.pics/privacidad',
        expectedEnHref: 'https://poesia.pics/en/privacy',
        expectedSwitchHref: 'href="/en/privacy"',
        expectedContentSnippets: ['OpenRouter', '410 Gone', 'XSRF-TOKEN', 'hola@poesia.pics'],
      },
      {
        path: '/en/privacy',
        locale: 'en' as LocaleCode,
        expectedTitle: '<title data-inertia="">Privacy Policy — poesia.pics</title>',
        expectedDescriptionSnippet: 'poesia.pics privacy policy',
        expectedCanonical: 'https://poesia.pics/en/privacy',
        expectedEsHref: 'https://poesia.pics/privacidad',
        expectedEnHref: 'https://poesia.pics/en/privacy',
        expectedSwitchHref: 'href="/privacidad"',
        expectedContentSnippets: ['OpenRouter', '410 Gone', 'XSRF-TOKEN', 'hola@poesia.pics'],
      },
    ])
    .run(
      async (
        { assert },
        {
          path,
          locale,
          expectedTitle,
          expectedDescriptionSnippet,
          expectedCanonical,
          expectedEsHref,
          expectedEnHref,
          expectedSwitchHref,
          expectedContentSnippets,
        }
      ) => {
        const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
        const res = await fetch(`${baseUrl}${path}`)

        assert.equal(res.status, 200)
        const html = await res.text()
        assert.include(html, `lang="${locale}"`)
        assert.include(html, 'data-server-rendered="true"')
        assert.include(html, expectedTitle)
        assert.equal((html.match(/<title\b/g) ?? []).length, 1)
        assert.include(html, expectedDescriptionSnippet)
        assert.include(html, `rel="canonical" href="${expectedCanonical}"`)
        assert.include(html, `rel="alternate" hreflang="es" href="${expectedEsHref}"`)
        assert.include(html, `rel="alternate" hreflang="en" href="${expectedEnHref}"`)
        assert.include(html, `rel="alternate" hreflang="x-default" href="${expectedEsHref}"`)
        assert.include(html, expectedSwitchHref)
        assert.notInclude(html, '<!--teleport start-->')

        for (const snippet of expectedContentSnippets) {
          assert.include(html, snippet)
        }
      }
    )

  test('GET {path} exposes SSR links to the localized About and Privacy pages')
    .with([
      { path: '/', aboutHref: '/acerca', privacyHref: '/privacidad' },
      { path: '/en', aboutHref: '/en/about', privacyHref: '/en/privacy' },
    ])
    .run(async ({ assert }, { path, aboutHref, privacyHref }) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      assert.include(html, `href="${aboutHref}"`)
      assert.include(html, `href="${privacyHref}"`)
    })

  test('GET {path} server-renders valid WebSite and WebApplication JSON-LD for "{locale}"')
    .with([
      {
        path: '/',
        locale: 'es' as LocaleCode,
        expectedUrl: 'https://poesia.pics/',
        expectedAppName: 'poesia.pics — Convierte una foto en un poema',
        expectedDescription: ES_HOME_DESCRIPTION,
      },
      {
        path: '/en',
        locale: 'en' as LocaleCode,
        expectedUrl: 'https://poesia.pics/en',
        expectedAppName: 'poesia.pics — Turn a photo into a poem',
        expectedDescription: EN_HOME_DESCRIPTION,
      },
    ])
    .run(
      async ({ assert }, { path, locale, expectedUrl, expectedAppName, expectedDescription }) => {
        const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
        const res = await fetch(`${baseUrl}${path}`)

        assert.equal(res.status, 200)
        const html = await res.text()
        const match = html.match(
          /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/
        )
        assert.isNotNull(match)

        const parsed = JSON.parse(match![1].trim())
        assert.equal(parsed['@context'], 'https://schema.org')
        assert.isArray(parsed['@graph'])

        const website = parsed['@graph'].find((node: any) => node['@type'] === 'WebSite')
        const webApp = parsed['@graph'].find((node: any) => node['@type'] === 'WebApplication')

        assert.isDefined(website)
        assert.equal(website.name, 'poesia.pics')
        assert.equal(website.url, expectedUrl)
        assert.equal(website.inLanguage, locale)
        assert.equal(website.description, expectedDescription)

        assert.isDefined(webApp)
        assert.equal(webApp.name, expectedAppName)
        assert.equal(webApp.url, expectedUrl)
        assert.equal(webApp.inLanguage, locale)
        assert.equal(webApp.description, expectedDescription)
        assert.equal(webApp.applicationCategory, 'EntertainmentApplication')
        assert.isTrue(webApp.isAccessibleForFree)
        assert.equal(webApp.offers['@type'], 'Offer')
        assert.equal(webApp.offers.price, 0)
      }
    )

  test('GET {path} renders a single keyword-aligned h1 and h2 mood heading')
    .with([
      {
        path: '/',
        expectedH1: 'Convierte una foto en un poema',
        expectedH2: 'Luego, ¿cómo debería sentirse?',
      },
      {
        path: '/en',
        expectedH1: 'Turn a photo into a poem',
        expectedH2: 'Then, how should it feel?',
      },
    ])
    .run(async ({ assert }, { path, expectedH1, expectedH2 }) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      assert.equal((html.match(/<h1\b/g) ?? []).length, 1)
      const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)
      assert.isNotNull(h1Match)
      assert.equal(h1Match![1].trim(), expectedH1)

      const h2Match = html.match(/<h2[^>]*id="mood-heading"[^>]*>([\s\S]*?)<\/h2>/)
      assert.isNotNull(h2Match)
      assert.equal(h2Match![1].trim(), expectedH2)
    })

  test('GET {path} renders standard anchor links for navigating back to create a new photo')
    .with([
      { path: '/p/anchor01', locale: 'es' as LocaleCode, expectedHref: '/' },
      { path: '/en/p/anchor01', locale: 'en' as LocaleCode, expectedHref: '/en' },
    ])
    .run(async ({ assert }, { path, locale, expectedHref }) => {
      using fakeDisk = drive.fake('fs')
      void fakeDisk

      await setupActivePoem({ slug: 'anchor01', locale, title: 'Tarde en el puerto' })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      const html = await res.text()
      const anchorTags = html.match(/<a\b[^>]*>/g) ?? []
      assert.isTrue(
        anchorTags.some(
          (tag) => tag.includes('class="new-photo-link"') && tag.includes(`href="${expectedHref}"`)
        )
      )
      assert.isTrue(
        anchorTags.some(
          (tag) =>
            tag.includes('class="mobile-new-photo"') && tag.includes(`href="${expectedHref}"`)
        )
      )
    })

  test('GET {$self} serves the static OG preview image')
    .with(['/og-es.png', '/og-en.png'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      assert.include(res.headers.get('content-type') ?? '', 'image/png')
    })

  test('GET /p/:id/og.jpg renders a 1200x630 JPEG preview for a {label} poem photo')
    .with([
      { label: 'portrait', slug: 'ogport001', width: 600, height: 900 },
      { label: 'landscape', slug: 'ogland001', width: 1200, height: 675 },
    ])
    .run(async ({ assert }, { slug, width, height }) => {
      using fakeDisk = drive.fake('fs')
      void fakeDisk

      const poem = await setupActivePoem({ slug })
      const photoBuffer = await createTestImageBuffer({ width, height, format: 'webp' })
      await drive.use().put(poem.photoKey!, photoBuffer, { contentType: 'image/webp' })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

      assert.equal(res.status, 200)
      assert.include(res.headers.get('content-type') ?? '', 'image/jpeg')
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
      assert.equal(res.headers.get('x-robots-tag'), 'noindex')
      assert.equal(res.headers.get('cache-control'), 'public, max-age=3600')
      assert.deepEqual(res.headers.getSetCookie(), [])

      const body = Buffer.from(await res.arrayBuffer())
      const metadata = await sharp(body).metadata()
      assert.equal(metadata.format, 'jpeg')
      assert.equal(metadata.width, 1200)
      assert.equal(metadata.height, 630)
    })

  test(
    'GET /p/:id/og.jpg bounds Cache-Control to {expectedMaxAge}s when {remainingSeconds}s remain'
  )
    .with([
      { slug: 'ogttl2h01', remainingSeconds: 7200, expectedMaxAge: 3600 },
      { slug: 'ogttl30m1', remainingSeconds: 1800, expectedMaxAge: 1800 },
      { slug: 'ogttl61s1', remainingSeconds: 61, expectedMaxAge: 61 },
      { slug: 'ogttl60s1', remainingSeconds: 60, expectedMaxAge: 60 },
      { slug: 'ogttl45s1', remainingSeconds: 45, expectedMaxAge: 45 },
    ])
    .run(async ({ assert }, { slug, remainingSeconds, expectedMaxAge }) => {
      using fakeDisk = drive.fake('fs')
      void fakeDisk

      const now = DateTime.fromISO('2026-12-02T12:00:00.000Z')
      freezeTime(now.toJSDate())
      const poem = await setupActivePoem({
        slug,
        expiresAt: now.plus({ seconds: remainingSeconds }),
      })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

      assert.equal(res.status, 200)
      assert.equal(res.headers.get('cache-control'), `public, max-age=${expectedMaxAge}`)
    })

  test('GET /p/:id/og.jpg persists the cached preview when more than 60 seconds remain', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')

    const now = DateTime.fromISO('2026-12-02T12:00:00.000Z')
    freezeTime(now.toJSDate())
    const poem = await setupActivePoem({
      slug: 'ogpers61s',
      expiresAt: now.plus({ seconds: 61 }),
    })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    assert.equal(res.status, 200)
    fakeDisk.assertExists(poem.ogImageKey())
  })

  test('GET /p/:id/og.jpg skips persisting the cached preview when {remainingSeconds}s remain')
    .with([
      { slug: 'ognop60s1', remainingSeconds: 60 },
      { slug: 'ognop30s1', remainingSeconds: 30 },
    ])
    .run(async ({ assert }, { slug, remainingSeconds }) => {
      using fakeDisk = drive.fake('fs')

      const now = DateTime.fromISO('2026-12-02T12:00:00.000Z')
      freezeTime(now.toJSDate())
      const poem = await setupActivePoem({
        slug,
        expiresAt: now.plus({ seconds: remainingSeconds }),
      })

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

      assert.equal(res.status, 200)
      fakeDisk.assertMissing(poem.ogImageKey())
    })

  test('GET /p/:id/og.jpg reuses the cached JPEG preview on subsequent requests', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')

    const poem = await setupActivePoem({ slug: 'ogcache01' })
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`

    const first = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)
    assert.equal(first.status, 200)
    const firstBytes = Buffer.from(await first.arrayBuffer())
    fakeDisk.assertExists(poem.ogImageKey())

    await drive.use().delete(poem.photoKey!)

    const second = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)
    assert.equal(second.status, 200)
    assert.deepEqual(Buffer.from(await second.arrayBuffer()), firstBytes)
  })

  test('GET /p/:id/og.jpg renders a 1200x630 JPEG preview when a poem has no stored palette', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupActivePoemWithoutPalette({ slug: 'ognopal01' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    assert.equal(res.status, 200)
    assert.include(res.headers.get('content-type') ?? '', 'image/jpeg')

    const body = Buffer.from(await res.arrayBuffer())
    const metadata = await sharp(body).metadata()
    assert.equal(metadata.format, 'jpeg')
    assert.equal(metadata.width, 1200)
    assert.equal(metadata.height, 630)
  })

  test('GET /p/:id/og.jpg returns 410 when a poem has passed expiry', async ({ assert }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupPendingExpirationPoem({ slug: 'ogdue0001' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    assert.equal(res.status, 410)
  })

  test('GET /p/:id/og.jpg marks a past-expiry poem as expired in the database', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupPendingExpirationPoem({ slug: 'ogdue0002' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    await poem.refresh()
    assert.isNotNull(poem.expiredAt)
    assert.isNull(poem.photoKey)
  })

  test('GET /p/:id/og.jpg deletes the stored photo when a poem has passed expiry', async () => {
    using fakeDisk = drive.fake('fs')

    const poem = await setupPendingExpirationPoem({ slug: 'ogdue0003' })
    const photoKey = poem.photoKey!

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    fakeDisk.assertMissing(photoKey)
  })

  test('GET /p/:id/og.jpg deletes a cached OG preview when a poem has passed expiry', async () => {
    using fakeDisk = drive.fake('fs')

    const poem = await setupPendingExpirationPoem({ slug: 'ogdue0004' })
    const ogKey = poem.ogImageKey()
    await drive.use().put(ogKey, Buffer.from('cached-og'), { contentType: 'image/jpeg' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    fakeDisk.assertMissing(ogKey)
  })

  test('GET /p/:id/og.jpg returns 404 when the stored photo file is missing', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupActivePoem({ slug: 'ogmiss001' })
    await drive.use().delete(poem.photoKey!)

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    assert.equal(res.status, 404)
  })

  test('GET /p/:id/og.jpg returns 410 for an already expired poem', async ({ assert }) => {
    const poem = await setupExpiredPoem({ slug: 'ogexp0001' })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}/og.jpg`)

    assert.equal(res.status, 410)
  })

  test('GET /p/:id/og.jpg returns 404 for an unknown poem slug', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/doesnotexist/og.jpg`)

    assert.equal(res.status, 404)
  })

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
        expectedTitle: '410 — poesia.pics',
        homepageDescription: ES_HOME_DESCRIPTION,
        expectedErrorDescription:
          'Cada foto y su poema se borran después de 24 horas y no se pueden recuperar.',
      },
      {
        path: '/en/p/expiredseo2',
        slug: 'expiredseo2',
        locale: 'en' as LocaleCode,
        expectedTitle: '410 — poesia.pics',
        homepageDescription: EN_HOME_DESCRIPTION,
        expectedErrorDescription:
          'Every photo and its poem are deleted after 24 hours and can’t be recovered.',
      },
    ])
    .run(
      async (
        { assert },
        { path, slug, locale, expectedTitle, homepageDescription, expectedErrorDescription }
      ) => {
        await setupExpiredPoem({ slug, locale })

        const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
        const res = await fetch(`${baseUrl}${path}`)

        assert.equal(res.status, 410)
        const html = await res.text()
        const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? ''
        assert.include(head, `<title data-inertia="">${expectedTitle}</title>`)
        assert.notInclude(head, homepageDescription)
        assert.include(head, `name="description" content="${expectedErrorDescription}"`)
        assert.include(head, `property="og:description" content="${expectedErrorDescription}"`)
      }
    )

  test('GET /sitemap.xml serves an XML urlset containing only evergreen localized URLs', async ({
    assert,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/sitemap.xml`)

    assert.equal(res.status, 200)
    assert.include(res.headers.get('content-type') ?? '', 'application/xml')
    const xml = await res.text()
    assert.include(xml, '<?xml version="1.0" encoding="UTF-8"?>')
    assert.include(
      xml,
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
    )
    const locs = Array.from(xml.matchAll(/<url>[\s\S]*?<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g)).map(
      (match) => match[1]
    )
    assert.deepEqual(locs, [
      'https://poesia.pics/',
      'https://poesia.pics/en',
      'https://poesia.pics/acerca',
      'https://poesia.pics/en/about',
      'https://poesia.pics/privacidad',
      'https://poesia.pics/en/privacy',
    ])
  })

  test('GET /sitemap.xml includes reciprocal es, en, and x-default alternates inside {loc}')
    .with([
      {
        loc: 'https://poesia.pics/',
        esHref: 'https://poesia.pics/',
        enHref: 'https://poesia.pics/en',
      },
      {
        loc: 'https://poesia.pics/en',
        esHref: 'https://poesia.pics/',
        enHref: 'https://poesia.pics/en',
      },
      {
        loc: 'https://poesia.pics/acerca',
        esHref: 'https://poesia.pics/acerca',
        enHref: 'https://poesia.pics/en/about',
      },
      {
        loc: 'https://poesia.pics/en/about',
        esHref: 'https://poesia.pics/acerca',
        enHref: 'https://poesia.pics/en/about',
      },
      {
        loc: 'https://poesia.pics/privacidad',
        esHref: 'https://poesia.pics/privacidad',
        enHref: 'https://poesia.pics/en/privacy',
      },
      {
        loc: 'https://poesia.pics/en/privacy',
        esHref: 'https://poesia.pics/privacidad',
        enHref: 'https://poesia.pics/en/privacy',
      },
    ])
    .run(async ({ assert }, { loc, esHref, enHref }) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}/sitemap.xml`)

      assert.equal(res.status, 200)
      const xml = await res.text()
      const urlEntries = xml.match(/<url>[\s\S]*?<\/url>/g) ?? []
      const entry = urlEntries.find((block) => block.includes(`<loc>${loc}</loc>`))
      assert.isDefined(entry)
      assert.include(entry!, `<xhtml:link rel="alternate" hreflang="es" href="${esHref}" />`)
      assert.include(entry!, `<xhtml:link rel="alternate" hreflang="en" href="${enHref}" />`)
      assert.include(entry!, `<xhtml:link rel="alternate" hreflang="x-default" href="${esHref}" />`)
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

  test('GET {$self} returns 404 without canonical or hreflang tags')
    .with(['/poem', '/en/poem', '/about', '/privacy'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)
      assert.equal(res.status, 404)
      const html = await res.text()
      assert.notInclude(html, 'rel="canonical"')
      assert.notInclude(html, 'rel="alternate"')
    })

  test('GET / server-renders without external Google Fonts stylesheet or preconnect links', async ({
    assert,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/`)

    assert.equal(res.status, 200)
    const html = await res.text()
    assert.notInclude(html, 'fonts.googleapis.com')
    assert.notInclude(html, 'fonts.gstatic.com')
  })

  test('GET /p/:id server-renders a single prioritized hero image with explicit dimensions', async ({
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupActivePoem({
      slug: 'heroimg123',
      title: 'Luz sobre piedra',
    })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/p/${poem.slug}`)

    assert.equal(res.status, 200)
    const html = await res.text()
    const imgTags = html.match(/<img\b[^>]*>/g) ?? []
    assert.lengthOf(imgTags, 1)
    assert.include(imgTags[0], 'fetchpriority="high"')
    assert.include(imgTags[0], 'decoding="async"')
    assert.include(imgTags[0], `width="${poem.photoWidth}"`)
    assert.include(imgTags[0], `height="${poem.photoHeight}"`)
  })
})

test.group('Static asset caching', () => {
  test('GET {$self} serves non-fingerprinted static files with a short Cache-Control lifetime')
    .with(['/robots.txt', '/favicon.ico'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      assert.equal(res.headers.get('cache-control'), 'public, max-age=3600')
    })

  test('GET /assets/* serves fingerprinted bundles with long-lived immutable Cache-Control', async ({
    assert,
    cleanup,
  }) => {
    const assetsDir = app.publicPath('assets')
    const assetsDirExisted = await access(assetsDir)
      .then(() => true)
      .catch(() => false)
    const probeFileName = '__cache-header-probe.txt'
    const probePath = join(assetsDir, probeFileName)

    await mkdir(assetsDir, { recursive: true })
    await writeFile(probePath, 'ok')
    cleanup(async () => {
      await rm(probePath, { force: true })
      if (!assetsDirExisted) {
        await rm(assetsDir, { recursive: true, force: true })
      }
    })

    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/assets/${probeFileName}`)

    assert.equal(res.status, 200)
    assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  })
})
