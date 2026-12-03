import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import InvalidPhotoException from '#exceptions/invalid_photo_exception'
import { PhotoPalette } from '#shared/photo_palette'
import type { PhotoPaletteData } from '#types/photo_palette'
import type { PhotoCommandRunner, PhotoProcessingServiceOptions, ProcessedPhoto } from '#types/poem'

const execFileAsync = promisify(execFile)

const DISPLAY_MAX_DIMENSION = 1200
const AI_MAX_DIMENSION = 1024
const PALETTE_SAMPLE_SIZE = 64
const MAX_INPUT_PIXELS = 64_000_000
const HEIF_OUTPUT_FILENAME = 'converted.jpg'
const HEIF_PRIMARY_OUTPUT_FILENAME = 'converted-1.jpg'

const OG_WIDTH = 1200
const OG_HEIGHT = 630
const OG_FRAME_PAD = 16
const OG_MAX_PHOTO_WIDTH = 928
const OG_MAX_PHOTO_HEIGHT = 486
const MIN_PHOTO_RATIO = 0.45
const MAX_PHOTO_RATIO = 2.2

export default class PhotoProcessingService {
  #runCommand: PhotoCommandRunner

  constructor(options: PhotoProcessingServiceOptions = {}) {
    this.#runCommand =
      options.runCommand ??
      (async (command, args) => {
        await execFileAsync(command, args, { timeout: 15_000 })
      })
  }

  async process(filePath: string): Promise<ProcessedPhoto> {
    const sourceBuffer = await this.#loadDecodableBuffer(filePath)

    try {
      const oriented = sharp(sourceBuffer, {
        failOn: 'error',
        limitInputPixels: MAX_INPUT_PIXELS,
      }).rotate()

      const [{ data: displayBuffer, info: displayInfo }, aiBuffer, { data: paletteRaw }] =
        await Promise.all([
          oriented
            .clone()
            .resize(DISPLAY_MAX_DIMENSION, DISPLAY_MAX_DIMENSION, {
              fit: 'inside',
              withoutEnlargement: true,
            })
            .webp({ quality: 82 })
            .toBuffer({ resolveWithObject: true }),
          oriented
            .clone()
            .resize(AI_MAX_DIMENSION, AI_MAX_DIMENSION, {
              fit: 'inside',
              withoutEnlargement: true,
            })
            .jpeg({ quality: 78, mozjpeg: true })
            .toBuffer(),
          oriented
            .clone()
            .resize(PALETTE_SAMPLE_SIZE, PALETTE_SAMPLE_SIZE, { fit: 'fill' })
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true }),
        ])

      if (!displayInfo.width || !displayInfo.height) {
        throw new InvalidPhotoException()
      }

      const palette = PhotoPalette.fromPixels(
        new Uint8ClampedArray(paletteRaw.buffer, paletteRaw.byteOffset, paletteRaw.byteLength)
      ).toData()

