import { access, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import { setupActivePoem } from '#tests/helpers/poem_fakes'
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

  test('GET {$self} returns 404 after removing the sample poem routes')
    .with(['/poem', '/en/poem'])
    .run(async ({ assert }, path) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const res = await fetch(`${baseUrl}${path}`)
      assert.equal(res.status, 404)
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
