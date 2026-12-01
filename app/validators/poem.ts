import vine from '@vinejs/vine'
import { MOOD_IDS } from '#shared/moods'

export const createPoemValidator = vine.create({
  photo: vine.file({
    size: '20mb',
    extnames: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'heif'],
  }),
  mood: vine.enum(MOOD_IDS),
})
