export interface InertiaPagePayload {
  component: string
  version: string
  props: {
    locale: string
    translations: Record<string, string>
    poemId?: string
    poem?: { slug: string } | null
    preferences?: unknown
    user?: unknown
  }
}

export interface PixelStop {
  r: number
  g: number
  b: number
  a?: number
  count: number
}
