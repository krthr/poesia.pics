import type { Assert } from '@japa/assert'
import type { PixelStop } from '#tests/helpers/types'
import type { PhotoPaletteData } from '#types/photo_palette'

/** RGBA pixel data holding `count` pixels of each stop, as a canvas would return it */
export function makePixels(stops: PixelStop[]): Uint8ClampedArray {
  return Uint8ClampedArray.from(
    stops.flatMap((stop) =>
      Array.from({ length: stop.count }, () => [stop.r, stop.g, stop.b, stop.a ?? 255]).flat()
    )
  )
}

export function hexRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export function hexLuminance(hex: string): number {
  const [r, g, b] = hexRgb(hex)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/** WCAG relative luminance, the measure ink contrast is judged on */
export function hexRelativeLuminance(hex: string): number {
  const [r, g, b] = hexRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// Bounds the field ink needs: white ink over anchors no lighter than 0.46,
// dark ink over anchors no darker than 0.5 (small tolerance for hex rounding)
export function assertAnchorsCarryInk(assert: Assert, p: PhotoPaletteData) {
  for (const hex of [p.colorA, p.colorB, p.colorC]) {
    if (p.inkTone === 'light') {
      assert.isAtMost(hexRelativeLuminance(hex), 0.47, `${hex} is too light for white ink`)
    } else {
      assert.isAtLeast(hexRelativeLuminance(hex), 0.49, `${hex} is too dark for dark ink`)
    }
  }
}
