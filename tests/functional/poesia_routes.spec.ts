import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import { createSeededPoem } from '#tests/helpers/poem_fakes'

interface InertiaPagePayload {
  component: string
  version: string
  props: {
    locale: string
    translations: Record<string, string>
    poem?: { slug: string } | null
    preferences?: unknown
    user?: unknown
  }
}

function extractInertiaPage(html: string): InertiaPagePayload {
  const scriptMatch = html.match(/<script[^>]+data-page="app"[^>]*>([\s\S]*?)<\/script>/)
  if (scriptMatch?.[1]) {
    return JSON.parse(scriptMatch[1]) as InertiaPagePayload
  }

  const attrMatch = html.match(/data-page="([^"]+)"/)
  if (!attrMatch?.[1]) {
    throw new Error('Could not find Inertia page payload in HTML response')
  }
  const decoded = attrMatch[1]
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
  return JSON.parse(decoded) as InertiaPagePayload
}

test.group('Poesia routes', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  const routes = [
    {
      path: '/',
      component: 'home',
      locale: 'es',
      seedSlug: undefined,
      expectedClass: 'home-page',
      expectedTitle: '<title data-inertia="">poesia.pics</title>',
      expectedCanonical: 'https://poesia.pics/',
    },
    {
      path: '/en',
      component: 'home',
      locale: 'en',
      seedSlug: undefined,
      expectedClass: 'home-page',
      expectedTitle: '<title data-inertia="">poesia.pics</title>',
      expectedCanonical: 'https://poesia.pics/en',
    },
    {
      path: '/poem',
      component: 'poem',
      locale: 'es',
      seedSlug: undefined,
      expectedClass: 'poem-page',
      expectedTitle: 'Lo que guardó el agua — poesia.pics</title>',
      expectedCanonical: 'https://poesia.pics/poem',
    },
    {
      path: '/en/poem',
      component: 'poem',
      locale: 'en',
      seedSlug: undefined,
      expectedClass: 'poem-page',
      expectedTitle: 'What the water kept — poesia.pics</title>',
      expectedCanonical: 'https://poesia.pics/en/poem',
    },
    {
      path: '/p/abc123',
      component: 'poem',
      locale: 'es',
      seedSlug: 'abc123',
      seedTitle: 'Lo que guardó el agua',
      expectedClass: 'poem-page',
      expectedTitle: 'Lo que guardó el agua — poesia.pics</title>',
      expectedCanonical: 'https://poesia.pics/p/abc123',
    },
    {
      path: '/en/p/abc123',
      component: 'poem',
      locale: 'en',
      seedSlug: 'abc123',
      seedTitle: 'What the water kept',
      expectedClass: 'poem-page',
      expectedTitle: 'What the water kept — poesia.pics</title>',
      expectedCanonical: 'https://poesia.pics/en/p/abc123',
    },
  ]

  for (const {
    path,
    component,
    locale,
    seedSlug,
    seedTitle,
    expectedClass,
    expectedTitle,
    expectedCanonical,
  } of routes) {
    test(`GET ${path} server-renders ${component} with locale ${locale}`, async ({ assert }) => {
      using _fakeDisk = drive.fake('fs')
      if (seedSlug) {
        await createSeededPoem({
          slug: seedSlug,
          locale: locale as 'es' | 'en',
          title: seedTitle,
        })
      }

      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const htmlRes = await fetch(`${baseUrl}${path}`)
      assert.equal(htmlRes.status, 200)
      const html = await htmlRes.text()
      const initialPage = extractInertiaPage(html)

      // SSR assertions: initial HTML contains rendered Vue markup and Inertia head tags
      assert.include(html, 'data-server-rendered="true"')
      assert.include(html, `class="${expectedClass}"`)
      assert.include(html, expectedTitle)
      assert.include(html, `href="${expectedCanonical}"`)
      assert.equal((html.match(/<title\b/g) ?? []).length, 1)
      // Unmounted <Teleport> placeholders break Vue SSR hydration when Inertia does not inject teleports
      assert.notInclude(html, '<!--teleport start-->')

      const res = await fetch(`${baseUrl}${path}`, {
        headers: {
          'X-Inertia': 'true',
          'X-Inertia-Version': initialPage.version,
          'Accept': 'application/json',
        },
      })

      assert.equal(res.status, 200)
      const body = (await res.json()) as InertiaPagePayload
      assert.equal(body.component, component)
      assert.equal(body.props.locale, locale)
      assert.isObject(body.props.translations)
      assert.isString(body.props.translations['home.writePoem'])
      assert.isUndefined(body.props.preferences)
      assert.isUndefined(body.props.user)
      if (seedSlug !== undefined) {
        assert.equal(body.props.poem?.slug, seedSlug)
      }
    })
  }

  test('HTML response sets lang from @adonisjs/i18n and omits theme attributes', async ({
    assert,
  }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`

    const esRes = await fetch(`${baseUrl}/`)
    const esHtml = await esRes.text()
    assert.include(esHtml, 'lang="es"')
    assert.include(esHtml, 'EB+Garamond')
    assert.notInclude(esHtml, 'data-theme')

    const enRes = await fetch(`${baseUrl}/en`)
    const enHtml = await enRes.text()
    assert.include(enHtml, 'lang="en"')
    assert.notInclude(enHtml, 'data-theme')
  })

  test('removed starter routes return 404', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`

    for (const removedPath of ['/login', '/signup', '/dashboard']) {
      const res = await fetch(`${baseUrl}${removedPath}`)
      assert.equal(res.status, 404)
    }
  })
})
