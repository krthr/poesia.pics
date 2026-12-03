<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import LocaleSwitcher from '~/components/locale_switcher.vue'
import LucideIcon from '~/components/lucide_icon.vue'
import MoodFieldCanvas from '~/components/mood_field_canvas.vue'
import MoodSwatch from '~/components/mood_swatch.vue'
import PoesiaHead from '~/components/poesia_head.vue'
import SiteCredits from '~/components/site_credits.vue'
import { useI18n } from '~/composables/use_i18n'
import { usePoemDraft } from '~/composables/use_poem_draft'
import DefaultLayout from '~/layouts/default.vue'
import { getClampedPhotoRatio } from '~/utils/photo_frame'
import { SITE_CREDITS } from '#shared/credits'
import { SITE_BASE_URL } from '#shared/locale'
import { MOODS, MOODS_BY_ID, NEUTRAL_SHADER } from '#shared/moods'
import type { MoodId } from '#types/moods'

defineOptions({ layout: DefaultLayout })

const { locale, homeRoute, aboutRoute, privacyRoute, canonicalUrl, t } = useI18n()

const homeJsonLd = computed(() => {
  const creator = {
    '@type': 'Person',
    'name': SITE_CREDITS.creatorName,
    'url': SITE_CREDITS.githubUrl,
    'sameAs': [SITE_CREDITS.instagramUrl, SITE_CREDITS.githubUrl],
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_BASE_URL}/#website`,
        'name': 'poesia.pics',
        'url': canonicalUrl.value,
        'description': t('meta.description'),
        'inLanguage': locale.value,
        'author': creator,
      },
      {
        '@type': 'WebApplication',
        '@id': `${SITE_BASE_URL}/#webapp`,
        'name': t('meta.appName'),
        'alternateName': 'poesia.pics',
        'url': canonicalUrl.value,
        'description': t('meta.description'),
        'inLanguage': locale.value,
        'applicationCategory': 'EntertainmentApplication',
        'operatingSystem': 'Any',
        'isAccessibleForFree': true,
        'author': creator,
        'codeRepository': SITE_CREDITS.repoUrl,
        'offers': {
          '@type': 'Offer',
          'price': 0,
          'priceCurrency': 'USD',
        },
      },
    ],
  }
})
const router = useRouter()
const { draft, setPhotoFile, setPhotoDimensions, markPreviewFailed, setMood, resetDraft } =
  usePoemDraft()

const isSubmitting = ref(false)
const validationErrors = ref<Record<string, string>>({})

const fileInputRef = ref<HTMLInputElement | null>(null)
const cameraInputRef = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)

const submitError = computed(
  () => validationErrors.value.photo || validationErrors.value.mood || null
)

let dragDepth = 0

const hasPhoto = computed(() => Boolean(draft.value.photoFile && draft.value.photoUrl))
const hasPhotoPalette = computed(() => hasPhoto.value && draft.value.paletteReady)
const activeMood = computed(() => MOODS_BY_ID[draft.value.moodId])
const photoPalette = computed(() => draft.value.photoPalette)
const activePalette = computed(() => photoPalette.value.forMood(activeMood.value.id))

const photoRatioStyle = computed(() => {
  const ratio = getClampedPhotoRatio(draft.value.photoWidth, draft.value.photoHeight)
  if (!ratio) return undefined
  return { '--photo-ratio': String(ratio) } as Record<string, string>
})

const fieldShader = computed(() => {
  if (!hasPhotoPalette.value) {
    return NEUTRAL_SHADER
  }
  const mood = activeMood.value
  const palette = activePalette.value
  return {
    colorA: palette.colorA,
    colorB: palette.colorB,
    colorC: palette.colorC,
    scale: mood.textureScale,
    seed: palette.seed,
    grain: mood.textureGrain,
    speed: mood.textureSpeed,
    textureMode: mood.textureMode,
  }
})

const fieldInkClass = computed(() => {
  if (!hasPhotoPalette.value) return 'is-neutral'
  return activePalette.value.inkTone === 'dark' ? 'is-dark-ink' : 'is-light-ink'
})

