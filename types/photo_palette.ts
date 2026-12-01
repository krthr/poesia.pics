import type { Color } from '#shared/color'
import type { ToneAdjust } from '#types/color'

export type InkTone = 'light' | 'dark'

export interface PhotoPaletteData {
  colorA: string
  colorB: string
  colorC: string
  seed: number
  inkTone: InkTone
  lifespanColorA: string
  lifespanColorB: string
  lifespanColorC: string
}

export interface PixelSample {
  color: Color
  /** Hue in degrees, 0–360 */
  hue: number
  sat: number
  light: number
  /** (max − min) / 255: unlike HSL saturation it vanishes for near-black and near-white pixels */
  chroma: number
  lum: number
}

export interface MoodToneRecipe {
  a: ToneAdjust
  b: ToneAdjust & { mixFromA?: number }
  c: ToneAdjust
}
