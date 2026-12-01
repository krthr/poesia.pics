import { NoObjectGeneratedError } from 'ai'
import { test } from '@japa/runner'
import PoemGenerationFailedException from '#exceptions/poem_generation_failed_exception'
import PoemGenerationService from '#services/poem_generation_service'
import type { PoemModelRequest } from '#types/poem'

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

  test('normalizes title punctuation, stanza spacing, and deduplicates fallback models', async ({
    assert,
  }) => {
    const requests: PoemModelRequest[] = []
    const service = new PoemGenerationService({
      primaryModel: 'mistralai/mistral-large-2512',
      fallbackModels: ['mistralai/mistral-large-2512', 'qwen/qwen3-vl-235b-a22b-instruct'],
      runModel: async (request) => {
        requests.push(request)
        return {
          title: '  «Luz en el muelle.»  ',
          stanzas: ['  Primera línea  \n\n  Segunda línea  ', '  Tercera línea  '],
          modelId: 'mistralai/mistral-large-2512',
        }
      },
    })

    const result = await service.generate({
      imageBuffer: Buffer.from('fake-jpeg'),
      imageMediaType: 'image/jpeg',
      mood: 'romantic',
      locale: 'es',
    })

    assert.equal(requests.length, 1)
    assert.deepEqual(requests[0]?.fallbackModels, [
      'mistralai/mistral-large-2512',
      'qwen/qwen3-vl-235b-a22b-instruct',
    ])
    assert.include(requests[0]?.system ?? '', 'Pedro Salinas')
    assert.equal(result.title, 'Luz en el muelle')
    assert.equal(result.body, 'Primera línea\nSegunda línea\n\nTercera línea')
    assert.equal(result.model, 'mistralai/mistral-large-2512')
  })

  test('throws PoemGenerationFailedException when model returns empty stanzas', async ({
    assert,
  }) => {
    const service = new PoemGenerationService({
      runModel: async () => ({
        title: 'Still water',
        stanzas: ['   ', '\n'],
        modelId: 'x-ai/grok-4.1-fast',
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

  test('retries on soft-refusal fallback model when primary returns refusal text inside JSON', async ({
    assert,
  }) => {
    const requests: PoemModelRequest[] = []
    const service = new PoemGenerationService({
      runModel: async (request) => {
        requests.push(request)
        if (requests.length === 1) {
          return {
            title: 'Notice',
            stanzas: ["I'm sorry, I cannot assist with this image."],
            modelId: 'x-ai/grok-4.1-fast',
          }
        }
        return {
          title: 'Low fever at dusk',
          stanzas: ['Amber on the glass\nwarmth along the sill\nbreath slows in the dark'],
          modelId: 'mistralai/mistral-small-3.2-24b-instruct',
        }
      },
    })

    const result = await service.generate({
      imageBuffer: Buffer.from('fake-jpeg'),
      imageMediaType: 'image/jpeg',
      mood: 'erotic',
      locale: 'en',
    })

    assert.equal(requests.length, 2)
    assert.equal(requests[1]?.modelId, 'mistralai/mistral-small-3.2-24b-instruct')
    assert.deepEqual(requests[1]?.providerOrder, ['venice', 'deepinfra'])
    assert.equal(result.title, 'Low fever at dusk')
    assert.equal(result.model, 'mistralai/mistral-small-3.2-24b-instruct')
  })

  test('retries on soft-refusal fallback when primary throws NoObjectGeneratedError or safety block', async ({
    assert,
  }) => {
    const requests: PoemModelRequest[] = []
    const service = new PoemGenerationService({
      runModel: async (request) => {
        requests.push(request)
        if (requests.length === 1) {
          throw new NoObjectGeneratedError({
            message: 'No object generated: model responded with plain refusal text',
            text: 'I cannot generate a poem for this image.',
            response: {
              id: 'resp-1',
              timestamp: new Date(),
              modelId: 'x-ai/grok-4.1-fast',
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
          modelId: 'mistralai/mistral-small-3.2-24b-instruct',
        }
      },
    })

    const result = await service.generate({
      imageBuffer: Buffer.from('fake-jpeg'),
      imageMediaType: 'image/jpeg',
      mood: 'erotic',
      locale: 'es',
    })

    assert.equal(requests.length, 2)
    assert.equal(requests[1]?.modelId, 'mistralai/mistral-small-3.2-24b-instruct')
    assert.equal(result.title, 'Fiebre baja al caer la tarde')
  })

  test('throws PoemGenerationFailedException when both primary and fallback refuse', async ({
    assert,
  }) => {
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
