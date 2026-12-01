export type MoodId =
  'romantic' | 'erotic' | 'sad' | 'nostalgic' | 'tender' | 'restless' | 'hopeful' | 'wry'

export interface ShaderUniforms {
  colorA: string
  colorB: string
  colorC: string
  scale: number
  seed: number
  grain: number
  speed: number
  textureMode: number
}

export interface MoodDefinition {
  id: MoodId
  // Signature mood swatch colors (used before a photo is chosen)
  colorA: string
  colorB: string
  colorC: string
  swatchSeed: number
  // Mood-driven shader parameters applied over the photo's modulated palette
  textureMode: number
  textureScale: number
  textureGrain: number
  textureSpeed: number
}
