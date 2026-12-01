export const MOOD_IDS = [
  'romantic',
  'erotic',
  'sad',
  'nostalgic',
  'tender',
  'restless',
  'hopeful',
  'wry',
] as const

export type MoodId = (typeof MOOD_IDS)[number]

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

export const NEUTRAL_SHADER: ShaderUniforms = {
  colorA: '#E2E2E2',
  colorB: '#F1F1F1',
  colorC: '#CDCDCD',
  scale: 2.4,
  seed: 3,
  grain: 0.06,
  speed: 0.03,
  textureMode: 0,
}

export const DEFAULT_SAMPLE_PHOTO = {
  url: 'https://images.unsplash.com/photo-1559308639-14b345971db7?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w4NDM0ODN8MHwxfHJhbmRvbXx8fHx8fHx8fDE3OTYwNjc3NTR8&ixlib=rb-4.1.0&q=80&w=1080',
  fileName: 'harbour-at-dusk.jpg',
}

export const MOODS: MoodDefinition[] = [
  {
    id: 'romantic',
    colorA: '#D94A5A',
    colorB: '#F2A7A0',
    colorC: '#7A1F3D',
    swatchSeed: 4,
    textureMode: 1,
    textureScale: 1.7,
    textureGrain: 0.055,
    textureSpeed: 0.04,
  },
  {
    id: 'erotic',
    colorA: '#8E1B2E',
    colorB: '#E0562F',
    colorC: '#1E0A12',
    swatchSeed: 3,
    textureMode: 2,
    textureScale: 1.9,
    textureGrain: 0.055,
    textureSpeed: 0.035,
  },
  {
    id: 'sad',
    colorA: '#3F5873',
    colorB: '#9FB2C2',
    colorC: '#1C2633',
    swatchSeed: 8,
    textureMode: 3,
    textureScale: 2.3,
    textureGrain: 0.06,
    textureSpeed: 0.05,
  },
  {
    id: 'nostalgic',
    colorA: '#B06A2A',
    colorB: '#4F7690',
    colorC: '#33222C',
    swatchSeed: 3,
    textureMode: 0,
    textureScale: 2.4,
    textureGrain: 0.06,
    textureSpeed: 0.03,
  },
  {
    id: 'tender',
    colorA: '#F0B8A8',
    colorB: '#C9D6B8',
    colorC: '#E88F7A',
    swatchSeed: 10,
    textureMode: 4,
    textureScale: 1.5,
    textureGrain: 0.045,
    textureSpeed: 0.025,
  },
  {
    id: 'restless',
    colorA: '#D8E04A',
    colorB: '#2F6B5B',
    colorC: '#101A16',
    swatchSeed: 17,
    textureMode: 5,
    textureScale: 2.2,
    textureGrain: 0.065,
    textureSpeed: 0.08,
  },
  {
    id: 'hopeful',
    colorA: '#F4D35E',
    colorB: '#7FC8A9',
    colorC: '#3A86C8',
    swatchSeed: 17,
    textureMode: 6,
    textureScale: 2.0,
    textureGrain: 0.05,
    textureSpeed: 0.04,
  },
  {
    id: 'wry',
    colorA: '#B8B8B0',
    colorB: '#5A6B4A',
    colorC: '#E0703A',
    swatchSeed: 20,
    textureMode: 7,
    textureScale: 2.2,
    textureGrain: 0.075,
    textureSpeed: 0.03,
  },
]

export const MOODS_BY_ID: Record<MoodId, MoodDefinition> = MOODS.reduce(
  (acc, mood) => {
    acc[mood.id] = mood
    return acc
  },
  {} as Record<MoodId, MoodDefinition>
)
