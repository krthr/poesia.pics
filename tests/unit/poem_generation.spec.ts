import { NoObjectGeneratedError } from 'ai'
import { test } from '@japa/runner'
import PoemGenerationFailedException from '#exceptions/poem_generation_failed_exception'
import PoemGenerationService from '#services/poem_generation_service'

test.group('PoemGenerationService', () => {
  test('throws PoemGenerationFailedException when OPENROUTER_API_KEY is missing', async ({
    assert,
  }) => {
    const service = new PoemGenerationService({ apiKey: '' })

    await assert.rejects(
      () =>
        service.generate({
          imageBuffer: Buffer.from('fake-jpeg'),
          imageMediaType: 'image/jpeg',
          mood: 'nostalgic',
          locale: 'es',
        }),
      PoemGenerationFailedException
    )
  })

  test('normalizes title punctuation and stanza spacing in generated output', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a deterministic stub
    const service = new PoemGenerationService({
      primaryModel: 'mistralai/mistral-large-2512',
      fallbackModels: ['mistralai/mistral-large-2512', 'qwen/qwen3-vl-235b-a22b-instruct'],
      runModel: async () => ({
        title: '  «Luz en el muelle.»  ',
        stanzas: ['  Primera línea  \n\n  Segunda línea  ', '  Tercera línea  '],
        modelId: 'mistralai/mistral-large-2512',
      }),
    })

    const result = await service.generate({
      imageBuffer: Buffer.from('fake-jpeg'),
      imageMediaType: 'image/jpeg',
      mood: 'romantic',
      locale: 'es',
    })

    assert.equal(result.title, 'Luz en el muelle')
    assert.equal(result.body, 'Primera línea\nSegunda línea\n\nTercera línea')
    assert.equal(result.model, 'mistralai/mistral-large-2512')
  })

  test('throws PoemGenerationFailedException when model returns empty stanzas', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a deterministic stub
    const service = new PoemGenerationService({
      runModel: async () => ({
        title: 'Still water',
        stanzas: ['   ', '\n'],
        modelId: 'mistralai/mistral-large-2512',
      }),
    })

    await assert.rejects(
      () =>
        service.generate({
          imageBuffer: Buffer.from('fake-jpeg'),
          imageMediaType: 'image/jpeg',
          mood: 'sad',
          locale: 'en',
        }),
      PoemGenerationFailedException
    )
  })

  test('throws PoemGenerationFailedException when normalized title is empty', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a deterministic stub
    const service = new PoemGenerationService({
      runModel: async () => ({
        title: '«.»',
        stanzas: ['A quiet room after rain'],
        modelId: 'mistralai/mistral-large-2512',
      }),
    })

    await assert.rejects(
      () =>
        service.generate({
          imageBuffer: Buffer.from('fake-jpeg'),
          imageMediaType: 'image/jpeg',
          mood: 'sad',
          locale: 'en',
        }),
      PoemGenerationFailedException
    )
  })

  test('falls back to secondary model when primary returns refusal text inside JSON', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a stub that refuses on the primary model
    const service = new PoemGenerationService({
      primaryModel: 'mistralai/mistral-large-2512',
      runModel: async (request) => {
        if (request.modelId === 'mistralai/mistral-large-2512') {
          return {
            title: 'Notice',
            stanzas: ["I'm sorry, I cannot assist with this image."],
            modelId: request.modelId,
          }
        }
        return {
          title: 'Low fever at dusk',
          stanzas: ['Amber on the glass\nwarmth along the sill\nbreath slows in the dark'],
          modelId: request.modelId,
        }
      },
    })

    const result = await service.generate({
      imageBuffer: Buffer.from('fake-jpeg'),
      imageMediaType: 'image/jpeg',
      mood: 'erotic',
      locale: 'en',
    })

    assert.equal(result.title, 'Low fever at dusk')
    assert.equal(result.model, 'mistralai/mistral-small-3.2-24b-instruct')
  })

  test('falls back to secondary model when primary throws NoObjectGeneratedError', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a stub that throws a safety refusal on the primary model
    const service = new PoemGenerationService({
      primaryModel: 'mistralai/mistral-large-2512',
      runModel: async (request) => {
        if (request.modelId === 'mistralai/mistral-large-2512') {
          throw new NoObjectGeneratedError({
            message: 'No object generated: model responded with plain refusal text',
            text: 'I cannot generate a poem for this image.',
            response: {
              id: 'resp-1',
              timestamp: new Date(),
              modelId: request.modelId,
            },
            usage: {
              inputTokens: 100,
              inputTokenDetails: {
                noCacheTokens: 100,
                cacheReadTokens: 0,
                cacheWriteTokens: 0,
              },
              outputTokens: 20,
              outputTokenDetails: {
                textTokens: 20,
                reasoningTokens: 0,
              },
              totalTokens: 120,
            },
            finishReason: 'content-filter',
          })
        }
        return {
          title: 'Fiebre baja al caer la tarde',
          stanzas: [
            'La penumbra entra despacio\ndeja ámbar en el vidrio\ndonde aún tibias la calma',
          ],
          modelId: request.modelId,
        }
      },
    })

    const result = await service.generate({
      imageBuffer: Buffer.from('fake-jpeg'),
      imageMediaType: 'image/jpeg',
      mood: 'erotic',
      locale: 'es',
    })

    assert.equal(result.title, 'Fiebre baja al caer la tarde')
    assert.equal(result.model, 'mistralai/mistral-small-3.2-24b-instruct')
  })

  test('falls back to secondary model when primary throws a provider refusal error message', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a stub throwing a provider moderation error
    const service = new PoemGenerationService({
      primaryModel: 'mistralai/mistral-large-2512',
      runModel: async (request) => {
        if (request.modelId === 'mistralai/mistral-large-2512') {
          throw new Error('Request blocked by content_filter policy')
        }
        return {
          title: 'Low fever at dusk',
          stanzas: ['Amber on the glass\nwarmth along the sill'],
          modelId: request.modelId,
        }
      },
    })

    const result = await service.generate({
      imageBuffer: Buffer.from('fake-jpeg'),
      imageMediaType: 'image/jpeg',
      mood: 'erotic',
      locale: 'en',
    })

    assert.equal(result.title, 'Low fever at dusk')
    assert.equal(result.model, 'mistralai/mistral-small-3.2-24b-instruct')
  })

  test('throws PoemGenerationFailedException without fallback on non-refusal primary errors', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a stub that times out on primary and would succeed on fallback
    const service = new PoemGenerationService({
      primaryModel: 'mistralai/mistral-large-2512',
      runModel: async (request) => {
        if (request.modelId === 'mistralai/mistral-large-2512') {
          throw new Error('Upstream gateway timeout')
        }
        return {
          title: 'Unexpected fallback poem',
          stanzas: ['Should not be returned when primary fails with a non-refusal error'],
          modelId: request.modelId,
        }
      },
    })

    await assert.rejects(
      () =>
        service.generate({
          imageBuffer: Buffer.from('fake-jpeg'),
          imageMediaType: 'image/jpeg',
          mood: 'nostalgic',
          locale: 'es',
        }),
      PoemGenerationFailedException
    )
  })

  test('wraps unexpected fallback errors in PoemGenerationFailedException', async ({ assert }) => {
    // Replace OpenRouter model invocation with a stub where primary refuses and fallback crashes
    const service = new PoemGenerationService({
      primaryModel: 'mistralai/mistral-large-2512',
      runModel: async (request) => {
        if (request.modelId === 'mistralai/mistral-large-2512') {
          throw new Error('Blocked by moderation')
        }
        throw new Error('Fallback provider unavailable')
      },
    })

    await assert.rejects(
      () =>
        service.generate({
          imageBuffer: Buffer.from('fake-jpeg'),
          imageMediaType: 'image/jpeg',
          mood: 'erotic',
          locale: 'en',
        }),
      PoemGenerationFailedException
    )
  })

  test('throws PoemGenerationFailedException when both primary and fallback refuse', async ({
    assert,
  }) => {
    // Replace OpenRouter model invocation with a stub that refuses every attempt
    const service = new PoemGenerationService({
      runModel: async (request) => ({
        title: 'Lo siento',
        stanzas: ['Lo siento, no puedo generar contenido para esta imagen.'],
        modelId: request.modelId,
      }),
    })

    await assert.rejects(
      () =>
        service.generate({
          imageBuffer: Buffer.from('fake-jpeg'),
          imageMediaType: 'image/jpeg',
          mood: 'erotic',
          locale: 'es',
        }),
      PoemGenerationFailedException
    )
  })
})
