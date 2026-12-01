import { generateText, NoObjectGeneratedError, Output } from 'ai'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { z } from 'zod'
import PoemGenerationFailedException from '#exceptions/poem_generation_failed_exception'
import env from '#start/env'
import { SITE_BASE_URL } from '#shared/locale'
import type { LocaleCode } from '#types/locale'
import type { MoodId } from '#types/moods'
import type {
  GeneratedPoem,
  MoodPoeticVoice,
  PoemGenerationInput,
  PoemGenerationServiceOptions,
  PoemModelRawOutput,
  PoemModelRequest,
} from '#types/poem'

const DEFAULT_PRIMARY_MODEL = 'mistralai/mistral-large-2512'
const DEFAULT_FALLBACK_MODELS = [
  'qwen/qwen3-vl-235b-a22b-instruct',
  'mistralai/mistral-small-3.2-24b-instruct',
]
const SOFT_REFUSAL_FALLBACK_MODEL = 'mistralai/mistral-small-3.2-24b-instruct'
const IGNORED_PROVIDERS = ['alibaba', 'siliconflow', 'google-vertex', 'amazon-bedrock', 'azure']
const GENERATION_TIMEOUT_MS = 25_000

const POEM_OUTPUT_SCHEMA = z.object({
  title: z
    .string()
    .min(2)
    .max(120)
    .describe('Concise, evocative poem title (2 to 6 words, no trailing period, no quotes).'),
  stanzas: z
    .array(z.string().min(4))
    .min(1)
    .max(6)
    .describe(
      'One or more organic stanzas or short poetic prose paragraphs (use single newlines \\n for line breaks inside a stanza if writing free verse). Do not number paragraphs or stanzas.'
    ),
})

const MOOD_VOICES: Record<LocaleCode, Record<MoodId, MoodPoeticVoice>> = {
  en: {
    romantic: {
      poets: 'Ada Limón and Rainer Maria Rilke',
      register: 'luminous devotion, sensory closeness, warmth lingering past its hour',
    },
    erotic: {
      poets: 'Sappho, Sharon Olds, and Leonard Cohen',
      register:
        'sensual, restrained heat, skin and shadow, breath and low fever—literary and evocative, never crude or clinical',
    },
    sad: {
      poets: 'Elizabeth Bishop and Louise Glück',
      register: 'unsentimental precision, quiet stillness, slate-toned absence and restraint',
    },
    nostalgic: {
      poets: 'Seamus Heaney and Ted Kooser',
      register: 'memory anchored in ordinary objects, light, weather, and the weight of time',
    },
    tender: {
      poets: 'Mary Oliver and Raymond Carver',
      register: 'quiet domestic grace, small mercies, gentle attention to fragile detail',
    },
    restless: {
      poets: "Frank O'Hara and Anne Carson",
      register: 'kinetic energy, impatience, motion at the edge of the frame, sharp edges',
    },
    hopeful: {
      poets: 'Ross Gay and Mary Oliver',
      register: 'clear morning air, grounded wonder, openness without sentimentality or clichés',
    },
    wry: {
      poets: 'Wisława Szymborska and Billy Collins',
      register: 'dry understatement, deadpan irony, affectionate wit about everyday life',
    },
  },
  es: {
    romantic: {
      poets: 'Pedro Salinas y Pablo Neruda',
      register: 'devoción luminosa, cercanía sensorial, calidez que se queda un poco más',
    },
    erotic: {
      poets: 'Cristina Peri Rossi y Luis Cernuda',
      register:
        'calor contenido, piel, penumbra, respiración y deseo literario; sensual y sugerente, nunca vulgar ni clínico',
    },
    sad: {
      poets: 'Alejandra Pizarnik e Idea Vilariño',
      register: 'precisión sobria, quietud, ausencia contenida sin melodrama',
    },
    nostalgic: {
      poets: 'Antonio Machado y Jorge Luis Borges',
      register: 'memoria sostenida en objetos cotidianos, luz tardía y el peso del tiempo',
    },
    tender: {
      poets: 'Jaime Sabines e Ida Vitale',
      register: 'calidez doméstica, pequeñas misericordias, atención suave a lo frágil',
    },
    restless: {
      poets: 'Federico García Lorca y Roberto Bolaño',
      register: 'impulso cinético, impaciencia, movimiento en el borde del encuadre, aristas vivas',
    },
    hopeful: {
      poets: 'Jorge Guillén y Claribel Alegría',
      register: 'aire despejado, asombro sereno, apertura luminosa sin clichés ni cursilería',
    },
    wry: {
      poets: 'Nicanor Parra y Jaime Gil de Biedma',
      register: 'ironía seca, sobriedad burlona, ingenio lúcido ante lo cotidiano',
    },
  },
}

