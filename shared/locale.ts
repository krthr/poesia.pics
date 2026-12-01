import type { LocaleCode, LocaleMeta, LocaleTarget } from '#types/locale'

export const DEFAULT_LOCALE: LocaleCode = 'es'
export const SITE_BASE_URL = 'https://poesia.pics'

export const LOCALES: readonly LocaleMeta[] = [
  { code: 'es', language: 'es', name: 'Español' },
  { code: 'en', language: 'en', name: 'English' },
] as const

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

    if (this.code === DEFAULT_LOCALE) {
      return normalized
    }
    return normalized === '/' ? `/${this.code}` : `/${this.code}${normalized}`
  }

  /** The same address in this locale, query string and hash included */
  localize(url: string): string {
    const { path, suffix } = Locale.withoutPrefix(url)
    return `${this.pathTo(path)}${suffix}`
  }

  /** Absolute address of the same page in this locale, without query string or hash */
  canonicalUrl(url: string): string {
    const { path } = Locale.withoutPrefix(url)
    return `${SITE_BASE_URL}${this.pathTo(path)}`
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
