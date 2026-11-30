import { ref, type Ref } from 'vue'
import type { MoodId } from '#shared/moods'
import { DEFAULT_PHOTO_PALETTE, type PhotoPalette } from '#shared/photo_palette'
import { extractPaletteFromImageUrl } from '~/utils/photo_palette_browser'

export interface PoemDraftState {
  photoUrl: string | null
  photoFileName: string | null
  isObjectUrl: boolean
  photoPalette: PhotoPalette
  paletteReady: boolean
  moodId: MoodId
  poemId: string
  createdAtIso: string | null
}

function createInitialDraft(): PoemDraftState {
  return {
    photoUrl: null,
    photoFileName: null,
    isObjectUrl: false,
    photoPalette: { ...DEFAULT_PHOTO_PALETTE },
    paletteReady: false,
    moodId: 'nostalgic',
    poemId: 'k3v9',
    createdAtIso: null,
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
    draft.value.photoUrl = url
    draft.value.photoFileName = file.name
    draft.value.isObjectUrl = true
    void refreshPalette(url)
  }

  function setMood(moodId: MoodId) {
    draft.value.moodId = moodId
  }

  function finalizeDraft() {
    draft.value.poemId = 'k3v9'
    draft.value.createdAtIso = new Date().toISOString()
    return draft.value.poemId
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
    setMood,
    finalizeDraft,
    resetDraft,
  }
}
