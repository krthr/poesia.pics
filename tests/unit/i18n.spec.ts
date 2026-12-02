import { test } from '@japa/runner'
import { Locale } from '#shared/locale'
import type { LocaleCode, LocaleTarget } from '#types/locale'

test.group('Locale', () => {
  test('resolves {url} to locale {expected}')
    .with([
      { url: '/', expected: 'es' },
      { url: '/acerca', expected: 'es' },
      { url: '/privacidad', expected: 'es' },
      { url: '/p/k3v9', expected: 'es' },
      { url: '/en', expected: 'en' },
      { url: '/en/about', expected: 'en' },
      { url: '/en/privacy', expected: 'en' },
      { url: '/en/p/k3v9', expected: 'en' },
    ] as const)
    .run(({ assert }, { url, expected }) => {
      assert.equal(Locale.fromUrl(url).code, expected)
    })

  test('builds path {expected} for locale {code}')
    .with([
      { code: 'es' as LocaleCode, target: '/' as LocaleTarget, expected: '/' },
      { code: 'en' as LocaleCode, target: '/' as LocaleTarget, expected: '/en' },
      { code: 'es' as LocaleCode, target: '/acerca' as LocaleTarget, expected: '/acerca' },
      { code: 'es' as LocaleCode, target: '/about' as LocaleTarget, expected: '/acerca' },
      { code: 'en' as LocaleCode, target: '/acerca' as LocaleTarget, expected: '/en/about' },
      { code: 'en' as LocaleCode, target: '/about' as LocaleTarget, expected: '/en/about' },
      { code: 'es' as LocaleCode, target: '/privacidad' as LocaleTarget, expected: '/privacidad' },
      { code: 'es' as LocaleCode, target: '/privacy' as LocaleTarget, expected: '/privacidad' },
      { code: 'en' as LocaleCode, target: '/privacidad' as LocaleTarget, expected: '/en/privacy' },
      { code: 'en' as LocaleCode, target: '/privacy' as LocaleTarget, expected: '/en/privacy' },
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
      { code: 'en' as LocaleCode, url: '/acerca', expected: '/en/about' },
      { code: 'es' as LocaleCode, url: '/en/about', expected: '/acerca' },
      { code: 'es' as LocaleCode, url: '/acerca', expected: '/acerca' },
      { code: 'en' as LocaleCode, url: '/en/about', expected: '/en/about' },
      { code: 'en' as LocaleCode, url: '/privacidad', expected: '/en/privacy' },
      { code: 'es' as LocaleCode, url: '/en/privacy', expected: '/privacidad' },
      { code: 'es' as LocaleCode, url: '/privacidad', expected: '/privacidad' },
      { code: 'en' as LocaleCode, url: '/en/privacy', expected: '/en/privacy' },
      { code: 'en' as LocaleCode, url: '/acerca?ref=nav#faq', expected: '/en/about?ref=nav#faq' },
      { code: 'es' as LocaleCode, url: '/en/about#faq', expected: '/acerca#faq' },
      { code: 'en' as LocaleCode, url: '/acerca/', expected: '/en/about' },
      { code: 'es' as LocaleCode, url: '/en/privacy/', expected: '/privacidad' },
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
      { code: 'es' as LocaleCode, url: '/acerca', expected: 'https://poesia.pics/acerca' },
      { code: 'en' as LocaleCode, url: '/acerca', expected: 'https://poesia.pics/en/about' },
      {
        code: 'es' as LocaleCode,
        url: '/en/about?ref=nav#faq',
        expected: 'https://poesia.pics/acerca',
      },
      {
        code: 'en' as LocaleCode,
        url: '/en/about?ref=nav#faq',
        expected: 'https://poesia.pics/en/about',
      },
      { code: 'es' as LocaleCode, url: '/privacidad', expected: 'https://poesia.pics/privacidad' },
      { code: 'en' as LocaleCode, url: '/privacidad', expected: 'https://poesia.pics/en/privacy' },
      { code: 'es' as LocaleCode, url: '/en/privacy', expected: 'https://poesia.pics/privacidad' },
      { code: 'en' as LocaleCode, url: '/en/privacy', expected: 'https://poesia.pics/en/privacy' },
    ])
    .run(({ assert }, { code, url, expected }) => {
      assert.equal(new Locale(code).canonicalUrl(url), expected)
    })

  test('resolves trusted base URL {expected} for host={host} appUrl={appUrl}')
    .with([
      { host: 'pr-12.poesia.pics', appUrl: undefined, expected: 'https://pr-12.poesia.pics' },
      { host: 'poesia.pics', appUrl: 'http://localhost:3333', expected: 'https://poesia.pics' },
      { host: 'localhost', appUrl: 'http://localhost:3333/', expected: 'http://localhost:3333' },
      {
        host: 'evil.example',
        appUrl: 'https://pr-12.poesia.pics/path',
        expected: 'https://pr-12.poesia.pics',
      },
      { host: 'poesia.pics.evil.example', appUrl: undefined, expected: 'https://poesia.pics' },
      { host: undefined, appUrl: 'javascript:alert(1)', expected: 'https://poesia.pics' },
      { host: undefined, appUrl: 'not-a-url', expected: 'https://poesia.pics' },
    ])
    .run(({ assert }, { host, appUrl, expected }) => {
      assert.equal(Locale.baseUrl({ host, appUrl }), expected)
    })
})
