/** Hue, saturation and lightness, each as a 0–1 fraction */
export interface Hsl {
  h: number
  s: number
  l: number
}

export interface ToneAdjust {
  satMul?: number
  lumScale?: number
  lumDelta?: number
  minLum?: number
  minLumAmt?: number
  tintHex?: string
  tintAmt?: number
}

export interface ToneRange {
  satMul?: number
  sat: [number, number]
  light: [number, number]
}