const moodSwatches = computed(() => {
  const basePalette = photoPalette.value
  return MOODS.map((mood) => {
    if (!hasPhotoPalette.value) {
      return {
        mood,
        colorA: mood.colorA,
        colorB: mood.colorB,
        colorC: mood.colorC,
        scale: 3,
        grain: 0.06,
      }
    }
    const modulated = basePalette.forMood(mood.id)
    return {
      mood,
      colorA: modulated.colorA,
      colorB: modulated.colorB,
      colorC: modulated.colorC,
      scale: 2.2,
      grain: 0.05,
    }
  })
})

function openFilePicker() {
  if (isSubmitting.value) return
  validationErrors.value = {}
  fileInputRef.value?.click()
}

function openCameraPicker() {
  if (isSubmitting.value) return
  validationErrors.value = {}
  cameraInputRef.value?.click()
}

function acceptFile(file: File | undefined) {
  if (!file || isSubmitting.value) return
  validationErrors.value = {}
  setPhotoFile(file)
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  acceptFile(input.files?.[0])
  input.value = ''
}

function onPhotoLoad(event: Event) {
  const img = event.target as HTMLImageElement
  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return
  }
  setPhotoDimensions(img.naturalWidth, img.naturalHeight)
}

function onPhotoError() {
  markPreviewFailed()
}

function onDragEnter(event: DragEvent) {
  if (isSubmitting.value) return
  event.preventDefault()
  dragDepth++
  isDragging.value = true
}

function onDragOver(event: DragEvent) {
  if (isSubmitting.value) return
  event.preventDefault()
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy'
  }
}

function onDragLeave(event: DragEvent) {
  if (isSubmitting.value) return
  event.preventDefault()
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) {
    isDragging.value = false
  }
}

function onDrop(event: DragEvent) {
  if (isSubmitting.value) return
  event.preventDefault()
  dragDepth = 0
  isDragging.value = false
  acceptFile(event.dataTransfer?.files?.[0])
}

function selectMood(moodId: MoodId) {
  if (!hasPhoto.value || isSubmitting.value) return
  setMood(moodId)
}

function writePoem() {
  if (!draft.value.photoFile || isSubmitting.value) return
  validationErrors.value = {}
  const storeRoute = locale.value === 'en' ? 'en.poems.store' : 'poems.store'
  router.post(
    { route: storeRoute },
    {
      photo: draft.value.photoFile,
      mood: draft.value.moodId,
    },
    {
      forceFormData: true,
      preserveScroll: true,
      onStart: () => {
        isSubmitting.value = true
      },
      onError: (errors) => {
        validationErrors.value = errors
      },
      onSuccess: (nextPage) => {
        if (nextPage.flash?.error) {
          return
        }
        resetDraft()
      },
      onFinish: () => {
        isSubmitting.value = false
      },
    }
  )
}
</script>

