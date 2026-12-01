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
      { code: 'es' as LocaleCode, url: '/en/', expected: '/' },
      { code: 'en' as LocaleCode, url: '/p/k3v9', expected: '/en/p/k3v9' },
      { code: 'en' as LocaleCode, url: '/p/k3v9/', expected: '/en/p/k3v9' },
      { code: 'es' as LocaleCode, url: '/en/p/k3v9', expected: '/p/k3v9' },
      { code: 'es' as LocaleCode, url: '/en/p/k3v9/', expected: '/p/k3v9' },
      {
        code: 'en' as LocaleCode,
        url: '/p/k3v9/?ref=share#top',
        expected: '/en/p/k3v9?ref=share#top',
      },
    ])
    .run(({ assert }, { code, url, expected }) => {
      assert.equal(new Locale(code).localize(url), expected)
    })

  test('builds canonical URL {expected} for {url} in locale {code}')
    .with([
      { code: 'es' as LocaleCode, url: '/', expected: 'https://poesia.pics/' },
      { code: 'es' as LocaleCode, url: '///', expected: 'https://poesia.pics/' },
      { code: 'en' as LocaleCode, url: '/', expected: 'https://poesia.pics/en' },
      { code: 'en' as LocaleCode, url: '/en', expected: 'https://poesia.pics/en' },
      { code: 'en' as LocaleCode, url: '/en/', expected: 'https://poesia.pics/en' },
      { code: 'es' as LocaleCode, url: '/en/', expected: 'https://poesia.pics/' },
      { code: 'es' as LocaleCode, url: '/p/k3v9/', expected: 'https://poesia.pics/p/k3v9' },
      { code: 'en' as LocaleCode, url: '/en/p/k3v9/', expected: 'https://poesia.pics/en/p/k3v9' },
      {
        code: 'en' as LocaleCode,
        url: '/en/p/k3v9/?utm_source=test#poem',
        expected: 'https://poesia.pics/en/p/k3v9',
      },
    ])
    .run(({ assert }, { code, url, expected }) => {
      assert.equal(new Locale(code).canonicalUrl(url), expected)
    })
})
