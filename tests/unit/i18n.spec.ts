import { readFileSync } from 'node:fs'
import { test } from '@japa/runner'
import { MOODS } from '../../inertia/data/moods.js'
import {
  buildLocalePath,
  buildSwitchLocalePath,
  resolveMessage,
} from '../../inertia/i18n/messages.js'

type MessageTree = { [key: string]: string | MessageTree }

function loadLocale(code: 'es' | 'en'): MessageTree {
  const url = new URL(`../../inertia/i18n/locales/${code}.json`, import.meta.url)
  return JSON.parse(readFileSync(url, 'utf8')) as MessageTree
}

function flattenKeys(tree: MessageTree, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(tree)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      result[fullKey] = value
    } else if (value && typeof value === 'object') {
      Object.assign(result, flattenKeys(value, fullKey))
    }
  }
  return result
}

function extractPlaceholders(text: string): string[] {
  const variants = text.split('|')
  const first = Array.from(variants[0]!.matchAll(/\{(\w+)\}/g), (m) => m[1]!).sort()
  for (const variant of variants.slice(1)) {
    const next = Array.from(variant.matchAll(/\{(\w+)\}/g), (m) => m[1]!).sort()
    if (JSON.stringify(next) !== JSON.stringify(first)) {
      throw new Error(`Inconsistent placeholders across plural forms: ${text}`)
    }
  }
  return first
}

test.group('i18n locale catalogues', () => {
  const es = loadLocale('es')
  const en = loadLocale('en')
  const esFlat = flattenKeys(es)
  const enFlat = flattenKeys(en)

  test('keeps identical key sets across Spanish and English', ({ assert }) => {
    assert.deepEqual(Object.keys(esFlat).sort(), Object.keys(enFlat).sort())
  })

  test('has non-empty strings and matching placeholders for every key', ({ assert }) => {
    for (const key of Object.keys(esFlat)) {
      assert.isTrue(esFlat[key]!.trim().length > 0, `Empty es value for ${key}`)
      assert.isTrue(enFlat[key]!.trim().length > 0, `Empty en value for ${key}`)
      assert.deepEqual(
        extractPlaceholders(esFlat[key]!),
        extractPlaceholders(enFlat[key]!),
        `Mismatched placeholders for ${key}`
      )
    }
  })

  test('provides localized labels and 3-stanza sample poems for every mood', ({ assert }) => {
    for (const mood of MOODS) {
      for (const [code, flat] of [
        ['es', esFlat],
        ['en', enFlat],
      ] as const) {
        const label = flat[`moods.${mood.id}.label`]
        const fieldState = flat[`moods.${mood.id}.fieldState`]
        const title = flat[`moods.${mood.id}.poem.title`]
        const body = flat[`moods.${mood.id}.poem.body`]
        assert.isOk(label, `Missing ${code} label for mood ${mood.id}`)
        assert.isOk(fieldState, `Missing ${code} fieldState for mood ${mood.id}`)
        assert.isOk(title, `Missing ${code} poem title for mood ${mood.id}`)
        assert.equal(
          body?.split('\n\n').length,
          3,
          `Expected 3 stanzas in ${code} poem for mood ${mood.id}`
        )
      }
    }
  })

  test('resolves interpolation and plural choices', ({ assert }) => {
    assert.equal(
      resolveMessage('es', 'poem.expiresDetail', { time: '01:15' }, 1),
      'Mañana a la 01:15, junto con la foto. No se puede reescribir.'
    )
    assert.equal(
      resolveMessage('es', 'poem.expiresDetail', { time: '18:42' }, 2),
      'Mañana a las 18:42, junto con la foto. No se puede reescribir.'
    )
    assert.equal(
      resolveMessage('en', 'poem.expiresDetail', { time: '18:42' }, 2),
      'Tomorrow at 18:42, with the photo. It can’t be rewritten.'
    )
  })

  test('builds locale paths and switches locales with prefix_except_default strategy', ({
    assert,
  }) => {
    assert.equal(buildLocalePath('es', '/'), '/')
    assert.equal(buildLocalePath('en', '/'), '/en')
    assert.equal(buildLocalePath('es', { name: 'p-id', params: { id: 'k3v9' } }), '/p/k3v9')
    assert.equal(buildLocalePath('en', { name: 'p-id', params: { id: 'k3v9' } }), '/en/p/k3v9')

    assert.equal(buildSwitchLocalePath('/', 'en'), '/en')
    assert.equal(buildSwitchLocalePath('/en', 'es'), '/')
    assert.equal(buildSwitchLocalePath('/p/k3v9', 'en'), '/en/p/k3v9')
    assert.equal(buildSwitchLocalePath('/en/p/k3v9', 'es'), '/p/k3v9')
    assert.equal(buildSwitchLocalePath('/poem', 'en'), '/en/poem')
    assert.equal(buildSwitchLocalePath('/en/poem', 'es'), '/poem')
  })
})