<template>
  <PoesiaHead :title="t('meta.homeTitle')" :json-ld="homeJsonLd" />

  <div class="home-page">
    <input
      ref="fileInputRef"
      type="file"
      accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/*"
      class="sr-only"
      :aria-label="t('home.fileInputAria')"
      @change="onFileChange"
    />
    <input
      ref="cameraInputRef"
      type="file"
      accept="image/*"
      capture="environment"
      class="sr-only"
      :aria-label="t('home.cameraInputAria')"
      @change="onFileChange"
    />

    <!-- Left (Desktop) / Top (Mobile) Mood Field -->
    <section
      class="mood-field"
      :class="[fieldInkClass, { 'is-dragging': isDragging, 'has-photo': hasPhoto }]"
      :aria-label="t('home.uploadAreaAria')"
      @dragenter="onDragEnter"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <MoodFieldCanvas
        :color-a="fieldShader.colorA"
        :color-b="fieldShader.colorB"
        :color-c="fieldShader.colorC"
        :scale="fieldShader.scale"
        :seed="fieldShader.seed"
        :grain="fieldShader.grain"
        :speed="fieldShader.speed"
        :texture-mode="fieldShader.textureMode"
        :animate="hasPhotoPalette"
      />

      <header class="field-top">
        <Link :route="homeRoute" class="wordmark">poesia.pics</Link>
        <span class="field-state desktop-only">
          {{ hasPhoto ? t(`moods.${activeMood.id}.fieldState`) : t('home.fieldStateEmpty') }}
        </span>
        <div class="mobile-header-actions mobile-only">
          <LocaleSwitcher tone="field" />
          <Link :route="aboutRoute" class="mobile-about">
            {{ t('home.about') }}
          </Link>
        </div>
      </header>

      <!-- Center: Drop Zone (No Photo) OR Photo Print (Photo Chosen) -->
      <div class="field-center">
        <div
          v-if="!hasPhoto"
          class="drop-zone"
          :class="{ 'is-dragging': isDragging }"
          role="button"
          tabindex="0"
          :aria-label="t('home.dropZoneAria')"
          @click="openFilePicker"
          @keydown.enter.prevent="openFilePicker"
          @keydown.space.prevent="openFilePicker"
        >
          <LucideIcon
            name="image-plus"
            class="drop-icon desktop-only"
            :size="34"
            :stroke-width="1.6"
          />
          <LucideIcon
            name="image-plus"
            class="drop-icon mobile-only"
            :size="28"
            :stroke-width="1.6"
          />

          <p class="drop-title desktop-only">
            {{ isDragging ? t('home.dropTitleDragging') : t('home.dropTitleIdle') }}
          </p>

          <button type="button" class="choose-btn" @click.stop="openFilePicker">
            {{ t('home.choosePhoto') }}
          </button>

          <button type="button" class="camera-link mobile-only" @click.stop="openCameraPicker">
            {{ t('home.takePhoto') }}
          </button>

          <p class="drop-formats desktop-only">
            {{ t('home.formatsHint') }}
          </p>
        </div>

        <div v-else class="photo-print-wrap">
          <!-- Desktop Print Card -->
          <figure
            class="photo-print desktop-only"
            :class="{ 'has-ratio': Boolean(photoRatioStyle) }"
            :style="photoRatioStyle"
          >
            <div class="photo-frame">
              <div v-if="draft.previewFailed" class="photo-fallback">
                <LucideIcon name="image-plus" :size="28" :stroke-width="1.5" />
                <span class="photo-fallback-name">{{ draft.photoFileName }}</span>
              </div>
              <img
                v-else
                :src="draft.photoUrl!"
                :alt="draft.photoFileName || t('home.selectedPhotoAlt')"
                class="chosen-photo"
                @load="onPhotoLoad"
                @error="onPhotoError"
              />
            </div>
            <figcaption class="print-caption">
              <span class="file-name" :title="draft.photoFileName || ''">
                {{ draft.photoFileName }}
              </span>
              <button
                type="button"
                class="replace-btn"
                :disabled="isSubmitting"
                @click="openFilePicker"
              >
                <LucideIcon name="image-up" :size="15" :stroke-width="1.8" />
                <span>{{ t('home.replacePhoto') }}</span>
              </button>
            </figcaption>
          </figure>

          <!-- Mobile Print Card (tap to replace) -->
          <button
            type="button"
            class="photo-print-mobile mobile-only"
            :class="{ 'has-ratio': Boolean(photoRatioStyle) }"
            :style="photoRatioStyle"
            :disabled="isSubmitting"
            :aria-label="t('home.replacePhotoMobileAria')"
            @click="openFilePicker"
          >
            <span v-if="draft.previewFailed" class="photo-fallback-mobile">
              <LucideIcon name="image-plus" :size="22" :stroke-width="1.5" />
            </span>
            <img
              v-else
              :src="draft.photoUrl!"
              :alt="draft.photoFileName || t('home.selectedPhotoAlt')"
              class="chosen-photo-mobile"
              @load="onPhotoLoad"
              @error="onPhotoError"
            />
          </button>
        </div>
      </div>

      <p class="field-hint desktop-only">
        {{ hasPhoto ? t('home.fieldHintDesktopWithPhoto') : t('home.fieldHintDesktopEmpty') }}
      </p>
      <p class="field-hint mobile-only">
        {{ hasPhoto ? t('home.fieldHintMobileWithPhoto') : t('home.fieldHintMobileEmpty') }}
      </p>
    </section>

    <!-- Right (Desktop) / Bottom (Mobile) Compose Column -->
    <main class="compose">
      <nav class="compose-nav desktop-only" :aria-label="t('home.navAria')">
        <span class="nav-note">{{ t('home.noAccount') }}</span>
        <LocaleSwitcher tone="surface" />
        <Link :route="aboutRoute" class="nav-about">
          {{ t('home.about') }}
        </Link>
        <Link :route="privacyRoute" class="nav-privacy">
          {{ t('home.privacy') }}
        </Link>
      </nav>

      <div class="compose-body">
        <div class="compose-main">
          <h1 class="home-title">{{ t('home.heroTitle') }}</h1>

          <section class="mood-question" aria-labelledby="mood-heading">
            <h2 id="mood-heading" class="question-label">
              {{ hasPhoto ? t('home.moodQuestionWithPhoto') : t('home.moodQuestionEmpty') }}
            </h2>

            <!-- Single responsive editorial mood list: [3, 2, 3] desktop, [2, 2, 2, 2] mobile -->
            <div
              class="mood-list"
              :class="{ 'is-es': locale === 'es' }"
              role="radiogroup"
              aria-labelledby="mood-heading"
              :aria-disabled="!hasPhoto"
            >
              <template v-for="(item, idx) in moodSwatches" :key="item.mood.id">
                <button
                  type="button"
                  role="radio"
                  class="mood-option"
                  :class="{
                    'is-selected': hasPhoto && draft.moodId === item.mood.id,
                    'is-disabled': !hasPhoto || isSubmitting,
                  }"
                  :disabled="!hasPhoto || isSubmitting"
                  :aria-checked="hasPhoto && draft.moodId === item.mood.id"
                  @click="selectMood(item.mood.id)"
                >
                  <MoodSwatch
                    :color-a="item.colorA"
                    :color-b="item.colorB"
                    :color-c="item.colorC"
                    :seed="item.mood.swatchSeed"
                    :scale="item.scale"
                    :grain="item.grain"
                    :texture-mode="item.mood.textureMode"
                    :selected="hasPhoto && draft.moodId === item.mood.id"
                    :muted="!hasPhoto"
                  />
                  <span class="mood-label">{{ t(`moods.${item.mood.id}.label`) }}</span>
                </button>
                <span
                  v-if="idx === 2 || idx === 4"
                  class="mood-break mood-break-desktop"
                  aria-hidden="true"
                />
                <span
                  v-if="idx === 1 || idx === 3 || idx === 5"
                  class="mood-break mood-break-mobile"
                  aria-hidden="true"
                />
              </template>
            </div>
          </section>
        </div>

        <div class="actions">
          <button
            type="button"
            class="write-btn"
            :class="{ 'is-ready': hasPhoto && !isSubmitting, 'is-submitting': isSubmitting }"
            :disabled="!hasPhoto || isSubmitting"
            :aria-busy="isSubmitting"
            @click="writePoem"
          >
            <span>{{ isSubmitting ? t('home.writingPoem') : t('home.writePoem') }}</span>
            <LucideIcon v-if="!isSubmitting" name="arrow-right" :size="18" :stroke-width="1.8" />
          </button>

          <p v-if="submitError" class="submit-error" role="alert">
            {{ submitError }}
          </p>

          <p class="write-hint desktop-only" :class="{ 'is-active': hasPhoto }">
            {{ hasPhoto ? t('home.writeHintDesktopWithPhoto') : t('home.writeHintDesktopEmpty') }}
          </p>
          <p class="write-hint mobile-only" :class="{ 'is-active': hasPhoto }">
            <template v-if="hasPhoto">
              {{ t('home.writeHintMobileWithPhotoLine1') }}<br />
              {{ t('home.writeHintMobileWithPhotoLine2') }}
            </template>
            <template v-else>
              {{ t('home.writeHintMobileEmptyLine1') }}<br />
              {{ t('home.writeHintMobileEmptyLine2') }}
            </template>
          </p>

          <Link :route="privacyRoute" class="mobile-privacy mobile-only">
            {{ t('home.privacy') }}
          </Link>
        </div>
      </div>

      <footer class="compose-footer">
        <SiteCredits />
      </footer>
    </main>
  </div>
</template>

<style scoped>
.home-page {
  display: flex;
  flex-direction: row;
  width: 100%;
  min-height: 100dvh;
  background: var(--surface);
}

.mobile-only {
  display: none !important;
}

/* ===========================
   LEFT MOOD FIELD (DESKTOP)
   =========================== */
