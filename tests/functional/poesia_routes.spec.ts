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
})
