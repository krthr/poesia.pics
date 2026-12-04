import env from '#start/env'
import type { PasskeyManagementOptions } from '@adonisplus/persona/passkeys/types'

const configuredAppUrl = env.get('APP_URL')
const host = env.get('HOST')
const port = env.get('PORT')
const normalizedHost = host === '0.0.0.0' || host === '127.0.0.1' ? 'localhost' : host

let defaultOrigin = `http://${normalizedHost}:${port}`
if (configuredAppUrl) {
  try {
    const parsed = new URL(configuredAppUrl)
    if (parsed.protocol === 'https:' && parsed.port === String(port)) {
      parsed.port = ''
    }
    defaultOrigin = parsed.origin
  } catch {
    // Keep HOST/PORT fallback when APP_URL is not a full URL
  }
}

const defaultRpId = new URL(defaultOrigin).hostname

const configuredOrigins = env
  .get('PASSKEY_ORIGINS')
  ?.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const passkeyConfig: PasskeyManagementOptions = {
  rpName: env.get('PASSKEY_RP_NAME') || 'poesia.pics',
  rpId: env.get('PASSKEY_RP_ID') || defaultRpId,
  origins: configuredOrigins && configuredOrigins.length > 0 ? configuredOrigins : [defaultOrigin],
}

export default passkeyConfig
