import { test } from '@japa/runner'
import { Locale } from '#shared/locale'
import type { LocaleCode, LocaleTarget } from '#types/locale'

test.group('Locale', () => {
  test('resolves {url} to locale {expected}')
    .with([
      { url: '/', expected: 'es' },
      { url: '/p/k3v9', expected: 'es' },
      { url: '/en', expected: 'en' },
      { url: '/en/p/k3v9', expected: 'en' },
    ] as const)
    .run(({ assert }, { url, expected }) => {
      assert.equal(Locale.fromUrl(url).code, expected)
    })

  test('builds path {expected} for locale {code}')
    .with([
      { code: 'es' as LocaleCode, target: '/' as LocaleTarget, expected: '/' },
      { code: 'en' as LocaleCode, target: '/' as LocaleTarget, expected: '/en' },
      {
        code: 'es' as LocaleCode,
        target: { name: 'p-id', params: { id: 'k3v9' } } as LocaleTarget,
        expected: '/p/k3v9',
      },
      {
        code: 'en' as LocaleCode,
        target: { name: 'p-id', params: { id: 'k3v9' } } as LocaleTarget,
        expected: '/en/p/k3v9',
      },
    ])
    .run(({ assert }, { code, target, expected }) => {
      assert.equal(new Locale(code).pathTo(target), expected)
    })

  test('localizes {url} for {code} to {expected}')
    .with([
      { code: 'en' as LocaleCode, url: '/', expected: '/en' },
      { code: 'es' as LocaleCode, url: '/en', expected: '/' },
      { code: 'en' as LocaleCode, url: '/p/k3v9', expected: '/en/p/k3v9' },
      { code: 'es' as LocaleCode, url: '/en/p/k3v9', expected: '/p/k3v9' },
      { code: 'en' as LocaleCode, url: '/poem', expected: '/en/poem' },
      { code: 'es' as LocaleCode, url: '/en/poem', expected: '/poem' },
    ])
    .run(({ assert }, { code, url, expected }) => {
      assert.equal(new Locale(code).localize(url), expected)
    })
})
