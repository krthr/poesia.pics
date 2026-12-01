import { test } from '@japa/runner'
import sharp from 'sharp'
import InvalidPhotoException from '#exceptions/invalid_photo_exception'
import PhotoProcessingService from '#services/photo_processing_service'
import { createTempFile, createTestImageBuffer } from '#tests/helpers/poem_fakes'

test.group('PhotoProcessingService', () => {
  test('resizes landscape images to fit within display and AI bounds while preserving aspect ratio', async ({
    assert,
  }) => {
    const raw = await createTestImageBuffer({ width: 1600, height: 900, format: 'jpeg' })
    const file = await createTempFile('landscape.jpg', raw)

    try {
      const service = new PhotoProcessingService()
      const processed = await service.process(file.path)

      assert.equal(processed.width, 1200)
      assert.equal(processed.height, 675)

      const aiMeta = await sharp(processed.aiBuffer).metadata()
      assert.equal(aiMeta.width, 1024)
      assert.equal(aiMeta.height, 576)
    } finally {
      await file.cleanup()
    }
  })

  test('converts uploaded images to WebP for display and JPEG for AI input', async ({ assert }) => {
    const raw = await createTestImageBuffer({ width: 800, height: 600, format: 'png' })
    const file = await createTempFile('convert.png', raw)

    try {
      const service = new PhotoProcessingService()
      const processed = await service.process(file.path)

      assert.equal(processed.displayExtension, 'webp')
      assert.equal(processed.aiMediaType, 'image/jpeg')

      const displayMeta = await sharp(processed.displayBuffer).metadata()
      assert.equal(displayMeta.format, 'webp')

      const aiMeta = await sharp(processed.aiBuffer).metadata()
      assert.equal(aiMeta.format, 'jpeg')
    } finally {
      await file.cleanup()
    }
  })

  test('strips EXIF metadata from display and AI outputs', async ({ assert }) => {
    const raw = await createTestImageBuffer({
      width: 1000,
      height: 800,
      format: 'jpeg',
      withExif: true,
    })
    const file = await createTempFile('with-exif.jpg', raw)

    try {
      const service = new PhotoProcessingService()
      const processed = await service.process(file.path)

      const displayMeta = await sharp(processed.displayBuffer).metadata()
      assert.isUndefined(displayMeta.exif)

      const aiMeta = await sharp(processed.aiBuffer).metadata()
      assert.isUndefined(aiMeta.exif)
    } finally {
      await file.cleanup()
    }
  })

  test('extracts a valid hex color palette from the processed image', async ({ assert }) => {
    const raw = await createTestImageBuffer({
      width: 600,
      height: 600,
      r: 180,
      g: 95,
      b: 40,
      format: 'jpeg',
    })
    const file = await createTempFile('palette.jpg', raw)

    try {
      const service = new PhotoProcessingService()
      const processed = await service.process(file.path)

      assert.match(processed.palette.colorA, /^#[0-9A-F]{6}$/)
      assert.match(processed.palette.colorB, /^#[0-9A-F]{6}$/)
      assert.match(processed.palette.colorC, /^#[0-9A-F]{6}$/)
    } finally {
      await file.cleanup()
    }
  })

  test('does not enlarge small images', async ({ assert }) => {
    const raw = await createTestImageBuffer({
      width: 400,
      height: 500,
      format: 'png',
    })
    const file = await createTempFile('small.png', raw)

    try {
      const service = new PhotoProcessingService()
      const processed = await service.process(file.path)

      assert.equal(processed.width, 400)
      assert.equal(processed.height, 500)
    } finally {
      await file.cleanup()
    }
  })

  test('processes AVIF images natively while preserving aspect ratio', async ({ assert }) => {
    const raw = await createTestImageBuffer({
      width: 1400,
      height: 1050,
      r: 70,
      g: 120,
      b: 150,
      format: 'avif',
    })
    const file = await createTempFile('harbour.avif', raw)

    try {
      const service = new PhotoProcessingService()
      const processed = await service.process(file.path)

      assert.equal(processed.displayExtension, 'webp')
      assert.equal(processed.width, 1200)
      assert.equal(processed.height, 900)
    } finally {
      await file.cleanup()
    }
  })

  test('throws InvalidPhotoException for corrupt non-image files', async ({ assert }) => {
    const file = await createTempFile('fake.jpg', 'not really an image file')

    try {
      const service = new PhotoProcessingService()
      await assert.rejects(() => service.process(file.path), InvalidPhotoException)
    } finally {
      await file.cleanup()
    }
  })

  test('throws InvalidPhotoException for truncated JPEG pixel data with valid header', async ({
    assert,
  }) => {
    const valid = await createTestImageBuffer({ width: 800, height: 600, format: 'jpeg' })
    const truncated = valid.subarray(0, Math.floor(valid.length / 3))
    const file = await createTempFile('truncated.jpg', truncated)

    try {
      const service = new PhotoProcessingService()
      await assert.rejects(() => service.process(file.path), InvalidPhotoException)
    } finally {
      await file.cleanup()
    }
  })
})
