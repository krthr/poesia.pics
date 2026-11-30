export type LocaleCode = 'es' | 'en'

export interface LocaleMeta {
  code: LocaleCode
  language: string
  name: string
}

export const DEFAULT_LOCALE: LocaleCode = 'es'
export const SITE_BASE_URL = 'https://poesia.pics'

export const LOCALES: readonly LocaleMeta[] = [
  { code: 'es', language: 'es', name: 'Español' },
  { code: 'en', language: 'en', name: 'English' },
] as const

export type LocaleTarget = string | { name: 'p-id'; params: { id: string } }

export function getLocaleFromUrl(url: string | undefined): LocaleCode {
  if (!url) return DEFAULT_LOCALE
  const path = url.split(/[?#]/, 1)[0] || '/'
  return path === '/en' || path.startsWith('/en/') ? 'en' : 'es'
}

export function stripLocalePrefix(url: string): { path: string; suffix: string } {
  const match = url.match(/^([^?#]*)(.*)$/)
  const rawPath = match?.[1] || '/'
  const suffix = match?.[2] || ''

  if (rawPath === '/en' || rawPath === '/en/') {
    return { path: '/', suffix }
  }
  if (rawPath.startsWith('/en/')) {
    return { path: rawPath.slice(3), suffix }
  }
  return { path: rawPath || '/', suffix }
}

export function buildLocalePath(locale: LocaleCode, target: LocaleTarget): string {
  const basePath =
    typeof target === 'string' ? target : `/p/${encodeURIComponent(target.params.id)}`
  const normalized = basePath.startsWith('/') ? basePath : `/${basePath}`

  if (locale === DEFAULT_LOCALE) {
    return normalized
  }
  return normalized === '/' ? `/${locale}` : `/${locale}${normalized}`
}

export function buildSwitchLocalePath(currentUrl: string, targetLocale: LocaleCode): string {
  const { path, suffix } = stripLocalePrefix(currentUrl)
  return `${buildLocalePath(targetLocale, path)}${suffix}`
}
