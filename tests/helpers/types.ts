import type { DateTime } from 'luxon'
import type { LocaleCode } from '#types/locale'
import type { MoodId } from '#types/moods'

export interface PixelStop {
  r: number
  g: number
  b: number
  a?: number
  count: number
}

export interface PoemScenarioOverrides {
  slug?: string
  mood?: MoodId
  locale?: LocaleCode
  title?: string
  body?: string
  createdAt?: DateTime
  expiresAt?: DateTime
}
