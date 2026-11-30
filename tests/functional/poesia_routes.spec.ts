import { test } from '@japa/runner'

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
      const res = await fetch(`${baseUrl}${path}`, {
        headers: {
          'X-Inertia': 'true',
          'Accept': 'application/json',
        },
      })

      assert.equal(res.status, 200)
      const body = (await res.json()) as {
        component: string
        props: { locale: string; poemId?: string }
      }
      assert.equal(body.component, component)
      assert.equal(body.props.locale, locale)
      if (poemId !== undefined) {
        assert.equal(body.props.poemId, poemId)
      }
    })
  }

  test('HTML response sets lang attribute from locale prefix', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`

    const esHtml = await (await fetch(`${baseUrl}/`)).text()
    assert.include(esHtml, 'lang="es"')
    assert.include(esHtml, 'EB+Garamond')

    const enHtml = await (await fetch(`${baseUrl}/en`)).text()
    assert.include(enHtml, 'lang="en"')
  })
})