.mood-field {
  position: relative;
  width: 44.444%;
  flex-shrink: 0;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: calc(36 * var(--u)) calc(48 * var(--u));
  overflow: hidden;
  transition: color 240ms ease;
}

.mood-field > *:not(.mood-field-canvas-wrap) {
  position: relative;
  z-index: 1;
}

.mood-field.is-neutral {
  color: var(--ink);
}

.mood-field.is-light-ink {
  color: #ffffff;
}

.mood-field.is-dark-ink {
  color: var(--ink);
}

.field-top {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.wordmark {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: calc(28 * var(--u));
  line-height: 1;
  color: inherit;
}

.field-state {
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  line-height: 1.3;
  color: var(--ink-muted);
}

.mood-field.is-light-ink .field-state,
.mood-field.is-light-ink .field-hint {
  color: #ffffff;
  text-shadow: 0 1px 10px rgba(0, 0, 0, 0.16);
}

.mood-field.is-light-ink .wordmark,
.mood-field.is-light-ink .mobile-header-actions {
  text-shadow: 0 1px 12px rgba(0, 0, 0, 0.16);
}

.mood-field.is-dark-ink .field-state,
.mood-field.is-dark-ink .field-hint {
  color: #4a5560;
}

.field-center {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: calc(20 * var(--u)) 0;
}

/* Drop Zone (No Photo) */
.drop-zone {
  width: min(100%, calc(428 * var(--u)));
  height: calc(560 * var(--u));
  background: rgba(255, 255, 255, 0.6);
  border: 1.5px dashed var(--ink);
  border-radius: 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: calc(20 * var(--u));
  padding: calc(24 * var(--u));
  cursor: pointer;
  color: var(--ink);
  transition:
    background-color 180ms ease,
    transform 180ms ease,
    border-color 180ms ease;
}

.drop-zone:hover {
  background: rgba(255, 255, 255, 0.74);
}

.drop-zone.is-dragging {
  background: rgba(255, 255, 255, 0.88);
  transform: scale(1.01);
}

.drop-icon {
  color: var(--ink);
}

.drop-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(34 * var(--u));
  line-height: 1.1;
  color: var(--ink);
  text-align: center;
}

