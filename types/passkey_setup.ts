import type User from '#models/user'

export type SetupTokenRecord = {
  userId: number
  expiresAt: number
}

export type VerifiedSetupToken = {
  user: User
  token: string
  remainingSeconds: number
}