      return {
        displayBuffer,
        displayExtension: 'webp',
        width: displayInfo.width,
        height: displayInfo.height,
        aiBuffer,
        aiMediaType: 'image/jpeg',
        palette,
      }
    } catch (error) {
      if (error instanceof InvalidPhotoException) {
        throw error
      }
      throw new InvalidPhotoException(undefined, { cause: error })
    }
  }

  async composeOgImage(photoBytes: Uint8Array, palette: PhotoPaletteData): Promise<Buffer> {
    const source = sharp(photoBytes, {
      failOn: 'error',
      limitInputPixels: MAX_INPUT_PIXELS,
    }).rotate()

    const metadata = await source.metadata()
    if (!metadata.width || !metadata.height) {
      throw new Error('Unable to read photo dimensions for OG image')
    }

    const fitted = this.#fitOgPhoto(metadata.width, metadata.height)
    const frameWidth = fitted.width + OG_FRAME_PAD * 2
    const frameHeight = fitted.height + OG_FRAME_PAD * 2
    const frameX = Math.round((OG_WIDTH - frameWidth) / 2)
    const frameY = Math.round((OG_HEIGHT - frameHeight) / 2)

    const { data: photoData, info: photoInfo } = await source
      .clone()
      .resize(fitted.width, fitted.height, {
        fit: 'cover',
        position: 'centre',
      })
      .raw()
      .toBuffer({ resolveWithObject: true })

    const backdropSvg = Buffer.from(
      this.#buildOgBackdropSvg({
        palette,
        frameX,
        frameY,
        frameWidth,
        frameHeight,
      })
    )

    return sharp(backdropSvg)
      .composite([
        {
          input: photoData,
          raw: {
            width: photoInfo.width,
            height: photoInfo.height,
            channels: photoInfo.channels,
          },
          left: frameX + OG_FRAME_PAD,
          top: frameY + OG_FRAME_PAD,
        },
      ])
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer()
  }

  #fitOgPhoto(srcWidth: number, srcHeight: number): { width: number; height: number } {
    const clampedRatio = Math.max(MIN_PHOTO_RATIO, Math.min(MAX_PHOTO_RATIO, srcWidth / srcHeight))
    let width = OG_MAX_PHOTO_WIDTH
    let height = width / clampedRatio

    if (height > OG_MAX_PHOTO_HEIGHT) {
      height = OG_MAX_PHOTO_HEIGHT
      width = height * clampedRatio
    }

    return {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    }
  }

  #buildOgBackdropSvg(options: {
    palette: PhotoPaletteData
    frameX: number
    frameY: number
    frameWidth: number
    frameHeight: number
  }): string {
    const { palette, frameX, frameY, frameWidth, frameHeight } = options
    const { colorA, colorB, colorC } = palette

    const angle = (palette.seed || 0) * 0.73
    const glowAX = Math.round(22 + Math.cos(angle) * 10)
    const glowAY = Math.round(24 + Math.sin(angle * 0.8) * 10)
    const glowBX = Math.round(78 + Math.sin(angle * 0.9) * 10)
    const glowBY = Math.round(30 + Math.cos(angle * 0.7) * 12)
    const glowCX = Math.round(52 + Math.cos(angle * 0.6) * 12)
    const glowCY = Math.round(86 + Math.sin(angle * 0.5) * 8)

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">
  <defs>
    <linearGradient id="mood-base" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${colorA}" />
      <stop offset="52%" stop-color="${colorB}" />
      <stop offset="100%" stop-color="${colorC}" />
    </linearGradient>
    <radialGradient id="wash-a" cx="${glowAX}%" cy="${glowAY}%" r="62%">
      <stop offset="0%" stop-color="${colorA}" stop-opacity="0.88" />
      <stop offset="100%" stop-color="${colorA}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="wash-b" cx="${glowBX}%" cy="${glowBY}%" r="60%">
      <stop offset="0%" stop-color="${colorB}" stop-opacity="0.82" />
      <stop offset="100%" stop-color="${colorB}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="wash-c" cx="${glowCX}%" cy="${glowCY}%" r="65%">
      <stop offset="0%" stop-color="${colorC}" stop-opacity="0.78" />
      <stop offset="100%" stop-color="${colorC}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="vignette" cx="50%" cy="50%" r="72%">
      <stop offset="58%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.16" />
    </radialGradient>
    <filter id="print-shadow" x="-20%" y="-20%" width="140%" height="150%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="20" />
      <feOffset dx="0" dy="18" result="offsetblur" />
      <feComponentTransfer>
        <feFuncA type="linear" slope="0.28" />
      </feComponentTransfer>
      <feMerge>
        <feMergeNode />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#mood-base)" />
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#wash-a)" />
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#wash-b)" />
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#wash-c)" />
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#vignette)" />
  <rect x="${frameX}" y="${frameY}" width="${frameWidth}" height="${frameHeight}" fill="#FFFFFF" filter="url(#print-shadow)" />
</svg>`
  }

  async #loadDecodableBuffer(filePath: string): Promise<Buffer> {
    const rawBuffer = await readFile(filePath)

    try {
      await sharp(rawBuffer, {
        failOn: 'error',
        limitInputPixels: MAX_INPUT_PIXELS,
      }).metadata()
      return rawBuffer
    } catch (error) {
      if (!this.#isHeifError(error)) {
        throw new InvalidPhotoException(undefined, { cause: error })
      }
    }

    const converted = await this.#convertHeifFile(filePath)
    if (!converted) {
      throw new InvalidPhotoException()
    }

    return converted
  }

  #isHeifError(error: unknown): boolean {
    if (!(error instanceof Error)) {
      return false
    }
    return /heif|heic|hevc|compression format has not been built in/i.test(error.message)
  }

  async #convertHeifFile(filePath: string): Promise<Buffer | null> {
    const workDir = await mkdtemp(join(tmpdir(), 'poesia-heif-'))
    const outputPath = join(workDir, HEIF_OUTPUT_FILENAME)

    try {
      const convertedWithHeifConvert = await this.#tryExec('heif-convert', [
        '-q',
        '92',
        filePath,
        outputPath,
      ])
      if (convertedWithHeifConvert) {
        const converted = await this.#readConvertedJpeg(workDir)
        if (converted) {
          return converted
        }
      }

      if (process.platform !== 'darwin') {
        return null
      }

      const convertedWithSips = await this.#tryExec('sips', [
        '-s',
        'format',
        'jpeg',
        filePath,
        '--out',
        outputPath,
      ])
      if (!convertedWithSips) {
        return null
      }

      return await readFile(outputPath)
    } catch {
      return null
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }

  async #readConvertedJpeg(workDir: string): Promise<Buffer | null> {
    const dirEntries = await readdir(workDir, { withFileTypes: true })
    const entries = dirEntries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.jpg'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

    if (entries.length === 0) {
      return null
    }

    if (entries.includes(HEIF_OUTPUT_FILENAME)) {
      return readFile(join(workDir, HEIF_OUTPUT_FILENAME))
    }

    if (entries.includes(HEIF_PRIMARY_OUTPUT_FILENAME)) {
      return readFile(join(workDir, HEIF_PRIMARY_OUTPUT_FILENAME))
    }

    return readFile(join(workDir, entries[0]))
  }

  async #tryExec(command: string, args: string[]): Promise<boolean> {
    try {
      await this.#runCommand(command, args)
      return true
    } catch {
      return false
    }
  }
}