.choose-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: calc(14 * var(--ui)) calc(22 * var(--ui));
  background: var(--ink);
  color: #ffffff;
  border-radius: 4px;
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  font-weight: 500;
  line-height: 1.2;
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.choose-btn:hover {
  opacity: 0.88;
}

.choose-btn:active {
  transform: translateY(1px);
}

.drop-formats {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  color: var(--ink-muted);
  text-align: center;
}

/* Photo Print (Photo Chosen) */
.photo-print-wrap {
  width: 100%;
  display: flex;
  justify-content: center;
}

.photo-print {
  margin: 0;
  width: fit-content;
  max-width: min(100%, calc(400 * var(--u) + 28 * var(--ui)));
  background: #ffffff;
  padding: calc(14 * var(--ui));
  display: flex;
  flex-direction: column;
  gap: calc(12 * var(--ui));
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.25);
  transition:
    transform 220ms ease,
    box-shadow 220ms ease;
}

.photo-print.has-ratio {
  width: min(
    100%,
    calc(400 * var(--u) + 28 * var(--ui)),
    calc(500 * var(--u) * var(--photo-ratio) + 28 * var(--ui))
  );
}

.mood-field.is-dragging .photo-print {
  transform: scale(0.985);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.2);
}

.photo-frame {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: transparent;
}

.photo-print.has-ratio .photo-frame {
  aspect-ratio: var(--photo-ratio);
}

.chosen-photo {
  display: block;
  width: auto;
  height: auto;
  max-width: min(100%, calc(400 * var(--u)));
  max-height: calc(500 * var(--u));
}

.photo-print.has-ratio .chosen-photo {
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  object-fit: cover;
}

.photo-fallback {
  width: calc(320 * var(--u));
  height: calc(400 * var(--u));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px;
  color: var(--ink-soft);
  text-align: center;
}

.photo-fallback-name {
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  word-break: break-word;
}

