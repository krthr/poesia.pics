import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import PoemGenerationService from '#services/poem_generation_service'
import {
  createTempFile,
  createTestImageBuffer,
  FakePoemGenerationService,
  fetchCsrfContext,
  postPoemUpload,
} from '#tests/helpers/poem_fakes'

test.group('Poem creation browser flow', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    return () => limiter.clear(['memory'])
  })

  test('submits a Spanish photo upload through the form and renders the resulting poem', async ({
    visit,
    route,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const raw = await createTestImageBuffer({ width: 1200, height: 900, format: 'jpeg' })
    const file = await createTempFile('atardecer.jpg', raw)

    try {
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('radio', { name: 'Romántico', exact: true }).click()
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPathMatches(/^\/p\/[A-Za-z0-9_-]{10}$/)
      await page.assertVisible(
        page.getByRole('heading', { name: 'Sal sobre el cristal', exact: true })
      )
      await page.assertVisible(page.getByText('Romántico', { exact: true }).first())
    } finally {
      await file.cleanup()
    }
  })

  test('submits an English photo upload through the form and renders the resulting poem', async ({
    visit,
    route,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const raw = await createTestImageBuffer({ width: 900, height: 1200, format: 'png' })
    const file = await createTempFile('rain.png', raw)

    try {
      const page = await visit(route('en.home'))

      await page.getByLabel('Choose a photo', { exact: true }).setInputFiles(file.path)
      await page.getByRole('radio', { name: 'Erotic', exact: true }).click()
      await page.getByRole('button', { name: 'Write the poem', exact: true }).click()

      await page.assertPathMatches(/^\/en\/p\/[A-Za-z0-9_-]{10}$/)
      await page.assertVisible(
        page.getByRole('heading', { name: 'Salt on the glass', exact: true })
      )
      await page.assertVisible(page.getByText('Erotic', { exact: true }).first())
    } finally {
      await file.cleanup()
    }
  })

  test('renders the localized invalid-photo error when uploading a corrupt image file', async ({
    visit,
    route,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls so the test stays isolated from external network calls
    swap(PoemGenerationService, new FakePoemGenerationService())

    const valid = await createTestImageBuffer({ width: 800, height: 600, format: 'jpeg' })
    const truncated = valid.subarray(0, Math.floor(valid.length / 3))
    const file = await createTempFile('corrupt.jpg', truncated)

    try {
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPath(route('home'))
      await page.assertVisible(
        page.getByText(
          'No pudimos leer esta fotografía. Prueba con otra imagen JPG, PNG, WebP, AVIF o HEIC.',
          { exact: true }
        )
      )
    } finally {
      await file.cleanup()
    }
  })

  test('renders the localized generation-failed error when poem generation fails', async ({
    visit,
    route,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls with a failing fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService({ shouldFail: true }))

    const raw = await createTestImageBuffer({ width: 600, height: 600, format: 'jpeg' })
    const file = await createTempFile('dusk.jpg', raw)

    try {
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPath(route('home'))
      await page.assertVisible(
        page.getByText(
          'No pudimos escribir un poema para esta fotografía ahora mismo. Inténtalo de nuevo en un momento.',
          { exact: true }
        )
      )
    } finally {
      await file.cleanup()
    }
  })

  test('renders the localized rate-limit error after exceeding the hourly upload limit', async ({
    visit,
    route,
    browserContext,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())

    const raw = await createTestImageBuffer({ width: 400, height: 300, format: 'jpeg' })
    const file = await createTempFile('limit.jpg', raw)
    const baseUrl = `http://${process.env.HOST ?? 'localhost'}:${process.env.PORT ?? '3333'}`

    try {
      const { cookieHeader, xsrfToken } = await fetchCsrfContext(baseUrl, '/')
      for (let i = 0; i < 10; i++) {
        await postPoemUpload({
          baseUrl,
          path: '/poems',
          cookieHeader,
          xsrfToken,
          imageBuffer: raw,
          fileName: 'limit.jpg',
          mood: 'hopeful',
          forwardedIp: '203.0.113.99',
        })
      }

      await browserContext.setExtraHTTPHeaders({ 'X-Forwarded-For': '203.0.113.99' })
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPath(route('home'))
      await page.assertVisible(
        page.getByText('Espera un momento antes de intentarlo de nuevo.', { exact: true })
      )
    } finally {
      await file.cleanup()
    }
  })
})
