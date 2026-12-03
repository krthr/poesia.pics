import type User from '#models/user'

export type SetupTokenRecord = {
  userId: number
  expiresAt: number
}

export type VerifiedSetupRequest = {
  user: User
  token: string
  remainingSeconds: number
}
