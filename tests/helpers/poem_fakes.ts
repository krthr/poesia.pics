import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import drive from '@adonisjs/drive/services/main'
import { PoemFactory } from '#database/factories/poem_factory'
import PoemGenerationFailedException from '#exceptions/poem_generation_failed_exception'
import type Poem from '#models/poem'
import PoemGenerationService from '#services/poem_generation_service'
import type { PoemScenarioOverrides } from '#tests/helpers/types'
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
  format?: 'jpeg' | 'png' | 'webp' | 'avif' | 'gif'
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
  if (format === 'gif') {
    return pipeline.gif().toBuffer()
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

async function storeFakePhoto(photoKey: string) {
  const buffer = await createTestImageBuffer({ width: 800, height: 600, format: 'webp' })
  await drive.use().put(photoKey, buffer, { contentType: 'image/webp' })
}

export async function setupActivePoem(overrides: PoemScenarioOverrides = {}): Promise<Poem> {
  const attributes = overrides.slug
    ? { ...overrides, photoKey: `poems/${overrides.slug}.webp` }
    : overrides
  const poem = await PoemFactory.merge(attributes).create()
  await storeFakePhoto(poem.photoKey!)
  return poem
}

export async function setupActivePoemWithoutPalette(
  overrides: PoemScenarioOverrides = {}
): Promise<Poem> {
  const attributes = overrides.slug
    ? { ...overrides, photoKey: `poems/${overrides.slug}.webp` }
    : overrides
  const poem = await PoemFactory.apply('withoutPalette').merge(attributes).create()
  await storeFakePhoto(poem.photoKey!)
  return poem
}

export async function setupPendingExpirationPoem(
  overrides: PoemScenarioOverrides = {}
): Promise<Poem> {
  const attributes = overrides.slug
    ? { ...overrides, photoKey: `poems/${overrides.slug}.webp` }
    : overrides
  const poem = await PoemFactory.apply('pastExpiry').merge(attributes).create()
  await storeFakePhoto(poem.photoKey!)
  return poem
}

export async function setupPendingExpirationPoemWithUnremovablePhoto(
  overrides: Pick<PoemScenarioOverrides, 'slug' | 'mood' | 'locale'> = {}
): Promise<Poem> {
  const slug = overrides.slug ?? 'unrm123456'
  const dirKey = `poems/${slug}`
  const poem = await PoemFactory.apply('pastExpiry')
    .merge({ ...overrides, slug, photoKey: dirKey })
    .create()
  await storeFakePhoto(`${dirKey}/blocker.webp`)
  return poem
}

export async function setupExpiredPoem(
  overrides: Pick<PoemScenarioOverrides, 'slug' | 'mood' | 'locale'> = {}
): Promise<Poem> {
  return PoemFactory.apply('expired').merge(overrides).create()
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

export function mergeCookieHeaders(existingCookieHeader: string, setCookies: string[]): string {
  const cookies = new Map<string, string>()

  for (const part of existingCookieHeader.split(';')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) continue
    cookies.set(trimmed.slice(0, eqIndex), trimmed)
  }

  for (const header of setCookies) {
    const pair = header.split(';')[0]?.trim()
    if (!pair) continue
    const eqIndex = pair.indexOf('=')
    if (eqIndex <= 0) continue
    cookies.set(pair.slice(0, eqIndex), pair)
  }

  return [...cookies.values()].join('; ')
}

export function parseInertiaPage(html: string): {
  component: string
  props: { errors?: Record<string, string>; [key: string]: unknown }
  flash?: { error?: string; success?: string }
} {
  const match = html.match(
    /<script[^>]*data-page="app"[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/
  )
  if (!match) {
    throw new Error('Could not find Inertia data-page script in HTML response')
  }
  return JSON.parse(match[1])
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
