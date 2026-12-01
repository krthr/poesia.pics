<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import LocaleSwitcher from '~/components/locale_switcher.vue'
import LucideIcon from '~/components/lucide_icon.vue'
import MoodFieldCanvas from '~/components/mood_field_canvas.vue'
import PoesiaHead from '~/components/poesia_head.vue'
import { useI18n } from '~/composables/use_i18n'
import { usePoemDraft } from '~/composables/use_poem_draft'
import { getClampedPhotoRatio } from '~/utils/photo_frame'
import { DEFAULT_SAMPLE_PHOTO, MOODS_BY_ID } from '#shared/moods'
import { PhotoPalette } from '#shared/photo_palette'

const LIFESPAN_MS = 24 * 60 * 60 * 1000

const props = withDefaults(
  defineProps<{
    poem?: Data.Poem | null
  }>(),
  {
    poem: null,
  }
)

const { locale, homeRoute, localePath, t } = useI18n()
const router = useRouter()
const { resetDraft } = usePoemDraft()
const fieldCanvasRef = ref<{ getCanvas: () => HTMLCanvasElement | null } | null>(null)
const nowMs = ref<number | null>(null)

const activeMood = computed(() => {
  const moodId = props.poem?.mood ?? 'nostalgic'
  return MOODS_BY_ID[moodId] ?? MOODS_BY_ID.nostalgic
})

const activeMoodLabel = computed(() => t(`moods.${activeMood.value.id}.label`))
const activePalette = computed(() => {
  if (props.poem) {
    return props.poem.palette
  }
  return PhotoPalette.default().forMood(activeMood.value.id)
})

const photoUrl = computed(() => props.poem?.photoUrl || DEFAULT_SAMPLE_PHOTO.url)
const photoWidth = computed(() => props.poem?.photoWidth ?? undefined)
const photoHeight = computed(() => props.poem?.photoHeight ?? undefined)

const photoRatioStyle = computed(() => {
  const ratio = getClampedPhotoRatio(photoWidth.value, photoHeight.value)
  if (!ratio) return undefined
  return { '--photo-ratio': String(ratio) } as Record<string, string>
})

const poemContent = computed(() => {
  if (props.poem) {
    return {
      title: props.poem.title,
      stanzas: props.poem.stanzas,
      locale: props.poem.locale,
    }
  }
  return {
    title: t(`moods.${activeMood.value.id}.poem.title`),
    stanzas: t(`moods.${activeMood.value.id}.poem.body`).split('\n\n'),
    locale: locale.value,
  }
})

const displaySlug = computed(() => props.poem?.slug ?? 'k3v9')
const poemPath = computed(() => localePath({ name: 'p-id', params: { id: displaySlug.value } }))
const poemDisplayUrl = computed(() => `poesia.pics${poemPath.value}`)
const pageTitle = computed(() => `${poemContent.value.title} — poesia.pics`)

const fieldInkClass = computed(() =>
  activePalette.value.inkTone === 'dark' ? 'is-dark-ink' : 'is-light-ink'
)

