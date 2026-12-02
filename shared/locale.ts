import type { LocaleCode, LocaleMeta, LocaleTarget } from '#types/locale'

export const DEFAULT_LOCALE: LocaleCode = 'es'
export const SITE_BASE_URL = 'https://poesia.pics'

const SITE_HOST_PATTERN = /^(?:[a-z0-9-]+\.)*poesia\.pics$/i

export const LOCALES: readonly LocaleMeta[] = [
  { code: 'es', language: 'es', name: 'Español' },
  { code: 'en', language: 'en', name: 'English' },
] as const

const LOCALIZED_SLUGS: ReadonlyArray<Record<LocaleCode, string>> = [
  { es: '/acerca', en: '/about' },
  { es: '/privacidad', en: '/privacy' },
]

/**
 * One language of the site and the addresses its pages live at. The default
 * locale sits at the root; every other locale sits under its own prefix.
 */
export class Locale {
  readonly code: LocaleCode

  constructor(code: LocaleCode) {
    this.code = code
  }

  /** The locale a site address is written in */
  static fromUrl(url: string | undefined): Locale {
    if (!url) {
      return new Locale(DEFAULT_LOCALE)
    }

    const path = url.split(/[?#]/, 1)[0] || '/'
    return new Locale(path === '/en' || path.startsWith('/en/') ? 'en' : 'es')
  }

  /** Path of a page in this locale */
  pathTo(target: LocaleTarget): string {
    const basePath =
      typeof target === 'string' ? target : `/p/${encodeURIComponent(target.params.id)}`
    const withLeadingSlash = basePath.startsWith('/') ? basePath : `/${basePath}`
    const normalized = withLeadingSlash.replace(/\/+$/, '') || '/'
    const translated = Locale.translateSlug(normalized, this.code)

    if (this.code === DEFAULT_LOCALE) {
      return translated
    }
    return translated === '/' ? `/${this.code}` : `/${this.code}${translated}`
  }

  /** The same address in this locale, query string and hash included */
  localize(url: string): string {
    const { path, suffix } = Locale.withoutPrefix(url)
    return `${this.pathTo(path)}${suffix}`
  }

  /** Trusted public origin for links and social preview URLs */
  static baseUrl(options: { host?: string | null; appUrl?: string | null } = {}): string {
    const host = options.host?.trim().toLowerCase()
    if (host && SITE_HOST_PATTERN.test(host)) {
      return `https://${host}`
    }

    const appUrl = options.appUrl?.trim()
    if (appUrl) {
      try {
        const parsed = new URL(appUrl)
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.origin
        }
      } catch {
        // Ignore malformed APP_URL and fall back to SITE_BASE_URL
      }
    }

    return SITE_BASE_URL
  }

  /** Absolute address of the same page in this locale, without query string or hash */
  canonicalUrl(url: string, baseUrl: string = SITE_BASE_URL): string {
    const { path } = Locale.withoutPrefix(url)
    return `${baseUrl}${this.pathTo(path)}`
  }

  private static translateSlug(path: string, targetLocale: LocaleCode): string {
    const match = LOCALIZED_SLUGS.find((pair) => pair.es === path || pair.en === path)
    if (!match) {
      return path
    }
    return match[targetLocale]
  }

  private static withoutPrefix(url: string): { path: string; suffix: string } {
    const match = url.match(/^([^?#]*)(.*)$/)
    const rawPath = match?.[1] || '/'
    const suffix = match?.[2] || ''
    const trimmedPath = rawPath.replace(/\/+$/, '') || '/'

    if (trimmedPath === '/en') {
      return { path: '/', suffix }
    }
    if (trimmedPath.startsWith('/en/')) {
      return { path: trimmedPath.slice(3), suffix }
    }
    return { path: trimmedPath, suffix }
  }
}
