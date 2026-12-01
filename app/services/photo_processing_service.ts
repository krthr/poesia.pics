import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import InvalidPhotoException from '#exceptions/invalid_photo_exception'
import { PhotoPalette } from '#shared/photo_palette'
import type { ProcessedPhoto } from '#types/poem'

const execFileAsync = promisify(execFile)

const DISPLAY_MAX_DIMENSION = 1200
const AI_MAX_DIMENSION = 1024
const PALETTE_SAMPLE_SIZE = 64
const MAX_INPUT_PIXELS = 64_000_000

export default class PhotoProcessingService {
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
    const outputPath = join(workDir, 'converted.jpg')

    try {
      const convertedWithHeifConvert = await this.#tryExec('heif-convert', [
        '-q',
        '92',
        filePath,
        outputPath,
      ])
      if (convertedWithHeifConvert) {
        return await readFile(outputPath)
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

  async #tryExec(command: string, args: string[]): Promise<boolean> {
    try {
      await execFileAsync(command, args, { timeout: 15_000 })
      return true
    } catch {
      return false
    }
  }
}