const formattedDates = computed(() => {
  if (!props.poem) {
    return {
      desktopWritten: t('poem.writtenDesktop', {
        day: 30,
        month: t('poem.sampleMonthLong'),
        year: 2026,
        time: '18:42',
      }),
      mobileWritten: t('poem.writtenMobile', {
        day: 30,
        month: t('poem.sampleMonthShort'),
        time: '18:42',
      }),
      countdown: t('poem.countdown', { hours: 23, minutes: 41 }),
      expiresDetail: t('poem.expiresDetail', { time: '18:42', count: 2 }),
      remainingRatio: 0.9868,
    }
  }

  let desktopWritten = props.poem.createdAt.formattedDesktop
  let mobileWritten = props.poem.createdAt.formattedMobile
  let expiresDetail = props.poem.expiresAt.formattedDetail
  let countdown = props.poem.expiresAt.countdown
  let remainingRatio = props.poem.expiresAt.remainingRatio

  if (nowMs.value === null) {
    return {
      desktopWritten,
      mobileWritten,
      countdown,
      expiresDetail,
      remainingRatio,
    }
  }

  const intlLocale = locale.value === 'es' ? 'es' : 'en-GB'
  const createdDate = props.poem.createdAt.raw ? new Date(props.poem.createdAt.raw) : null
  if (createdDate && !Number.isNaN(createdDate.getTime())) {
    // flow-allow transformers.md: Browser local timezone is only known on the client after mount; SSR renders PoemTransformer formatted strings
    const monthLong = new Intl.DateTimeFormat(intlLocale, { month: 'long' }).format(createdDate)
    // flow-allow transformers.md: Browser local timezone is only known on the client after mount; SSR renders PoemTransformer formatted strings
    const monthShort = new Intl.DateTimeFormat(intlLocale, { month: 'short' })
      .format(createdDate)
      .replace(/\.$/, '')
    // flow-allow transformers.md: Browser local timezone is only known on the client after mount; SSR renders PoemTransformer formatted strings
    const timeStr = new Intl.DateTimeFormat(intlLocale, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(createdDate)

    desktopWritten = t('poem.writtenDesktop', {
      day: createdDate.getDate(),
      month: monthLong,
      year: createdDate.getFullYear(),
      time: timeStr,
    })
    mobileWritten = t('poem.writtenMobile', {
      day: createdDate.getDate(),
      month: monthShort,
      time: timeStr,
    })
  }

  const expiresDate = props.poem.expiresAt.raw ? new Date(props.poem.expiresAt.raw) : null
  if (expiresDate && !Number.isNaN(expiresDate.getTime())) {
    // flow-allow transformers.md: Browser local timezone is only known on the client after mount; SSR renders PoemTransformer formatted strings
    const expiresTimeStr = new Intl.DateTimeFormat(intlLocale, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(expiresDate)

    expiresDetail = t('poem.expiresDetail', {
      time: expiresTimeStr,
      count: expiresDate.getHours() === 1 ? 1 : 2,
    })

    const remainingMs = Math.max(0, expiresDate.getTime() - nowMs.value)
    const totalMinutes = Math.floor(remainingMs / 60_000)
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    countdown = t('poem.countdown', { hours, minutes })
    remainingRatio = Math.max(0, Math.min(1, remainingMs / LIFESPAN_MS))
  }

  return {
    desktopWritten,
    mobileWritten,
    countdown,
    expiresDetail,
    remainingRatio,
  }
})

const copiedText = ref(false)
const copiedLink = ref(false)
const savingImage = ref(false)

let textTimer: ReturnType<typeof setTimeout> | null = null
let linkTimer: ReturnType<typeof setTimeout> | null = null
let countdownInterval: ReturnType<typeof setInterval> | null = null

// The desktop footer keeps the countdown and the actions on one row. When the link button's
// full label ("Copy link · poesia.pics/p/…") would push the actions onto a second row, it
// falls back to the short label instead.
const footerRef = ref<HTMLElement | null>(null)
const lifespanTitleRef = ref<HTMLElement | null>(null)
const actionsRef = ref<HTMLElement | null>(null)
const fullLinkLabelRef = ref<HTMLElement | null>(null)
const shortLinkLabelRef = ref<HTMLElement | null>(null)
const compactLinkLabel = ref(false)
let footerObserver: ResizeObserver | null = null

function updateLinkLabelFit() {
  const footer = footerRef.value
  const title = lifespanTitleRef.value
  const actions = actionsRef.value
  const full = fullLinkLabelRef.value
  const short = shortLinkLabelRef.value
  if (!footer || !title || !actions || !full || !short) return

  const fullWidth = full.getBoundingClientRect().width
  // Zero width means the desktop label is not rendered (mobile layout has its own label)
  if (fullWidth === 0) return

  const shownWidth = (compactLinkLabel.value ? short : full).getBoundingClientRect().width
  const actionsWidth = actions.getBoundingClientRect().width - shownWidth + fullWidth
  const gap = Number.parseFloat(getComputedStyle(footer).columnGap) || 0
  // The countdown block can shrink to its title and no further
  const lifespanMin = title.getBoundingClientRect().width

  compactLinkLabel.value = lifespanMin + gap + actionsWidth > footer.clientWidth + 0.5
}

async function writeClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy textarea copy
    }
  }

  if (typeof document === 'undefined') return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

