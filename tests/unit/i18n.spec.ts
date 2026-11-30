import { test } from '@japa/runner'
import i18nManager from '@adonisjs/i18n/services/main'
import { MOODS } from '#shared/moods'
import { buildLocalePath, buildSwitchLocalePath, getLocaleFromUrl } from '#shared/locale'

function extractPlaceholders(text: string): string[] {
  const placeholders = new Set<string>()
  for (const match of text.matchAll(/\{(\w+)(?:,|\})/g)) {
    const name = match[1]!
    if (name !== 'count') {
      placeholders.add(name)
    }
  }
  return Array.from(placeholders).sort()
}

test.group('i18n locale catalogues', () => {
  test('keeps identical key sets across Spanish and English', ({ assert }) => {
    const esFlat = i18nManager.getTranslationsFor('es')
    const enFlat = i18nManager.getTranslationsFor('en')

    assert.isAbove(Object.keys(esFlat).length, 0)
    assert.deepEqual(Object.keys(esFlat).sort(), Object.keys(enFlat).sort())
  })

  test('has non-empty strings and matching placeholders for every key', ({ assert }) => {
    const esFlat = i18nManager.getTranslationsFor('es')
    const enFlat = i18nManager.getTranslationsFor('en')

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
    const esFlat = i18nManager.getTranslationsFor('es')
    const enFlat = i18nManager.getTranslationsFor('en')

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

  test('formats ICU interpolation and plurals via @adonisjs/i18n', ({ assert }) => {
    const es = i18nManager.locale('es')
    const en = i18nManager.locale('en')

    assert.equal(
      es.t('poem.expiresDetail', { time: '01:15', count: 1 }),
      'Mañana a la 01:15, junto con la foto. No se puede reescribir.'
    )
    assert.equal(
      es.t('poem.expiresDetail', { time: '18:42', count: 2 }),
      'Mañana a las 18:42, junto con la foto. No se puede reescribir.'
    )
    assert.equal(
      en.t('poem.expiresDetail', { time: '18:42', count: 2 }),
      'Tomorrow at 18:42, with the photo. It can’t be rewritten.'
    )
  })

  test('builds locale paths and switches locales with prefix_except_default strategy', ({
    assert,
  }) => {
    assert.equal(getLocaleFromUrl('/'), 'es')
    assert.equal(getLocaleFromUrl('/p/k3v9'), 'es')
    assert.equal(getLocaleFromUrl('/en'), 'en')
    assert.equal(getLocaleFromUrl('/en/p/k3v9'), 'en')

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
