/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string.optional(),

  // Session
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),

  // Database
  DB_DATABASE: Env.schema.string(),

  /*
  |----------------------------------------------------------
  | Variables for configuring the limiter package
  |----------------------------------------------------------
  */
  LIMITER_STORE: Env.schema.enum(['database', 'memory'] as const),

  /*
  |----------------------------------------------------------
  | Variables for configuring the drive package
  |----------------------------------------------------------
  */
  DRIVE_DISK: Env.schema.enum.optional(['fs'] as const),
  DRIVE_LOCATION: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring @adonisjs/queue
  |----------------------------------------------------------
  */
  QUEUE_DRIVER: Env.schema.enum(['redis', 'database', 'sync'] as const),

  /*
  |----------------------------------------------------------
  | Variables for OpenRouter AI poem generation
  |----------------------------------------------------------
  */
  OPENROUTER_API_KEY: Env.schema.secret.optional(),
  OPENROUTER_MODEL: Env.schema.string.optional(),
  OPENROUTER_FALLBACK_MODELS: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for WebAuthn passkeys (@adonisplus/persona)
  |----------------------------------------------------------
  */
  PASSKEY_RP_NAME: Env.schema.string.optional(),
  PASSKEY_RP_ID: Env.schema.string.optional(),
  PASSKEY_ORIGINS: Env.schema.string.optional(),
})