async function copyPoemText() {
  const fullText = `${poemContent.value.title}\n\n${poemContent.value.stanzas.join('\n\n')}\n\n— ${poemDisplayUrl.value}`
  if (!(await writeClipboard(fullText))) return
  copiedText.value = true
  if (textTimer) clearTimeout(textTimer)
  textTimer = setTimeout(() => {
    copiedText.value = false
  }, 2000)
}

async function copyPoemLink() {
  const url =
    typeof window !== 'undefined'
      ? `${window.location.origin}${poemPath.value}`
      : `https://${poemDisplayUrl.value}`
  if (!(await writeClipboard(url))) return
  copiedLink.value = true
  if (linkTimer) clearTimeout(linkTimer)
  linkTimer = setTimeout(() => {
    copiedLink.value = false
  }, 2000)
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    if (!src.startsWith('blob:') && !src.startsWith('data:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const srcRatio = srcW / srcH
  const dstRatio = dw / dh
  let sx = 0
  let sy = 0
  let sw = srcW
  let sh = srcH
  if (srcRatio > dstRatio) {
    sw = srcH * dstRatio
    sx = (srcW - sw) / 2
  } else {
    sh = srcW / dstRatio
    sy = (srcH - sh) / 2
  }
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh)
}

function fitWithinBox(srcW: number, srcH: number, maxW: number, maxH: number) {
  const rawRatio = srcW / srcH
  const clampedRatio = Math.max(0.45, Math.min(2.2, rawRatio))
  let width = maxW
  let height = width / clampedRatio
  if (height > maxH) {
    height = maxH
    width = height * clampedRatio
  }
  return { width: Math.round(width), height: Math.round(height) }
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/)
  let line = ''
  let y = startY

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (line && ctx.measureText(candidate).width > maxWidth) {
      ctx.fillText(line, x, y)
      y += lineHeight
      line = word
    } else {
      line = candidate
    }
  }

  if (line) {
    ctx.fillText(line, x, y)
    y += lineHeight
  }

  return y
}