.print-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.file-name {
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  color: var(--ink-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.replace-btn {
  display: inline-flex;
  align-items: center;
  gap: calc(6 * var(--ui-grow));
  flex-shrink: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  font-weight: 500;
  color: var(--ink);
  transition: opacity 150ms ease;
}

.replace-btn:hover {
  opacity: 0.7;
}

.field-hint {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  line-height: 1.4;
  color: var(--ink-muted);
  text-align: center;
}

.field-hint.is-error {
  padding: 6px 12px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.9);
  color: #9e2a2b !important;
  text-shadow: none !important;
}

/* ===========================
   RIGHT COMPOSE COLUMN (DESKTOP)
   =========================== */
.compose {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: calc(36 * var(--u)) calc(88 * var(--u)) calc(36 * var(--u)) calc(88 * var(--u));
}

.compose-nav {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: calc(28 * var(--u));
}

.nav-note {
  font-size: calc(14 * var(--ui));
  color: var(--ink-soft);
}

.nav-about {
  font-size: calc(14 * var(--ui));
  color: var(--ink);
  transition: opacity 150ms ease;
}

.nav-about:hover {
  opacity: 0.65;
}

.nav-privacy {
  font-size: calc(14 * var(--ui));
  color: var(--ink-soft);
  transition: color 150ms ease;
}

.nav-privacy:hover {
  color: var(--ink);
}

.compose-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: calc(44 * var(--u));
}

.compose-main {
  display: flex;
  flex-direction: column;
  gap: calc(28 * var(--u));
}

.home-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(34 * var(--u));
  line-height: 1.12;
  letter-spacing: -0.01em;
  color: var(--ink);
}

.mood-question {
  display: flex;
  flex-direction: column;
  gap: calc(20 * var(--u));
}

.question-label {
  margin: 0;
  font-family: var(--font-sans);
  font-weight: 400;
  font-size: calc(15 * var(--ui));
  line-height: 1.4;
  color: var(--ink-soft);
}

.mood-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: calc(28 * var(--u));
  row-gap: 2px;
}

.mood-list.is-es {
  column-gap: calc(22 * var(--u));
}

.mood-break {
  flex-basis: 100%;
  height: 0;
}

.mood-break-mobile {
  display: none;
}

.mood-option {
  display: inline-flex;
  align-items: center;
  gap: calc(10 * var(--ui));
  color: var(--ink-faint);
  transition: color 180ms ease;
}

.mood-option.is-disabled {
  color: var(--ink-disabled);
}

.mood-option:not(.is-disabled):not(.is-selected):hover {
  color: var(--ink-muted);
}

.mood-option.is-selected {
  color: var(--ink);
}

.mood-label {
  font-family: var(--font-serif);
  font-weight: 400;
  font-style: normal;
  font-size: calc(50 * var(--u));
  line-height: 1.18;
  letter-spacing: -0.01em;
}

.mood-list.is-es .mood-label {
  font-size: calc(42 * var(--u));
}

.mood-option.is-selected .mood-label {
  font-style: italic;
}

.actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: calc(14 * var(--ui));
}

.write-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: calc(10 * var(--ui));
  padding: calc(16 * var(--ui)) calc(26 * var(--ui));
  border-radius: 4px;
  background: var(--btn-disabled);
  color: #ffffff;
  font-family: var(--font-sans);
  font-size: calc(16 * var(--ui));
  font-weight: 500;
  line-height: 1.2;
  transition:
    background-color 200ms ease,
    opacity 150ms ease,
    transform 150ms ease;
}

.write-btn.is-ready {
  background: var(--ink);
}

.write-btn.is-ready:hover {
  opacity: 0.88;
}

.write-btn.is-ready:active {
  transform: translateY(1px);
}

.write-btn.is-submitting {
  background: var(--ink);
  opacity: 0.72;
  cursor: progress;
}

.submit-error {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(14 * var(--ui));
  line-height: 1.45;
  color: #9e2a2b;
}

.write-hint {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(14 * var(--ui));
  line-height: 1.45;
  color: var(--ink-soft);
  transition: color 200ms ease;
}

.write-hint.is-active {
  color: var(--ink);
}

