import { computed, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { IntlMessageFormat } from 'intl-messageformat'
import {
  buildLocalePath,
  buildSwitchLocalePath,
  getLocaleFromUrl,
  LOCALES,
  SITE_BASE_URL,
  stripLocalePrefix,
  type LocaleCode,
  type LocaleTarget,
} from '#shared/locale'

const icuCache = new Map<string, IntlMessageFormat>()

function formatIcu(
  locale: LocaleCode,
  template: string,
  data?: Record<string, string | number>
): string {
  if (!data && !template.includes('{')) {
    return template
  }

  const cacheKey = `${locale}|${template}`
  let formatter = icuCache.get(cacheKey)
  if (!formatter) {
    formatter = new IntlMessageFormat(template, locale)
    icuCache.set(cacheKey, formatter)
  }

  const formatted = formatter.format(data)
  return Array.isArray(formatted) ? formatted.join('') : String(formatted)
}

export function useI18n() {
  const page = usePage()

  const locale = computed<LocaleCode>(() => {
    const sharedLocale = page.props.locale
    if (sharedLocale === 'en' || sharedLocale === 'es') {
      return sharedLocale
    }
    return getLocaleFromUrl(page.url)
  })

  const translations = computed<Record<string, string>>(() => page.props.translations ?? {})

  if (typeof document !== 'undefined') {
    watch(
      locale,
      (nextLocale) => {
        document.documentElement.lang = nextLocale
        document.documentElement.dir = 'ltr'
      },
      { immediate: true }
    )
  }

  const locales = computed(() => LOCALES)

  function t(key: string, data?: Record<string, string | number>): string {
    const template = translations.value[key]
    if (template === undefined) {
      return key
    }
    return formatIcu(locale.value, template, data)
  }

  function localePath(target: LocaleTarget): string {
    return buildLocalePath(locale.value, target)
  }

  function switchLocalePath(targetLocale: LocaleCode): string {
    return buildSwitchLocalePath(page.url, targetLocale)
  }

  const canonicalUrl = computed(() => {
    const { path } = stripLocalePrefix(page.url)
    return `${SITE_BASE_URL}${buildLocalePath(locale.value, path)}`
  })

  const alternateLinks = computed(() => {
    const { path } = stripLocalePrefix(page.url)
    return LOCALES.map((item) => ({
      code: item.code,
      hreflang: item.language,
      href: `${SITE_BASE_URL}${buildLocalePath(item.code, path)}`,
    }))
  })

  return {
    locale,
    locales,
    t,
    localePath,
    switchLocalePath,
    canonicalUrl,
    alternateLinks,
  }
}
