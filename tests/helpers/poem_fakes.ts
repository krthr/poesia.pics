import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DateTime } from 'luxon'
import sharp from 'sharp'
import drive from '@adonisjs/drive/services/main'
import PoemGenerationFailedException from '#exceptions/poem_generation_failed_exception'
import Poem from '#models/poem'
import PoemGenerationService from '#services/poem_generation_service'
import type { GeneratedPoem, PoemGenerationInput } from '#types/poem'

export class FakePoemGenerationService extends PoemGenerationService {
  #shouldFail: boolean

  constructor(options: { shouldFail?: boolean } = {}) {
    super()
    this.#shouldFail = options.shouldFail ?? false
  }

  async generate(input: PoemGenerationInput): Promise<GeneratedPoem> {
    if (this.#shouldFail) {
      throw new PoemGenerationFailedException('Simulated generation failure')
    }

    if (input.locale === 'en') {
      return {
        title: 'Salt on the glass',
        body: [
          'The harbour holds the amber light\na little longer than the clock allows,\nas if the tide forgot its train.',
          'Your coat still smells of cedar rain,\nthe bench stays warm beside the rail,\nand two gulls argue over air.',
          'Tomorrow takes the paper back,\nso keep this quiet hinge of dusk\nbefore the water folds its name.',
        ].join('\n\n'),
        model: 'x-ai/grok-4.1-fast',
      }
    }

    return {
      title: 'Sal sobre el cristal',
      body: [
        'El puerto guarda la luz ámbar\nun poco más de lo que manda el reloj,\ncomo si la marea olvidara su tren.',
        'Tu abrigo huele aún a lluvia y cedro,\nel banco sigue tibio junto al muro\ny dos gaviotas miden el aire.',
        'Mañana el papel devuelve todo,\nasí que guarda esta bisagra de tarde\nantes de que el agua doble su nombre.',
      ].join('\n\n'),
      model: 'x-ai/grok-4.1-fast',
    }
  }
}

export async function createTestImageBuffer(options: {
  width: number
  height: number
  r?: number
  g?: number
  b?: number
  format?: 'jpeg' | 'png' | 'webp' | 'avif'
  withExif?: boolean
}): Promise<Buffer> {
  const { width, height, r = 176, g = 106, b = 42, format = 'jpeg', withExif = false } = options

  const base = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r, g, b },
    },
  })

  const pipeline = withExif
    ? base.withExif({
        IFD0: {
          Make: 'TestCamera',
          Model: 'SecretModel',
          Copyright: 'Private GPS Test',
        },
      })
    : base

  if (format === 'png') {
    return pipeline.png().toBuffer()
  }
  if (format === 'webp') {
    return pipeline.webp().toBuffer()
  }
  if (format === 'avif') {
    return pipeline.avif().toBuffer()
  }
  return pipeline.jpeg({ quality: 90 }).toBuffer()
}

export async function createTempFile(
  fileName: string,
  contents: Buffer | string
): Promise<{ path: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(join(tmpdir(), 'poesia-test-'))
  const filePath = join(dir, fileName)
  await writeFile(filePath, contents)
  return {
    path: filePath,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  }
}

export async function createSeededPoem(
  overrides: Partial<{
    slug: string
    mood: 'romantic' | 'erotic' | 'sad' | 'nostalgic' | 'tender' | 'restless' | 'hopeful' | 'wry'
    locale: 'es' | 'en'
    title: string
    body: string
    expiresAt: DateTime
    withDriveFile: boolean
  }> = {}
): Promise<Poem> {
  const slug = overrides.slug ?? `t${Math.random().toString(36).slice(2, 10)}`
  const photoKey = `poems/${slug}.webp`

  if (overrides.withDriveFile !== false) {
    const buffer = await createTestImageBuffer({ width: 800, height: 600, format: 'webp' })
    await drive.use().put(photoKey, buffer, { contentType: 'image/webp' })
  }

  return Poem.create({
    slug,
    mood: overrides.mood ?? 'nostalgic',
    locale: overrides.locale ?? 'es',
    title: overrides.title ?? 'Lo que guardó el agua',
    body:
      overrides.body ?? 'Los barcos no se han movido\ndesde la última vez\nque contaste las luces.',
    photoKey,
    photoWidth: 800,
    photoHeight: 600,
    paletteColorA: '#B06A2A',
    paletteColorB: '#4F7690',
    paletteColorC: '#33222C',
    paletteSeed: 3,
    model: 'x-ai/grok-4.1-fast',
    expiresAt: overrides.expiresAt ?? DateTime.now().plus({ hours: 24 }),
  })
}

export async function fetchCsrfContext(baseUrl: string, path = '/') {
  const res = await fetch(`${baseUrl}${path}`)
  const setCookies = res.headers.getSetCookie()
  const cookiePairs = setCookies
    .map((header) => header.split(';')[0])
    .filter((pair): pair is string => Boolean(pair))

  const xsrfPair = cookiePairs.find((pair) => pair.startsWith('XSRF-TOKEN='))
  const xsrfToken = xsrfPair ? decodeURIComponent(xsrfPair.slice('XSRF-TOKEN='.length)) : ''

  return {
    cookieHeader: cookiePairs.join('; '),
    xsrfToken,
  }
}

export async function postPoemUpload(options: {
  baseUrl: string
  path: string
  cookieHeader: string
  xsrfToken: string
  imageBuffer: Buffer
  mimeType?: string
  fileName?: string
  mood: string
  forwardedIp?: string
  referer?: string
}) {
  const formData = new FormData()
  formData.append(
    'photo',
    new Blob([new Uint8Array(options.imageBuffer)], { type: options.mimeType ?? 'image/jpeg' }),
    options.fileName ?? 'photo.jpg'
  )
  formData.append('mood', options.mood)

  const headers: Record<string, string> = {
    'Cookie': options.cookieHeader,
    'X-XSRF-TOKEN': options.xsrfToken,
    'X-Inertia': 'true',
  }
  if (options.forwardedIp) {
    headers['X-Forwarded-For'] = options.forwardedIp
  }
  if (options.referer) {
    headers['Referer'] = options.referer
  }

  return fetch(`${options.baseUrl}${options.path}`, {
    method: 'POST',
    redirect: 'manual',
    headers,
    body: formData,
  })
}
