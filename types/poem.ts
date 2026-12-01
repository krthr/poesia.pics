import type { LocaleCode } from '#shared/locale'
import type { MoodId } from '#shared/moods'
import type { PhotoPalette } from '#shared/photo_palette'

export interface ProcessedPhoto {
  displayBuffer: Buffer
  displayExtension: 'webp'
  width: number
  height: number
  aiBuffer: Buffer
  aiMediaType: 'image/jpeg'
  palette: PhotoPalette
}

export interface PoemGenerationInput {
  imageBuffer: Buffer
  imageMediaType: 'image/jpeg'
  mood: MoodId
  locale: LocaleCode
}

export interface GeneratedPoem {
  title: string
  body: string
  model: string
}

export interface MoodPoeticVoice {
  poets: string
  register: string
}
