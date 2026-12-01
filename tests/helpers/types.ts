export interface InertiaPagePayload {
  component: string
  version: string
  props: {
    locale: string
    translations: Record<string, string>
    poem?: { slug: string }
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
