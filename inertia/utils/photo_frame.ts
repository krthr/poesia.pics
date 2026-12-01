export function getClampedPhotoRatio(
  width: number | null | undefined,
  height: number | null | undefined
): number | null {
  if (!width || !height) {
    return null
  }

  return Math.max(0.45, Math.min(2.2, width / height))
}
