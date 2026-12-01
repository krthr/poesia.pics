import { ref, type Ref } from 'vue'
import type { MoodId } from '#shared/moods'
import { DEFAULT_PHOTO_PALETTE, type PhotoPalette } from '#shared/photo_palette'
import { extractPaletteFromImageUrl } from '~/utils/photo_palette_browser'

export interface PoemDraftState {
  photoFile: File | null
  photoUrl: string | null
  photoFileName: string | null
  photoWidth: number | null
  photoHeight: number | null
  previewFailed: boolean
  isObjectUrl: boolean
  photoPalette: PhotoPalette
  paletteReady: boolean
  moodId: MoodId
}

function createInitialDraft(): PoemDraftState {
  return {
    photoFile: null,
    photoUrl: null,
    photoFileName: null,
    photoWidth: null,
    photoHeight: null,
    previewFailed: false,
    isObjectUrl: false,
    photoPalette: { ...DEFAULT_PHOTO_PALETTE },
    paletteReady: false,
    moodId: 'nostalgic',
  }
}

let clientDraftRef: Ref<PoemDraftState> | null = null

function getDraftRef(): Ref<PoemDraftState> {
  if (typeof window === 'undefined') {
    return ref<PoemDraftState>(createInitialDraft())
  }
  if (!clientDraftRef) {
    clientDraftRef = ref<PoemDraftState>(createInitialDraft())
  }
  return clientDraftRef
}

export function usePoemDraft() {
  const draft = getDraftRef()

  async function refreshPalette(url: string) {
    const extracted = await extractPaletteFromImageUrl(url)
    if (draft.value.photoUrl === url) {
      draft.value.photoPalette = extracted
      draft.value.paletteReady = true
    }
  }

  function setPhotoFile(file: File) {
    if (draft.value.isObjectUrl && draft.value.photoUrl) {
      URL.revokeObjectURL(draft.value.photoUrl)
    }
    const url = URL.createObjectURL(file)
    draft.value.photoFile = file
    draft.value.photoUrl = url
    draft.value.photoFileName = file.name
    draft.value.photoWidth = null
    draft.value.photoHeight = null
    draft.value.previewFailed = false
    draft.value.isObjectUrl = true
    draft.value.paletteReady = false
    void refreshPalette(url)
  }

  function setPhotoDimensions(width: number, height: number) {
    draft.value.photoWidth = width
    draft.value.photoHeight = height
    draft.value.previewFailed = false
  }

  function markPreviewFailed() {
    draft.value.previewFailed = true
  }

  function setMood(moodId: MoodId) {
    draft.value.moodId = moodId
  }

  function resetDraft() {
    if (draft.value.isObjectUrl && draft.value.photoUrl) {
      URL.revokeObjectURL(draft.value.photoUrl)
    }
    draft.value = createInitialDraft()
  }

  return {
    draft,
    setPhotoFile,
    setPhotoDimensions,
    markPreviewFailed,
    setMood,
    resetDraft,
  }
}
