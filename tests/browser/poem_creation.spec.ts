import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DateTime } from 'luxon'
import sharp from 'sharp'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import PhotoProcessingService from '#services/photo_processing_service'
import PoemGenerationService from '#services/poem_generation_service'
import {
  createMinimalHeicBuffer,
  createTempFile,
  createTestImageBuffer,
  FakePoemGenerationService,
  fetchCsrfContext,
  postPoemUpload,
  setupActivePoem,
  setupActivePoemWithoutPalette,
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

  test('renders the localized Vine validation error when uploading a disallowed GIF file', async ({
    visit,
    route,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    // Replace OpenRouter API calls so the test stays isolated from external network calls
    swap(PoemGenerationService, new FakePoemGenerationService())

    const raw = await createTestImageBuffer({ width: 200, height: 200, format: 'gif' })
    const file = await createTempFile('animated.gif', raw)

    try {
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPath(route('home'))
      await page.assertVisible(
        page.getByText('Elige una imagen JPG, PNG, WebP, AVIF o HEIC.', { exact: true })
      )
    } finally {
      await file.cleanup()
    }
  })

  test('renders the localized 20 MB size error when uploading an oversized file ({caseLabel})')
    .with([
      {
        caseLabel: 'Vine 20 MB limit, es',
        homeRoute: 'home' as const,
        fileLabel: 'Elegir una foto',
        submitLabel: 'Escribir el poema',
        sizeBytes: 20 * 1024 * 1024 + 64 * 1024,
        expectedMessage: 'Elige una foto de hasta 20 MB.',
      },
      {
        caseLabel: 'Vine 20 MB limit, en',
        homeRoute: 'en.home' as const,
        fileLabel: 'Choose a photo',
        submitLabel: 'Write the poem',
        sizeBytes: 20 * 1024 * 1024 + 64 * 1024,
        expectedMessage: 'Please choose a photo up to 20 MB.',
      },
      {
        caseLabel: 'bodyparser 413 limit, es',
        homeRoute: 'home' as const,
        fileLabel: 'Elegir una foto',
        submitLabel: 'Escribir el poema',
        sizeBytes: 21 * 1024 * 1024 + 64 * 1024,
        expectedMessage: 'Elige una foto de hasta 20 MB.',
      },
      {
        caseLabel: 'bodyparser 413 limit, en',
        homeRoute: 'en.home' as const,
        fileLabel: 'Choose a photo',
        submitLabel: 'Write the poem',
        sizeBytes: 21 * 1024 * 1024 + 64 * 1024,
        expectedMessage: 'Please choose a photo up to 20 MB.',
      },
    ] as const)
    .run(
      async (
        { visit, route, db, swap },
        { homeRoute, fileLabel, submitLabel, sizeBytes, expectedMessage }
      ) => {
        using fakeDisk = drive.fake('fs')
        void fakeDisk
        // Replace OpenRouter API calls so oversized upload tests stay isolated from external calls
        swap(PoemGenerationService, new FakePoemGenerationService())

        const file = await createTempFile('oversized.jpg', Buffer.alloc(sizeBytes))

        try {
          const page = await visit(route(homeRoute))

          await page.getByLabel(fileLabel, { exact: true }).setInputFiles(file.path)
          await page.getByRole('button', { name: submitLabel, exact: true }).click()

          await page.assertPath(route(homeRoute))
          await page.assertVisible(page.getByText(expectedMessage, { exact: true }))
          await db.assertEmpty('poems')
        } finally {
          await file.cleanup()
        }
      }
    )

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
          'No pudimos leer esta foto. Prueba con otra imagen JPG, PNG, WebP, AVIF o HEIC.',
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
          'No pudimos escribir un poema para esta foto ahora mismo. Inténtalo de nuevo en un momento.',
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

  test('submits a multi-image HEIC upload and persists the primary numbered JPEG output', async ({
    visit,
    route,
    db,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    const primaryJpeg = await createTestImageBuffer({ width: 1600, height: 900, format: 'jpeg' })
    const secondaryJpeg = await createTestImageBuffer({ width: 600, height: 600, format: 'jpeg' })

    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())
    // Replace external heif-convert CLI binary while keeping real Sharp photo processing
    swap(
      PhotoProcessingService,
      new PhotoProcessingService({
        runCommand: async (command, args) => {
          if (command !== 'heif-convert') {
            throw new Error(`Unexpected command: ${command}`)
          }
          const workDir = dirname(args[3])
          await writeFile(join(workDir, 'converted-1.jpg'), primaryJpeg)
          await writeFile(join(workDir, 'converted-2.jpg'), secondaryJpeg)
        },
      })
    )

    const file = await createTempFile('portrait.heic', createMinimalHeicBuffer())

    try {
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('radio', { name: 'Romántico', exact: true }).click()
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPathMatches(/^\/p\/[A-Za-z0-9_-]{10}$/)
      await page.assertVisible(
        page.getByRole('heading', { name: 'Sal sobre el cristal', exact: true })
      )
      await page.assertVisible(page.getByRole('img', { name: 'Sal sobre el cristal', exact: true }))
      await db.assertHas('poems', { photo_width: 1200, photo_height: 675 })
    } finally {
      await file.cleanup()
    }
  })

  test('submits a HEIC upload and falls back to the first generated JPEG in numeric order', async ({
    visit,
    route,
    db,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    const frameTwoJpeg = await createTestImageBuffer({ width: 1000, height: 500, format: 'jpeg' })
    const frameTenJpeg = await createTestImageBuffer({ width: 500, height: 500, format: 'jpeg' })

    // Replace OpenRouter API calls with a deterministic fake poem generator
    swap(PoemGenerationService, new FakePoemGenerationService())
    // Replace external heif-convert CLI binary while keeping real Sharp photo processing
    swap(
      PhotoProcessingService,
      new PhotoProcessingService({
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
    )

    const file = await createTempFile('burst.heic', createMinimalHeicBuffer())

    try {
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPathMatches(/^\/p\/[A-Za-z0-9_-]{10}$/)
      await page.assertVisible(
        page.getByRole('heading', { name: 'Sal sobre el cristal', exact: true })
      )
      await page.assertVisible(page.getByRole('img', { name: 'Sal sobre el cristal', exact: true }))
      await db.assertHas('poems', { photo_width: 1000, photo_height: 500 })
    } finally {
      await file.cleanup()
    }
  })

  test('renders the localized invalid-photo error when HEIC conversion produces no JPEG output', async ({
    visit,
    route,
    db,
    swap,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    // Replace OpenRouter API calls so the test stays isolated from external network calls
    swap(PoemGenerationService, new FakePoemGenerationService())
    // Replace external heif-convert CLI binary with one that exits cleanly without writing any JPEG
    swap(
      PhotoProcessingService,
      new PhotoProcessingService({
        runCommand: async (command) => {
          if (command === 'heif-convert') {
            return
          }
          throw new Error(`Converter unavailable: ${command}`)
        },
      })
    )

    const file = await createTempFile('empty.heic', createMinimalHeicBuffer())

    try {
      const page = await visit(route('home'))

      await page.getByLabel('Elegir una foto', { exact: true }).setInputFiles(file.path)
      await page.getByRole('button', { name: 'Escribir el poema', exact: true }).click()

      await page.assertPath(route('home'))
      await page.assertVisible(
        page.getByText(
          'No pudimos leer esta foto. Prueba con otra imagen JPG, PNG, WebP, AVIF o HEIC.',
          { exact: true }
        )
      )
      await db.assertEmpty('poems')
    } finally {
      await file.cleanup()
    }
  })
})

test.group('Poem page browser display', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('renders poem stanzas, photo, formatted date, and expiration details on GET /p/:id', async ({
    visit,
    route,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const createdAt = DateTime.local().set({ hour: 18, minute: 42, second: 0, millisecond: 0 })
    const expiresAt = createdAt.plus({ hours: 24 })
    const poem = await setupActivePoem({
      slug: 'showdetail',
      title: 'Luz en la ventana',
      body: 'Primera estrofa en el cristal.\n\nSegunda estrofa junto al mar.',
      createdAt,
      expiresAt,
    })

    const page = await visit(route('poem.show', { id: poem.slug }))

    await page.assertVisible(page.getByRole('heading', { name: 'Luz en la ventana', exact: true }))
    await page.assertVisible(page.getByText('Primera estrofa en el cristal.', { exact: true }))
    await page.assertVisible(page.getByText('Segunda estrofa junto al mar.', { exact: true }))
    await page.assertVisible(page.getByRole('img', { name: 'Luz en la ventana', exact: true }))
    await page.assertVisible(
      page.getByText('Mañana a las 18:42, junto con la foto. No se puede reescribir.', {
        exact: true,
      })
    )
  })

  test('renders Spanish singular-hour expiration copy when a poem expires at 01:xx', async ({
    visit,
    route,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const expiresAt = DateTime.local()
      .plus({ days: 1 })
      .set({ hour: 1, minute: 15, second: 0, millisecond: 0 })
    const poem = await setupActivePoem({
      slug: 'singular01',
      title: 'Hora solitaria',
      expiresAt,
    })

    const page = await visit(route('poem.show', { id: poem.slug }))

    await page.assertVisible(
      page.getByText('Mañana a la 01:15, junto con la foto. No se puede reescribir.', {
        exact: true,
      })
    )
  })

  test('renders a poem whose stored palette columns are null using the default palette', async ({
    visit,
    route,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupActivePoemWithoutPalette({
      slug: 'nopalette1',
      title: 'Sin paleta guardada',
    })

    const page = await visit(route('poem.show', { id: poem.slug }))

    await page.assertVisible(
      page.getByRole('heading', { name: 'Sin paleta guardada', exact: true })
    )
  })

  test('exports a PNG with a painted mood field when saving a poem image under reduced motion', async ({
    visit,
    route,
    assert,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupActivePoem({
      slug: 'savepng123',
      title: 'Campo en calma',
    })

    const page = await visit(route('poem.show', { id: poem.slug }))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()

    await page.assertVisible(page.getByRole('heading', { name: 'Campo en calma', exact: true }))

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Guardar imagen', exact: true }).click(),
    ])

    assert.equal(download.suggestedFilename(), `poesia-${poem.slug}.png`)
    const filePath = await download.path()
    assert.isString(filePath)

    const metadata = await sharp(filePath!).metadata()
    assert.equal(metadata.format, 'png')
    assert.equal(metadata.width, 1440)
    assert.equal(metadata.height, 900)

    const pixel = await sharp(filePath!)
      .extract({ left: 24, top: 200, width: 1, height: 1 })
      .raw()
      .toBuffer()
    const channelSum = pixel[0] + pixel[1] + pixel[2]
    assert.isAbove(channelSum, 0)
    assert.isBelow(channelSum, 255 * 3)
  })

  test('navigates back to the localized home page via the new-photo anchor link', async ({
    visit,
    route,
  }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk

    const poem = await setupActivePoem({
      slug: 'navhome001',
      locale: 'es',
      title: 'Brisa de otoño',
    })

    const page = await visit(route('poem.show', { id: poem.slug }))
    await page.getByRole('link', { name: 'Un poema para otra foto', exact: true }).click()

    const homeHeading = page.getByRole('heading', {
      level: 1,
      name: 'Convierte una foto en un poema',
      exact: true,
    })
    await homeHeading.waitFor()
    await page.assertPath(route('home'))
    await page.assertTitle('Convierte una foto en un poema gratis | poesia.pics')
    await page.assertVisible(homeHeading)
  })
})
