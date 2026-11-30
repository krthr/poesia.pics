import {
  analyzeImagePixels,
  DEFAULT_PHOTO_PALETTE,
  type PhotoPalette,
} from '#shared/photo_palette'

export function extractPaletteFromImageUrl(imageUrl: string): Promise<PhotoPalette> {
  if (typeof document === 'undefined') {
    return Promise.resolve(DEFAULT_PHOTO_PALETTE)
  }

  return new Promise((resolve) => {
    const img = new Image()
    if (!imageUrl.startsWith('blob:') && !imageUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous'
    }

    img.onload = () => {
      try {
        const size = 64
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) {
          resolve(DEFAULT_PHOTO_PALETTE)
          return
        }
        ctx.drawImage(img, 0, 0, size, size)
        const imageData = ctx.getImageData(0, 0, size, size)
        resolve(analyzeImagePixels(imageData.data))
      } catch {
        resolve(DEFAULT_PHOTO_PALETTE)
      }
    }

    img.onerror = () => resolve(DEFAULT_PHOTO_PALETTE)
    img.src = imageUrl
  })
}