async function saveAsImage() {
  if (savingImage.value || typeof document === 'undefined') return
  savingImage.value = true

  try {
    const width = 1440
    const height = 900
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Right white surface
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, width, height)

    // Left mood field panel (aspect-cropped so mobile landscape canvas never stretches)
    const fieldW = 480
    const liveShaderCanvas = fieldCanvasRef.value?.getCanvas()
    if (liveShaderCanvas && liveShaderCanvas.width > 0 && liveShaderCanvas.height > 0) {
      drawCover(
        ctx,
        liveShaderCanvas,
        liveShaderCanvas.width,
        liveShaderCanvas.height,
        0,
        0,
        fieldW,
        height
      )
    } else {
      const grad = ctx.createLinearGradient(0, 0, fieldW, height)
      grad.addColorStop(0, activePalette.value.colorA)
      grad.addColorStop(0.55, activePalette.value.colorB)
      grad.addColorStop(1, activePalette.value.colorC)
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, fieldW, height)
    }

    const fieldInk = activePalette.value.inkTone === 'dark' ? '#141414' : '#FFFFFF'
    const fieldSecondaryInk = activePalette.value.inkTone === 'dark' ? '#4A5560' : '#FFFFFF'
    ctx.fillStyle = fieldInk
    ctx.font = 'italic 500 28px "EB Garamond", Georgia, serif'
    ctx.fillText('poesia.pics', 48, 66)

    // White print frame preserving natural photo aspect ratio
    const img = await loadImage(photoUrl.value)
    const framePad = 12
    const maxPhotoW = 360
    const maxPhotoH = 440
    const fitted = img
      ? fitWithinBox(
          img.naturalWidth || img.width || 300,
          img.naturalHeight || img.height || 375,
          maxPhotoW,
          maxPhotoH
        )
      : { width: 300, height: 375 }

    const frameX = 48
    const frameY = Math.round((height - (fitted.height + framePad * 2)) / 2)
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.25)'
    ctx.shadowBlur = 40
    ctx.shadowOffsetY = 18
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(frameX, frameY, fitted.width + framePad * 2, fitted.height + framePad * 2)
    ctx.restore()

    if (img) {
      drawCover(
        ctx,
        img,
        img.naturalWidth || img.width,
        img.naturalHeight || img.height,
        frameX + framePad,
        frameY + framePad,
        fitted.width,
        fitted.height
      )
    }

    ctx.fillStyle = fieldInk
    ctx.font = 'italic 500 28px "EB Garamond", Georgia, serif'
    ctx.fillText(activeMoodLabel.value, 48, height - 66)
    ctx.fillStyle = fieldSecondaryInk
    ctx.font = '400 13px "Geist", sans-serif'
    ctx.fillText(formattedDates.value.desktopWritten, 48, height - 42)

    // Poem text column
    const textX = fieldW + 112
    const maxTextWidth = width - textX - 88
    let y = 216
    ctx.fillStyle = '#141414'
    ctx.font = '400 48px "EB Garamond", Georgia, serif'
    y = drawWrappedText(ctx, poemContent.value.title, textX, y, maxTextWidth, 54)

    y += 18
    ctx.font = '400 24px "EB Garamond", Georgia, serif'
    for (const stanza of poemContent.value.stanzas) {
      for (const line of stanza.split('\n')) {
        y = drawWrappedText(ctx, line, textX, y, maxTextWidth, 36)
      }
      y += 26
    }

    // Subtle footer signature
    ctx.fillStyle = '#8C8C8C'
    ctx.font = '400 13px "Geist", sans-serif'
    ctx.fillText(poemDisplayUrl.value, textX, height - 44)

    const link = document.createElement('a')
    link.download = `poesia-${displaySlug.value}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  } finally {
    savingImage.value = false
  }
}

function startNewPhoto() {
  resetDraft()
  router.visit({ route: homeRoute.value })
}

onMounted(() => {
  void nextTick(updateLinkLabelFit)
  if (typeof ResizeObserver !== 'undefined') {
    footerObserver = new ResizeObserver(updateLinkLabelFit)
    for (const el of [
      footerRef,
      lifespanTitleRef,
      actionsRef,
      fullLinkLabelRef,
      shortLinkLabelRef,
    ]) {
      if (el.value) footerObserver.observe(el.value)
    }
  }
  void document.fonts?.ready.then(updateLinkLabelFit)

  if (!props.poem) return
  nowMs.value = Date.now()
  countdownInterval = setInterval(() => {
    nowMs.value = Date.now()
  }, 30_000)
})

onBeforeUnmount(() => {
  if (textTimer) clearTimeout(textTimer)
  if (linkTimer) clearTimeout(linkTimer)
  if (countdownInterval) clearInterval(countdownInterval)
  footerObserver?.disconnect()
})
</script>

<template>
  <PoesiaHead :title="pageTitle" />

  <div class="poem-page">
    <!-- Left (Desktop) / Top (Mobile) Mood Field -->
    <aside class="poem-field" :class="fieldInkClass" :aria-label="t('poem.fieldAria')">
      <MoodFieldCanvas
        ref="fieldCanvasRef"
        :color-a="activePalette.colorA"
        :color-b="activePalette.colorB"
        :color-c="activePalette.colorC"
        :scale="activeMood.textureScale"
        :seed="activePalette.seed"
        :grain="activeMood.textureGrain"
        :speed="activeMood.textureSpeed"
        :texture-mode="activeMood.textureMode"
      />

      <!-- Top Bar -->
      <header class="poem-field-top">
        <Link :route="homeRoute" class="wordmark">poesia.pics</Link>
        <div class="mobile-field-actions mobile-only">
          <LocaleSwitcher tone="field" />
          <button type="button" class="mobile-new-photo" @click="startNewPhoto">
            <LucideIcon name="image-plus" :size="16" :stroke-width="1.8" />
            <span>{{ t('poem.newPhotoMobile') }}</span>
          </button>
        </div>
      </header>

      <!-- Desktop Photo Print -->
      <div
        class="poem-photo-print desktop-only"
        :class="{ 'has-ratio': Boolean(photoRatioStyle) }"
        :style="photoRatioStyle"
      >
        <img
          :src="photoUrl"
          :width="photoWidth"
          :height="photoHeight"
          :crossorigin="
            photoUrl.startsWith('blob:') || photoUrl.startsWith('data:') ? undefined : 'anonymous'
          "
          :alt="poemContent.title"
          class="poem-photo"
        />
      </div>

      <!-- Desktop Meta -->
      <div class="poem-meta desktop-only">
        <p class="meta-mood">{{ activeMoodLabel }}</p>
        <p class="meta-date">{{ formattedDates.desktopWritten }}</p>
      </div>

      <!-- Mobile Photo + Meta Row -->
      <div class="mobile-photo-row mobile-only">
        <div
          class="mobile-photo-print"
          :class="{ 'has-ratio': Boolean(photoRatioStyle) }"
          :style="photoRatioStyle"
        >
          <img
            :src="photoUrl"
            :width="photoWidth"
            :height="photoHeight"
            :crossorigin="
              photoUrl.startsWith('blob:') || photoUrl.startsWith('data:') ? undefined : 'anonymous'
            "
            :alt="poemContent.title"
            class="mobile-poem-photo"
          />
        </div>
        <div class="mobile-poem-meta">
          <p class="meta-mood">{{ activeMoodLabel }}</p>
          <p class="meta-date">{{ formattedDates.mobileWritten }}</p>
        </div>
      </div>
    </aside>

    <!-- Right (Desktop) / Bottom (Mobile) Poem Column -->
    <main class="poem-column">
      <div class="poem-top-bar desktop-only">
        <LocaleSwitcher tone="surface" />
        <button type="button" class="new-photo-link" @click="startNewPhoto">
          <LucideIcon name="image-plus" :size="16" :stroke-width="1.8" />
          <span>{{ t('poem.newPhotoDesktop') }}</span>
        </button>
      </div>

      <article class="poem-text" :lang="poemContent.locale">
        <h1 class="poem-title">{{ poemContent.title }}</h1>
        <p v-for="(stanza, idx) in poemContent.stanzas" :key="idx" class="poem-stanza">
          {{ stanza }}
        </p>
      </article>

      <footer ref="footerRef" class="poem-footer" :class="{ 'is-compact': compactLinkLabel }">
        <div class="lifespan">
          <div class="lifespan-head">
            <p ref="lifespanTitleRef" class="lifespan-title">{{ formattedDates.countdown }}</p>
            <span class="lifespan-mobile-detail mobile-only">
              {{ t('poem.cantBeRewrittenMobile') }}
            </span>
          </div>

          <div
            class="lifespan-track"
            role="progressbar"
            :aria-label="t('poem.progressAria')"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(formattedDates.remainingRatio * 100)"
          >
            <div
              class="lifespan-fill"
              :style="{ width: `${formattedDates.remainingRatio * 100}%` }"
            >
              <MoodFieldCanvas
                :color-a="activePalette.lifespanColorA"
                :color-b="activePalette.lifespanColorB"
                :color-c="activePalette.lifespanColorC"
                :scale="6"
                :seed="activePalette.seed"
                :grain="activeMood.textureGrain"
                :speed="activeMood.textureSpeed"
              />
            </div>
          </div>

          <p class="lifespan-detail desktop-only">
            {{ formattedDates.expiresDetail }}
          </p>
        </div>

        <div ref="actionsRef" class="poem-actions">
          <div class="action-links">
            <button type="button" class="action-link" @click="copyPoemText">
              <LucideIcon :name="copiedText ? 'check' : 'copy'" :size="16" :stroke-width="1.75" />
              <span class="desktop-only">{{
                copiedText ? t('poem.copied') : t('poem.copyText')
              }}</span>
              <span class="mobile-only">{{
                copiedText ? t('poem.copied') : t('poem.copyTextMobile')
              }}</span>
            </button>

            <button type="button" class="action-link" :disabled="savingImage" @click="saveAsImage">
              <LucideIcon name="download" :size="16" :stroke-width="1.75" />
              <span class="desktop-only">{{
                savingImage ? t('poem.saving') : t('poem.saveImage')
              }}</span>
              <span class="mobile-only">{{
                savingImage ? t('poem.saving') : t('poem.saveImageMobile')
              }}</span>
            </button>
          </div>

          <button type="button" class="copy-link-btn" @click="copyPoemLink">
            <LucideIcon :name="copiedLink ? 'check' : 'link'" :size="16" :stroke-width="1.8" />
            <span class="desktop-only copy-link-label">
              <span ref="fullLinkLabelRef" class="copy-link-full">
                {{
                  copiedLink ? t('poem.linkCopied') : t('poem.copyLink', { url: poemDisplayUrl })
                }}
              </span>
              <span ref="shortLinkLabelRef" class="copy-link-short">
                {{ copiedLink ? t('poem.linkCopied') : t('poem.copyLinkMobile') }}
              </span>
            </span>
            <span class="mobile-only">
              {{ copiedLink ? t('poem.copied') : t('poem.copyLinkMobile') }}
            </span>
          </button>
        </div>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.poem-page {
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
.poem-field {
  position: relative;
  width: 33.333%;
  flex-shrink: 0;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-start;
  padding: calc(36 * var(--u)) calc(48 * var(--u));
  overflow: hidden;
}

.poem-field > *:not(.mood-field-canvas-wrap) {
  position: relative;
  z-index: 1;
}

.poem-field.is-light-ink {
  color: #ffffff;
}

.poem-field.is-dark-ink {
  color: var(--ink);
}

.poem-field.is-light-ink .wordmark,
.poem-field.is-light-ink .mobile-field-actions,
.poem-field.is-light-ink .meta-mood,
.poem-field.is-light-ink .meta-date {
  text-shadow: 0 1px 12px rgba(0, 0, 0, 0.16);
}

.poem-field.is-dark-ink .meta-date {
  color: #4a5560;
}

.poem-field-top {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.wordmark {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: calc(28 * var(--u));
  line-height: 1;
  color: inherit;
}

.poem-photo-print {
  width: fit-content;
  max-width: min(100%, calc(340 * var(--u) + 24 * var(--ui)));
  background: #ffffff;
  padding: calc(12 * var(--ui));
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.25);
}

.poem-photo-print.has-ratio {
  width: min(
    100%,
    calc(340 * var(--u) + 24 * var(--ui)),
    calc(440 * var(--u) * var(--photo-ratio) + 24 * var(--ui))
  );
}

.poem-photo {
  display: block;
  width: auto;
  height: auto;
  max-width: min(100%, calc(340 * var(--u)));
  max-height: calc(440 * var(--u));
  background: #f2f2f2;
}

.poem-photo-print.has-ratio .poem-photo {
  width: 100%;
  aspect-ratio: var(--photo-ratio);
  height: auto;
  max-width: none;
  max-height: none;
  object-fit: cover;
}

.poem-meta {
  display: flex;
  flex-direction: column;
  gap: calc(4 * var(--ui-grow));
}

.meta-mood {
  margin: 0;
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: calc(28 * var(--u));
  line-height: 1.05;
  color: inherit;
}

.meta-date {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  line-height: 1.35;
  color: inherit;
}

/* ===========================
   RIGHT POEM COLUMN (DESKTOP)
   =========================== */
.poem-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: calc(36 * var(--u)) calc(88 * var(--u)) calc(44 * var(--u)) calc(112 * var(--u));
  gap: calc(32 * var(--u));
}

.poem-top-bar {
  width: 100%;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: calc(28 * var(--u));
}

.new-photo-link {
  display: inline-flex;
  align-items: center;
  gap: calc(8 * var(--ui-grow));
  font-family: var(--font-sans);
  font-size: calc(14 * var(--ui));
  font-weight: 500;
  color: var(--ink);
  transition: opacity 150ms ease;
}

.new-photo-link:hover {
  opacity: 0.65;
}

.poem-text {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: calc(28 * var(--u));
}

.poem-title {
  max-width: calc(560 * var(--u));
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(48 * var(--u));
  line-height: 1.08;
  color: var(--ink);
  letter-spacing: -0.01em;
}

.poem-stanza {
  max-width: calc(560 * var(--u));
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(24 * var(--u));
  line-height: 1.48;
  color: var(--ink);
  white-space: pre-line;
}

/* Footer */
.poem-footer {
  width: 100%;
  padding-top: calc(22 * var(--ui));
  border-top: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 24px 32px;
  flex-wrap: wrap;
}

.lifespan {
  flex: 1 1 0;
  max-width: calc(380 * var(--ui));
  /* Never narrower than the countdown title, which stays on one line */
  min-width: min-content;
  display: flex;
  flex-direction: column;
  gap: calc(10 * var(--ui-grow));
}

.lifespan-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 2px 12px;
}

.lifespan-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(23 * var(--u));
  line-height: 1.1;
  color: var(--ink);
  white-space: nowrap;
}

.lifespan-track {
  position: relative;
  width: 100%;
  height: 4px;
  background: var(--border);
  overflow: hidden;
}

.lifespan-fill {
  position: relative;
  height: 100%;
  overflow: hidden;
}

.lifespan-detail {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  line-height: 1.35;
  color: var(--ink-soft);
}

.poem-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: calc(24 * var(--u));
}

.action-links {
  display: flex;
  align-items: center;
  gap: calc(24 * var(--u));
}

.action-link {
  display: inline-flex;
  align-items: center;
  gap: calc(8 * var(--ui-grow));
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  font-weight: 400;
  color: var(--ink);
  white-space: nowrap;
  transition: opacity 150ms ease;
}

.action-link:hover {
  opacity: 0.65;
}

.copy-link-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: calc(10 * var(--ui-grow));
  padding: calc(14 * var(--ui)) calc(22 * var(--ui));
  border-radius: 4px;
  background: var(--ink);
  color: #ffffff;
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.copy-link-label {
  position: relative;
  display: inline-flex;
  /* Clips the hidden measuring label so it cannot widen the page */
  overflow: hidden;
}

/* Both labels stay laid out so the fit check can measure them; only one is shown */
.copy-link-short,
.poem-footer.is-compact .copy-link-full {
  position: absolute;
  top: 0;
  left: 0;
  visibility: hidden;
  pointer-events: none;
}

.poem-footer.is-compact .copy-link-short {
  position: static;
  visibility: visible;
  pointer-events: auto;
}

.copy-link-btn:hover {
  opacity: 0.88;
}

.copy-link-btn:active {
  transform: translateY(1px);
}

/* ===========================
   WIDE / SHORT WINDOWS (> 1280px)
   When height, not width, limits the scale (ultrawide monitors, short windows),
   the poem and its footer share one centred column instead of stretching edge to edge.
   Never narrower than 1000px, so the footer keeps its full link label.
   =========================== */
@media (min-width: 1281px) {
  .poem-text,
  .poem-footer {
    max-width: max(calc(760 * var(--u)), 1000px);
    align-self: center;
  }
}

/* ===========================
   COMPACT DESKTOP (960–1280px)
   =========================== */
@media (max-width: 1280px) and (min-width: 960px) {
  .poem-field {
    padding: 32px 32px;
  }

  .poem-column {
    padding: 32px 48px 36px 56px;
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

  .mobile-photo-row.mobile-only {
    display: flex !important;
  }

  .poem-page {
    flex-direction: column;
    min-height: 100dvh;
  }

  .poem-field {
    width: 100%;
    min-height: 0;
    height: 236px;
    padding: 20px 24px;
    align-items: stretch;
  }

  .wordmark {
    font-size: 23px;
  }

  .mobile-field-actions {
    align-items: center;
    gap: 14px;
    color: inherit;
  }

  .mobile-new-photo {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-sans);
    font-size: 14px;
    font-weight: 500;
    color: inherit;
  }

  .mobile-photo-row {
    width: 100%;
    align-items: flex-end;
    gap: 16px;
  }

  .mobile-photo-print {
    background: #ffffff;
    padding: 6px;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.25);
    flex-shrink: 0;
  }

  .mobile-photo-print.has-ratio {
    width: min(144px, calc(125px * var(--photo-ratio) + 12px));
  }

  .mobile-poem-photo {
    display: block;
    width: auto;
    height: auto;
    max-width: 132px;
    max-height: 125px;
    background: #f2f2f2;
  }

  .mobile-photo-print.has-ratio .mobile-poem-photo {
    width: 100%;
    aspect-ratio: var(--photo-ratio);
    height: auto;
    max-width: none;
    max-height: none;
    object-fit: cover;
  }

  .mobile-poem-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .meta-mood {
    font-size: 26px;
  }

  .meta-date {
    font-size: 13px;
  }

  .poem-column {
    flex: 1;
    padding: 26px 24px 24px 24px;
    gap: 28px;
  }

  .poem-text {
    gap: 18px;
  }

  .poem-title,
  .poem-stanza {
    max-width: none;
  }

  .poem-title {
    font-size: 34px;
    line-height: 1.08;
  }

  .poem-stanza {
    font-size: 18px;
    line-height: 1.48;
  }

  .poem-footer {
    border-top: 0;
    padding-top: 0;
    flex-direction: column;
    align-items: stretch;
    gap: 16px;
  }

  .lifespan {
    flex: none;
    max-width: none;
    min-width: 0;
    gap: 8px;
  }

  .lifespan-head {
    gap: 2px 12px;
  }

  .lifespan-title {
    font-size: 20px;
  }

  .lifespan-mobile-detail {
    font-family: var(--font-sans);
    font-size: 13px;
    color: var(--ink-soft);
    white-space: nowrap;
  }

  /* The link button fills the row; on phones too narrow for all three actions
     the two text actions drop to a centred second row instead of overflowing */
  .poem-actions {
    width: 100%;
    flex-wrap: wrap;
    justify-content: center;
    gap: 14px 18px;
  }

  .copy-link-btn {
    order: 1;
    flex: 1 1 auto;
    padding: 15px 14px;
    font-size: 15px;
    gap: 8px;
  }

  .action-links {
    order: 2;
    flex: 0 0 auto;
    gap: 18px;
  }

  .action-link {
    gap: 6px;
    font-size: 15px;
  }
}
</style>
