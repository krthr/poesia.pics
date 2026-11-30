import esMessages from './locales/es.json' with { type: 'json' }
import enMessages from './locales/en.json' with { type: 'json' }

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

export type MessageNode = string | { [key: string]: MessageNode }

export const MESSAGES: Record<LocaleCode, MessageNode> = {
  es: esMessages as MessageNode,
  en: enMessages as MessageNode,
}

export type LocaleTarget = string | { name: 'p-id'; params: { id: string } }

function lookupPath(tree: MessageNode, key: string): string | null {
  let current: MessageNode | undefined = tree
  for (const segment of key.split('.')) {
    if (!current || typeof current === 'string') return null
    current = current[segment]
  }
  return typeof current === 'string' ? current : null
}

export function resolveMessage(
  locale: LocaleCode,
  key: string,
  params?: Record<string, string | number>,
  plural?: number
): string {
  const raw = lookupPath(MESSAGES[locale], key) ?? lookupPath(MESSAGES[DEFAULT_LOCALE], key) ?? key

  let template = raw
  if (plural !== undefined && raw.includes('|')) {
    const forms = raw.split('|').map((part) => part.trim())
    if (forms.length === 2) {
      template = plural === 1 ? forms[0]! : forms[1]!
    } else if (forms.length > 2) {
      const idx = Math.max(0, Math.min(plural, forms.length - 1))
      template = forms[idx]!
    }
  }

  if (!params) return template

  return template.replace(/\{(\w+)\}/g, (match, token: string) => {
    const value = params[token]
    return value === undefined ? match : String(value)
  })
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
