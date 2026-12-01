export function getClampedPhotoStyle(
  width: number | null | undefined,
  height: number | null | undefined
): { aspectRatio: string; objectFit: 'cover' } | undefined {
  if (!width || !height) {
    return undefined
  }

  const ratio = width / height
  if (ratio > 2.2) {
    return { aspectRatio: '2.2 / 1', objectFit: 'cover' }
  }
  if (ratio < 0.45) {
    return { aspectRatio: '0.45 / 1', objectFit: 'cover' }
  }
  return undefined
}
