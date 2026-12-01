import type { Hsl, ToneAdjust, ToneRange } from '#types/color'

/**
 * An RGB colour with 0–255 channels. Channels stay fractional between operations
 * and are rounded only when the colour is written as hex.
 */
export class Color {
  readonly r: number
  readonly g: number
  readonly b: number

  constructor(r: number, g: number, b: number) {
    this.r = r
    this.g = g
    this.b = b
  }

  static fromHex(hex: string): Color {
    const value = Number.parseInt(hex.replace('#', ''), 16)
    return new Color((value >> 16) & 255, (value >> 8) & 255, value & 255)
  }

  static fromHsl(h: number, s: number, l: number): Color {
    if (s === 0) {
      const v = l * 255
      return new Color(v, v, v)
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    return new Color(
      Color.hueToChannel(p, q, h + 1 / 3) * 255,
      Color.hueToChannel(p, q, h) * 255,
      Color.hueToChannel(p, q, h - 1 / 3) * 255
    )
  }

  toHex(): string {
    const toHex = (v: number) => Color.clampByte(v).toString(16).padStart(2, '0')
    return `#${toHex(this.r)}${toHex(this.g)}${toHex(this.b)}`.toUpperCase()
  }

  toHsl(): Hsl {
    const rn = this.r / 255
    const gn = this.g / 255
    const bn = this.b / 255
    const max = Math.max(rn, gn, bn)
    const min = Math.min(rn, gn, bn)
    const l = (max + min) / 2

    if (max === min) {
      return { h: 0, s: 0, l }
    }

    const d = max - min
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    let h = 0
    if (max === rn) {
      h = (gn - bn) / d + (gn < bn ? 6 : 0)
    } else if (max === gn) {
      h = (bn - rn) / d + 2
    } else {
      h = (rn - gn) / d + 4
    }

    return { h: h / 6, s, l }
  }

  luminance(): number {
    return (0.2126 * this.r + 0.7152 * this.g + 0.0722 * this.b) / 255
  }

  /** WCAG relative luminance (linearised), used for ink contrast decisions. */
  relativeLuminance(): number {
    const lin = (v: number) => {
      const c = Math.max(0, Math.min(255, v)) / 255
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * lin(this.r) + 0.7152 * lin(this.g) + 0.0722 * lin(this.b)
  }

  saturation(): number {
    const max = Math.max(this.r, this.g, this.b) / 255
    const min = Math.min(this.r, this.g, this.b) / 255
    if (max === min) return 0
    const l = (max + min) / 2
    return (max - min) / (1 - Math.abs(2 * l - 1))
  }

  /** (max − min) / 255: unlike HSL saturation it vanishes for near-black and near-white colours */
  chroma(): number {
    return (Math.max(this.r, this.g, this.b) - Math.min(this.r, this.g, this.b)) / 255
  }

  mix(other: Color, t: number): Color {
    return new Color(
      this.r + (other.r - this.r) * t,
      this.g + (other.g - this.g) * t,
      this.b + (other.b - this.b) * t
    )
  }

  /** Re-light the colour to a target relative luminance, keeping its hue and saturation. */
  withRelativeLuminance(target: number): Color {
    const { h, s } = this.toHsl()
    let lo = 0
    let hi = 1
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2
      if (Color.fromHsl(h, s, mid).relativeLuminance() < target) {
        lo = mid
      } else {
        hi = mid
      }
    }
    return Color.fromHsl(h, s, (lo + hi) / 2)
  }

  /** Shift saturation and lightness, then tint towards another colour. */
  adjust(opts: ToneAdjust): Color {
    const hsl = this.toHsl()
    const s = Math.max(0, Math.min(1, hsl.s * (opts.satMul ?? 1)))
    let l = hsl.l * (opts.lumScale ?? 1) + (opts.lumDelta ?? 0)
    if (opts.minLum !== undefined && l < opts.minLum) {
      l += (opts.minLum - l) * (opts.minLumAmt ?? 0)
    }
    l = Math.max(0.03, Math.min(0.96, l))
    const out = Color.fromHsl(hsl.h, s, l)
    if (opts.tintHex && opts.tintAmt && opts.tintAmt > 0) {
      return out.mix(Color.fromHex(opts.tintHex), opts.tintAmt)
    }
    return out
  }

  /** Keep the colour's hue but move it into a tonal range the mood field can carry. */
  retone(range: ToneRange): Color {
    const hsl = this.toHsl()
    const s = Math.max(range.sat[0], Math.min(range.sat[1], hsl.s * (range.satMul ?? 1)))
    const l = Math.max(range.light[0], Math.min(range.light[1], hsl.l))
    return Color.fromHsl(hsl.h, s, l)
  }

  /** Gently deepen while preserving hue and slightly boosting chroma so a thin 4px bar reads cleanly */
  deepenForTrack(factor: number): Color {
    const avg = (this.r + this.g + this.b) / 3
    const boost = 1.25
    return new Color(
      Color.clampByte((avg + (this.r - avg) * boost) * factor),
      Color.clampByte((avg + (this.g - avg) * boost) * factor),
      Color.clampByte((avg + (this.b - avg) * boost) * factor)
    )
  }

  private static clampByte(n: number): number {
    return Math.max(0, Math.min(255, Math.round(n)))
  }

  private static hueToChannel(p: number, q: number, t: number): number {
    let u = t
    if (u < 0) u += 1
    if (u > 1) u -= 1
    if (u < 1 / 6) return p + (q - p) * 6 * u
    if (u < 1 / 2) return q
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6
    return p
  }
}
