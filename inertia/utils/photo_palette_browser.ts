import { PhotoPalette } from '#shared/photo_palette'

export function extractPaletteFromImageUrl(imageUrl: string): Promise<PhotoPalette> {
  if (typeof document === 'undefined') {
    return Promise.resolve(PhotoPalette.default())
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
          resolve(PhotoPalette.default())
          return
        }
        ctx.drawImage(img, 0, 0, size, size)
        const imageData = ctx.getImageData(0, 0, size, size)
        resolve(PhotoPalette.fromPixels(imageData.data))
      } catch {
        resolve(PhotoPalette.default())
      }
    }

    img.onerror = () => resolve(PhotoPalette.default())
    img.src = imageUrl
  })
}
