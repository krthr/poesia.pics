import { access, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { test } from '@japa/runner'
import sharp from 'sharp'
import InvalidPhotoException from '#exceptions/invalid_photo_exception'
import PhotoProcessingService from '#services/photo_processing_service'
import {
  createMinimalHeicBuffer,
  createTempFile,
  createTestImageBuffer,
} from '#tests/helpers/poem_fakes'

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

  test('reads converted.jpg when heif-convert writes a single JPEG alongside auxiliary outputs', async ({
    assert,
  }) => {
    const file = await createTempFile('single.heic', createMinimalHeicBuffer())
    const primaryJpeg = await createTestImageBuffer({ width: 1000, height: 750, format: 'jpeg' })
    const depthJpeg = await createTestImageBuffer({ width: 400, height: 400, format: 'jpeg' })

    try {
      // Replace external heif-convert binary with a deterministic filesystem writer
      const service = new PhotoProcessingService({
        runCommand: async (command, args) => {
          if (command !== 'heif-convert') {
            throw new Error(`Unexpected command: ${command}`)
          }
          const workDir = dirname(args[3])
          await writeFile(join(workDir, 'converted.jpg'), primaryJpeg)
          await writeFile(join(workDir, 'converted-depth.jpg'), depthJpeg)
        },
      })

      const processed = await service.process(file.path)

      assert.equal(processed.displayExtension, 'webp')
      assert.equal(processed.width, 1000)
      assert.equal(processed.height, 750)
    } finally {
      await file.cleanup()
    }
  })

  test('falls back to converted-1.jpg when heif-convert writes numbered outputs for multi-image HEIC files', async ({
    assert,
  }) => {
    const file = await createTempFile('portrait.heic', createMinimalHeicBuffer())
    const primaryJpeg = await createTestImageBuffer({ width: 1600, height: 900, format: 'jpeg' })
    const secondaryJpeg = await createTestImageBuffer({ width: 600, height: 600, format: 'jpeg' })

    try {
      // Simulate heif-convert writing converted-1.jpg and converted-2.jpg for multi-image iPhone HEIC
      const service = new PhotoProcessingService({
        runCommand: async (command, args) => {
          if (command !== 'heif-convert') {
            throw new Error(`Unexpected command: ${command}`)
          }
          const workDir = dirname(args[3])
          await writeFile(join(workDir, 'converted-1.jpg'), primaryJpeg)
          await writeFile(join(workDir, 'converted-2.jpg'), secondaryJpeg)
        },
      })

      const processed = await service.process(file.path)

      assert.equal(processed.displayExtension, 'webp')
      assert.equal(processed.width, 1200)
      assert.equal(processed.height, 675)

      const aiMeta = await sharp(processed.aiBuffer).metadata()
      assert.equal(aiMeta.format, 'jpeg')
      assert.equal(aiMeta.width, 1024)
      assert.equal(aiMeta.height, 576)
    } finally {
      await file.cleanup()
    }
  })

  test('falls back to the first generated JPEG in numeric order when neither converted.jpg nor converted-1.jpg exists', async ({
    assert,
  }) => {
    const file = await createTempFile('burst.heic', createMinimalHeicBuffer())
    const frameTwoJpeg = await createTestImageBuffer({ width: 1000, height: 500, format: 'jpeg' })
    const frameTenJpeg = await createTestImageBuffer({ width: 500, height: 500, format: 'jpeg' })

    try {
      // Simulate heif-convert writing numbered outputs starting past 1 alongside non-JPEG files
      const service = new PhotoProcessingService({
        runCommand: async (command, args) => {
          if (command !== 'heif-convert') {
            throw new Error(`Unexpected command: ${command}`)
          }
          const workDir = dirname(args[3])
          await writeFile(join(workDir, 'metadata.txt'), 'ignored')
          await writeFile(join(workDir, 'converted-10.jpg'), frameTenJpeg)
          await writeFile(join(workDir, 'converted-2.jpg'), frameTwoJpeg)
        },
      })

      const processed = await service.process(file.path)

      assert.equal(processed.width, 1000)
      assert.equal(processed.height, 500)
    } finally {
      await file.cleanup()
    }
  })

  test('cleans up the temporary HEIC working directory after multi-image conversion', async ({
    assert,
  }) => {
    const file = await createTempFile('cleanup.heic', createMinimalHeicBuffer())
    const primaryJpeg = await createTestImageBuffer({ width: 800, height: 600, format: 'jpeg' })
    let capturedWorkDir = ''

    try {
      // Replace external heif-convert binary and record the temporary directory it wrote into
      const service = new PhotoProcessingService({
        runCommand: async (command, args) => {
          if (command !== 'heif-convert') {
            throw new Error(`Unexpected command: ${command}`)
          }
          capturedWorkDir = dirname(args[3])
          await writeFile(join(capturedWorkDir, 'converted-1.jpg'), primaryJpeg)
          await writeFile(join(capturedWorkDir, 'converted-2.jpg'), primaryJpeg)
        },
      })

      await service.process(file.path)

      assert.isNotEmpty(capturedWorkDir)
      await assert.rejects(() => access(capturedWorkDir))
    } finally {
      await file.cleanup()
    }
  })

  test('throws InvalidPhotoException when heif-convert exits without writing any JPEG output', async ({
    assert,
  }) => {
    const file = await createTempFile('empty.heic', createMinimalHeicBuffer())
    let capturedWorkDir = ''

    try {
      // Simulate heif-convert succeeding with no JPEG output and no fallback converter available
      const service = new PhotoProcessingService({
        runCommand: async (command, args) => {
          if (command === 'heif-convert') {
            capturedWorkDir = dirname(args[3])
            return
          }
          throw new Error(`Converter unavailable: ${command}`)
        },
      })

      await assert.rejects(() => service.process(file.path), InvalidPhotoException)
      assert.isNotEmpty(capturedWorkDir)
      await assert.rejects(() => access(capturedWorkDir))
    } finally {
      await file.cleanup()
    }
  })
})
