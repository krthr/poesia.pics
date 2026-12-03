import { sendSignal, startAuthentication, startRegistration } from '@simplewebauthn/browser'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import type { PasskeySignal } from '@adonisplus/persona/passkeys/types'

function isCancellation(error: unknown) {
  return error instanceof Error && error.name === 'NotAllowedError'
}

function readXsrfToken(): string | null {
  if (typeof document === 'undefined') {
    return null
  }

  const prefix = 'XSRF-TOKEN='
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))

  if (!match) {
    return null
  }

  return decodeURIComponent(match.slice(prefix.length))
}

export function isPasskeySupported(): boolean {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined'
}

export async function requestPasskeyChallenge<T>(url: string): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  const xsrfToken = readXsrfToken()
  if (xsrfToken) {
    headers['X-XSRF-TOKEN'] = xsrfToken
  }

  const response = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers,
  })

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      errors?: Array<{ message?: string }>
      message?: string
    } | null
    const message =
      body?.errors?.[0]?.message || body?.message || 'Unable to start passkey ceremony. Try again.'
    throw new Error(message)
  }

  return (await response.json()) as T
}

export async function createPasskeyResponse(optionsJSON: PublicKeyCredentialCreationOptionsJSON) {
  try {
    return await startRegistration({ optionsJSON })
  } catch (error) {
    if (isCancellation(error)) {
      return null
    }
    throw error
  }
}

export async function createLoginResponse(optionsJSON: PublicKeyCredentialRequestOptionsJSON) {
  try {
    return await startAuthentication({ optionsJSON })
  } catch (error) {
    if (isCancellation(error)) {
      return null
    }
    throw error
  }
}

export function sendPasskeySignals(signals: PasskeySignal[]) {
  for (const signal of signals) {
    sendSignal(signal).catch(() => {})
  }
}
