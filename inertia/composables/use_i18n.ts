import { computed, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { IntlMessageFormat } from 'intl-messageformat'
import { DEFAULT_LOCALE, Locale, LOCALES, SITE_BASE_URL } from '#shared/locale'
import type { LocaleCode, LocaleTarget } from '#types/locale'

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
    return Locale.fromUrl(page.url).code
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
  const homeRoute = computed<'en.home' | 'home'>(() => (locale.value === 'en' ? 'en.home' : 'home'))
  const aboutRoute = computed<'en.about' | 'about'>(() =>
    locale.value === 'en' ? 'en.about' : 'about'
  )
  const privacyRoute = computed<'en.privacy' | 'privacy'>(() =>
    locale.value === 'en' ? 'en.privacy' : 'privacy'
  )

  function t(key: string, data?: Record<string, string | number>): string {
    const template = translations.value[key]
    if (template === undefined) {
      return key
    }
    return formatIcu(locale.value, template, data)
  }

  function localePath(target: LocaleTarget): string {
    return new Locale(locale.value).pathTo(target)
  }

  function switchLocalePath(targetLocale: LocaleCode): string {
    return new Locale(targetLocale).localize(page.url)
  }

  const siteBaseUrl = computed<string>(() => {
    const shared = page.props.siteBaseUrl
    return typeof shared === 'string' && shared ? shared : SITE_BASE_URL
  })

  const canonicalUrl = computed(() =>
    new Locale(locale.value).canonicalUrl(page.url, siteBaseUrl.value)
  )

  const alternateLinks = computed(() => [
    ...LOCALES.map((item) => ({
      code: item.code,
      hreflang: item.language,
      href: new Locale(item.code).canonicalUrl(page.url, siteBaseUrl.value),
    })),
    {
      code: 'x-default',
      hreflang: 'x-default',
      href: new Locale(DEFAULT_LOCALE).canonicalUrl(page.url, siteBaseUrl.value),
    },
  ])

  return {
    locale,
    locales,
    siteBaseUrl,
    homeRoute,
    aboutRoute,
    privacyRoute,
    t,
    localePath,
    switchLocalePath,
    canonicalUrl,
    alternateLinks,
  }
}
