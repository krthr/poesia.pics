import { test } from '@japa/runner'

test.group('Health checks', () => {
  test('GET /health/live returns 200 with ok status', async ({ assert }) => {
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`
    const res = await fetch(`${baseUrl}/health/live`)

    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { status: 'ok' })
  })
})
