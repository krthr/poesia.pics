import { test } from '@japa/runner'

interface InertiaPagePayload {
  component: string
  version: string
  props: {
    locale: string
    translations: Record<string, string>
    poemId?: string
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

test.group('Poesia routes', () => {
  const routes = [
    { path: '/', component: 'home', locale: 'es', poemId: undefined },
    { path: '/en', component: 'home', locale: 'en', poemId: undefined },
    { path: '/poem', component: 'poem', locale: 'es', poemId: 'k3v9' },
    { path: '/en/poem', component: 'poem', locale: 'en', poemId: 'k3v9' },
    { path: '/p/abc123', component: 'poem', locale: 'es', poemId: 'abc123' },
    { path: '/en/p/abc123', component: 'poem', locale: 'en', poemId: 'abc123' },
  ]

  for (const { path, component, locale, poemId } of routes) {
    test(`GET ${path} renders ${component} with locale ${locale}`, async ({ assert }) => {
      const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
      const htmlRes = await fetch(`${baseUrl}${path}`)
      assert.equal(htmlRes.status, 200)
      const html = await htmlRes.text()
      const initialPage = extractInertiaPage(html)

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
      if (poemId !== undefined) {
        assert.equal(body.props.poemId, poemId)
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
