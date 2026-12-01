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
        expectedContentSnippets: [
          'OpenRouter',
          'Google Fonts',
          '410 Gone',
          'XSRF-TOKEN',
          'hola@poesia.pics',
        ],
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
        expectedContentSnippets: [
          'OpenRouter',
          'Google Fonts',
          '410 Gone',
          'XSRF-TOKEN',
          'hola@poesia.pics',
        ],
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
})