const REFUSAL_PATTERNS = [
  /\bi\s*(?:cannot|can't|am unable to|won't)\s*(?:fulfill|assist|help|generate|write|create|process|view)/i,
  /\bi(?:'m| am)\s*sorry,?\s*(?:but\s*)?i\s*(?:cannot|can't)/i,
  /\b(?:violates?|against)\s*(?:my|our)?\s*(?:content|safety)\s*polic/i,
  /\bno\s*puedo\s*(?:cumplir|ayudar|generar|escribir|crear|procesar)\b/i,
  /\blo\s*siento,?\s*(?:pero\s*)?no\s*puedo\b/i,
]

const REFUSAL_ERROR_PATTERNS = [
  /content[_\s-]?filter/i,
  /image[_\s-]?safety/i,
  /prohibited[_\s-]?content/i,
  /moderation/i,
  /safety\s*(?:policy|filter|block|system)/i,
  /refus(?:ed|al)/i,
]

export default class PoemGenerationService {
  #options: PoemGenerationServiceOptions

  constructor(options: PoemGenerationServiceOptions = {}) {
    this.#options = options
  }

  async generate(input: PoemGenerationInput): Promise<GeneratedPoem> {
    const apiKey = this.#options.apiKey ?? env.get('OPENROUTER_API_KEY')?.release()
    if (!this.#options.runModel && !apiKey) {
      throw new PoemGenerationFailedException('OPENROUTER_API_KEY is not configured')
    }

    const primaryModel =
      this.#options.primaryModel?.trim() ||
      env.get('OPENROUTER_MODEL')?.trim() ||
      DEFAULT_PRIMARY_MODEL
    const fallbackModels = this.#parseFallbackModels(primaryModel)
    const modelChain = [primaryModel, ...fallbackModels]

    const system = this.#buildSystemPrompt(input.mood, input.locale)
    const userPrompt = this.#buildUserPrompt(input.mood, input.locale)

    const runModel =
      this.#options.runModel ??
      ((request: PoemModelRequest) => this.#runOpenRouterModel(apiKey!, request))

    let shouldRetryWithFallback = false

    try {
      const primaryRaw = await runModel({
        modelId: primaryModel,
        fallbackModels: modelChain,
        system,
        userPrompt,
        imageBuffer: input.imageBuffer,
        imageMediaType: input.imageMediaType,
      })

      const primaryPoem = this.#normalizePoem(primaryRaw)
      if (!this.#looksLikeRefusal(primaryPoem.title, primaryPoem.body)) {
        return primaryPoem
      }

      shouldRetryWithFallback = true
    } catch (error) {
      if (this.#shouldRetryOnRefusalError(error)) {
        shouldRetryWithFallback = true
      } else if (error instanceof PoemGenerationFailedException) {
        throw error
      } else {
        throw new PoemGenerationFailedException('Poem generation request failed', { cause: error })
      }
    }

    if (!shouldRetryWithFallback) {
      throw new PoemGenerationFailedException('Poem generation request failed')
    }

    try {
      const fallbackRaw = await runModel({
        modelId: SOFT_REFUSAL_FALLBACK_MODEL,
        providerOrder: ['venice', 'deepinfra'],
        system,
        userPrompt,
        imageBuffer: input.imageBuffer,
        imageMediaType: input.imageMediaType,
      })

      const fallbackPoem = this.#normalizePoem(fallbackRaw)
      if (this.#looksLikeRefusal(fallbackPoem.title, fallbackPoem.body)) {
        throw new PoemGenerationFailedException('Model refused to generate poem for this image')
      }

      return fallbackPoem
    } catch (error) {
      if (error instanceof PoemGenerationFailedException) {
        throw error
      }
      throw new PoemGenerationFailedException('Poem generation request failed', { cause: error })
    }
  }

  async #runOpenRouterModel(
    apiKey: string,
    request: PoemModelRequest
  ): Promise<PoemModelRawOutput> {
    const openrouter = createOpenRouter({
      apiKey,
      appName: 'poesia.pics',
      appUrl: SITE_BASE_URL,
    })

    const model = openrouter.chat(request.modelId, {
      models: request.fallbackModels,
      plugins: [{ id: 'response-healing' }],
      provider: {
        order: request.providerOrder,
        allow_fallbacks: true,
        sort: request.providerOrder ? undefined : 'latency',
        data_collection: 'deny',
        ignore: IGNORED_PROVIDERS,
      },
    })

    const result = await generateText({
      model,
      output: Output.object({ schema: POEM_OUTPUT_SCHEMA }),
      system: request.system,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              image: request.imageBuffer,
              mediaType: request.imageMediaType,
            },
            {
              type: 'text',
              text: request.userPrompt,
            },
          ],
        },
      ],
      maxOutputTokens: 500,
      temperature: 0.9,
      abortSignal: AbortSignal.timeout(GENERATION_TIMEOUT_MS),
    })

    return {
      title: result.output.title,
      stanzas: result.output.stanzas,
      modelId: result.response.modelId || model.modelId,
    }
  }

  #normalizePoem(raw: PoemModelRawOutput): GeneratedPoem {
    const title = raw.title
      .trim()
      .replace(/^["«“]|["»”]$/g, '')
      .replace(/\.$/, '')
      .trim()
    const stanzas = raw.stanzas
      .map((stanza) =>
        stanza
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .join('\n')
      )
      .filter(Boolean)

    if (!title || stanzas.length === 0) {
      throw new PoemGenerationFailedException('Empty poem returned by model')
    }

    return {
      title,
      body: stanzas.join('\n\n'),
      model: raw.modelId,
    }
  }

  #parseFallbackModels(primaryModel: string): string[] {
    if (this.#options.fallbackModels) {
      return this.#options.fallbackModels.filter((model) => model && model !== primaryModel)
    }

    const raw = env.get('OPENROUTER_FALLBACK_MODELS')
    const configured = raw
      ? raw
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : DEFAULT_FALLBACK_MODELS

    return configured.filter((model) => model !== primaryModel)
  }

  #buildSystemPrompt(mood: MoodId, locale: LocaleCode): string {
    const voice = MOOD_VOICES[locale][mood]

    if (locale === 'es') {
      return [
        'Eres un poeta contemporáneo de lengua española para poesia.pics, un espacio de fotografía artística y expresión literaria adulta.',
        `Tu tono para este encuadre es "${mood}": ${voice.register}.`,
        `Inspírate únicamente en la mirada, el imaginario y la sobriedad de ${voice.poets} — nunca imites mecánicamente, nunca uses lenguaje arcaico y nunca menciones a ningún poeta.`,
        'Reglas estrictas:',
        '- Escribe íntegramente en español natural y literario, jamás como una traducción.',
        '- Prefiere el verso libre o la prosa poética. Evita la rima, la métrica fija, el ritmo marcado o el tono cantado.',
        '- No sigas un número fijo de párrafos ni de versos: deja que la forma y la extensión nazcan de la imagen, manteniendo el texto breve y contenido.',
        '- Ancla el poema en detalles visuales concretos de la fotografía (luz, texturas, objetos, posturas, clima, hora del día), pero nunca describas la foto literalmente ("en esta foto se ve...").',
        '- Evita clichés poéticos desgastados, exclamaciones grandilocuentes y moralejas.',
        '- Título breve y evocador de 2 a 6 palabras, sin punto final ni comillas.',
      ].join('\n')
    }

    return [
      'You are a contemporary English-language poet for poesia.pics, a quiet gallery for fine-art photography and adult literary expression.',
      `Your mood for this frame is "${mood}": ${voice.register}.`,
      `Draw subtly on the sensibility, imagery, and emotional restraint of ${voice.poets} — never parody them, never use archaic diction, and never mention any poet's name.`,
      'Strict craft rules:',
      '- Write entirely in natural, idiomatic literary English.',
      '- Prefer unrhymed free verse or poetic prose. Avoid rhyme, regular meter, sing-song cadence, or forced rhythm.',
      '- Do not follow a fixed number of paragraphs, stanzas, or lines: let the shape and length follow the photograph naturally, keeping the whole piece brief and unhurried.',
      '- Ground the poem in concrete visual details from the photograph (light, texture, objects, posture, weather, time of day), without literally narrating the photo ("In this image we see...").',
      '- Avoid worn-out poetic clichés, melodrama, and moralizing endings.',
      '- Give a concise, evocative title of 2 to 6 words, with no trailing period or quotation marks.',
    ].join('\n')
  }

  #buildUserPrompt(mood: MoodId, locale: LocaleCode): string {
    if (locale === 'es') {
      return `Escribe un poema en tono "${mood}" para esta fotografía.`
    }
    return `Write a "${mood}" poem for this photograph.`
  }

  #looksLikeRefusal(title: string, body: string): boolean {
    const combined = `${title}\n${body}`
    return REFUSAL_PATTERNS.some((pattern) => pattern.test(combined))
  }

  #shouldRetryOnRefusalError(error: unknown): boolean {
    if (NoObjectGeneratedError.isInstance(error)) {
      return true
    }

    if (!(error instanceof Error)) {
      return false
    }

    const message = error.message || ''
    return (
      REFUSAL_ERROR_PATTERNS.some((pattern) => pattern.test(message)) ||
      REFUSAL_PATTERNS.some((pattern) => pattern.test(message))
    )
  }
}