.compose-footer {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

/* ===========================
   WIDE / SHORT WINDOWS (> 1240px)
   When height, not width, limits the scale (ultrawide monitors, short windows),
   the compose content keeps its 1440 proportions and centres in the column.
   =========================== */
@media (min-width: 1241px) {
  .compose-body {
    width: 100%;
    max-width: calc(624 * var(--u));
    align-self: center;
  }
}

/* ===========================
   COMPACT DESKTOP (960–1240px)
   =========================== */
@media (max-width: 1240px) and (min-width: 960px) {
  .compose {
    padding: 32px 48px 40px 48px;
  }

  .mood-field {
    padding: 32px 32px;
  }
}

/* ===========================
   MOBILE (< 960px)
   =========================== */
@media (max-width: 959px) {
  .desktop-only {
    display: none !important;
  }

  .mobile-only {
    display: inline-flex !important;
  }

  .field-hint.mobile-only,
  .write-hint.mobile-only,
  .drop-error.mobile-only {
    display: block !important;
  }

  .home-page {
    flex-direction: column;
    min-height: 100dvh;
  }

  .mood-field {
    width: 100%;
    min-height: 0;
    height: 356px;
    padding: 20px 24px;
  }

  .wordmark {
    font-size: 23px;
  }

  .mobile-header-actions {
    align-items: center;
    gap: 14px;
    color: inherit;
  }

  .mobile-about {
    font-size: 14px;
    font-weight: 400;
    color: inherit;
  }

  .field-center {
    margin: 0;
  }

  .drop-zone {
    width: 100%;
    height: 236px;
    gap: 14px;
    padding: 16px;
  }

  .choose-btn {
    padding: 14px 22px;
    font-size: 16px;
  }

  .camera-link {
    font-size: 14px;
    color: var(--ink);
    text-decoration: none;
  }

  .drop-error {
    margin: 0;
    font-size: 12px;
    color: #9e2a2b;
    text-align: center;
  }

  .photo-print-mobile {
    background: #ffffff;
    padding: 8px;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.25);
    display: inline-flex !important;
  }

  .photo-print-mobile.has-ratio {
    width: min(256px, calc(210px * var(--photo-ratio) + 16px));
  }

  .chosen-photo-mobile {
    display: block;
    width: auto;
    height: auto;
    max-width: 240px;
    max-height: 210px;
  }

  .photo-print-mobile.has-ratio .chosen-photo-mobile {
    width: 100%;
    aspect-ratio: var(--photo-ratio);
    height: auto;
    max-width: none;
    max-height: none;
    object-fit: cover;
  }

  .photo-fallback-mobile {
    width: 168px;
    height: 210px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f2f2f2;
    color: var(--ink-soft);
  }

  .field-hint {
    font-size: 13px;
  }

  .compose {
    flex: 1;
    padding: 26px 24px 24px 24px;
  }

  .compose-body {
    flex: 1;
    justify-content: space-between;
    gap: 24px;
  }

  .compose-main {
    gap: 14px;
  }

  .home-title {
    font-size: 24px;
    line-height: 1.15;
  }

  .mood-question {
    gap: 14px;
  }

  .question-label {
    font-size: 14px;
  }

  .mood-list {
    column-gap: 20px;
    row-gap: 2px;
  }

  .mood-list.is-es {
    column-gap: 16px;
  }

  .mood-break-desktop {
    display: none;
  }

  .mood-break-mobile {
    display: block;
  }

  .mood-option {
    gap: 8px;
  }

  .mood-label {
    font-size: 35px;
    line-height: 1.18;
  }

  .mood-list.is-es .mood-label {
    font-size: 30px;
  }

  .actions {
    width: 100%;
    align-items: center;
    gap: 12px;
  }

  .write-btn {
    width: 100%;
    padding: 17px 20px;
    font-size: 16px;
    gap: 10px;
  }

  .write-hint {
    font-size: 13px;
    line-height: 1.45;
    text-align: center;
  }

  .mobile-privacy {
    font-size: 12px;
    line-height: 1.4;
    color: var(--ink-soft);
    transition: color 150ms ease;
  }

  .mobile-privacy:hover {
    color: var(--ink);
  }

  .compose-footer {
    justify-content: center;
    margin-top: 12px;
  }
}
</style>
