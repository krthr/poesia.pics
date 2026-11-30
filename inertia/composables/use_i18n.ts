import { computed, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import {
  buildLocalePath,
  buildSwitchLocalePath,
  LOCALES,
  resolveMessage,
  SITE_BASE_URL,
  stripLocalePrefix,
  type LocaleCode,
  type LocaleTarget,
} from '~/i18n/messages'

export type { LocaleCode, LocaleMeta, LocaleTarget } from '~/i18n/messages'
export {
  buildLocalePath,
  buildSwitchLocalePath,
  DEFAULT_LOCALE,
  LOCALES,
  resolveMessage,
  SITE_BASE_URL,
  stripLocalePrefix,
} from '~/i18n/messages'

export function useI18n() {
  const page = usePage()

  const locale = computed<LocaleCode>(() => {
    const sharedLocale = page.props.locale
    if (sharedLocale === 'en' || sharedLocale === 'es') {
      return sharedLocale
    }
    return page.url === '/en' || page.url.startsWith('/en/') ? 'en' : 'es'
  })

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

  function t(key: string, params?: Record<string, string | number>, plural?: number): string {
    return resolveMessage(locale.value, key, params, plural)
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
