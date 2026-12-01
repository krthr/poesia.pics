export type LocaleCode = 'es' | 'en'

export interface LocaleMeta {
  code: LocaleCode
  language: string
  name: string
}

export type LocaleTarget = string | { name: 'p-id'; params: { id: string } }
