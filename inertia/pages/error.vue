<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import LocaleSwitcher from '~/components/locale_switcher.vue'
import MoodFieldCanvas from '~/components/mood_field_canvas.vue'
import PoesiaHead from '~/components/poesia_head.vue'
import { useI18n } from '~/composables/use_i18n'
import DefaultLayout from '~/layouts/default.vue'
import { NEUTRAL_SHADER } from '#shared/moods'

defineOptions({ layout: DefaultLayout })

const KNOWN_STATUSES = new Set([403, 404, 410, 429, 500, 503])

const props = withDefaults(
  defineProps<{
    status?: number
    title?: string
    description?: string
  }>(),
  {
    status: 500,
    title: undefined,
    description: undefined,
  }
)

const { homeRoute, t } = useI18n()

const statusKey = computed(() => {
  if (KNOWN_STATUSES.has(props.status)) {
    return String(props.status)
  }
  return props.status >= 500 ? '500' : 'default'
})

const heading = computed(() => props.title || t(`error.statuses.${statusKey.value}.title`))
const body = computed(() => props.description || t(`error.statuses.${statusKey.value}.description`))
const pageTitle = computed(() => `${props.status} — poesia.pics`)
</script>

<template>
  <PoesiaHead
    :title="pageTitle"
    :description="body"
    robots="noindex"
    :include-canonical="false"
    :include-alternates="false"
  />

  <div class="error-page">
    <aside class="error-field">
      <MoodFieldCanvas
        :color-a="NEUTRAL_SHADER.colorA"
        :color-b="NEUTRAL_SHADER.colorB"
        :color-c="NEUTRAL_SHADER.colorC"
        :scale="NEUTRAL_SHADER.scale"
        :seed="NEUTRAL_SHADER.seed"
        :grain="NEUTRAL_SHADER.grain"
        :speed="NEUTRAL_SHADER.speed"
        :texture-mode="NEUTRAL_SHADER.textureMode"
      />

      <header class="error-field-top">
        <Link :route="homeRoute" class="wordmark">poesia.pics</Link>
        <div class="mobile-only">
          <LocaleSwitcher tone="field" />
        </div>
      </header>

      <p class="field-code" aria-hidden="true">{{ status }}</p>
    </aside>

    <main class="error-column">
      <div class="error-top-bar desktop-only">
        <LocaleSwitcher tone="surface" />
      </div>

      <section class="error-body">
        <p class="error-eyebrow">{{ t('error.eyebrow', { status }) }}</p>
        <h1 class="error-title">{{ heading }}</h1>
        <p class="error-description">{{ body }}</p>
        <div class="error-actions">
          <Link :route="homeRoute" class="back-btn">
            {{ t('error.backHome') }}
          </Link>
        </div>
      </section>

      <div class="error-spacer desktop-only" aria-hidden="true" />
    </main>
  </div>
</template>

<style scoped>
.error-page {
  display: flex;
  flex-direction: row;
  width: 100%;
  min-height: 100dvh;
  background: var(--surface);
}

.mobile-only {
  display: none !important;
}

.error-field {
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
  color: var(--ink);
}

.error-field > *:not(.mood-field-canvas-wrap) {
  position: relative;
  z-index: 1;
}

.error-field-top {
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

.field-code {
  margin: 0;
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 400;
  font-size: calc(72 * var(--u));
  line-height: 0.95;
  color: var(--ink-muted);
}

.error-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: calc(36 * var(--u)) calc(88 * var(--u)) calc(48 * var(--u)) calc(112 * var(--u));
  gap: calc(32 * var(--u));
}

.error-top-bar {
  width: 100%;
  display: flex;
  justify-content: flex-end;
  align-items: center;
}

.error-body {
  width: 100%;
  max-width: calc(520 * var(--u));
  display: flex;
  flex-direction: column;
  gap: calc(18 * var(--u));
}

.error-eyebrow {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  color: var(--ink-soft);
}

.error-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(48 * var(--u));
  line-height: 1.08;
  letter-spacing: -0.01em;
  color: var(--ink);
}

.error-description {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  line-height: 1.55;
  color: var(--ink-muted);
}

.error-actions {
  padding-top: calc(10 * var(--u));
}

.back-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: calc(14 * var(--ui)) calc(22 * var(--ui));
  border-radius: 4px;
  background: var(--ink);
  color: #ffffff;
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  font-weight: 500;
  line-height: 1.2;
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.back-btn:hover {
  opacity: 0.88;
}

.back-btn:active {
  transform: translateY(1px);
}

@media (max-width: 1280px) and (min-width: 960px) {
  .error-field {
    padding: 32px;
  }

  .error-column {
    padding: 32px 48px 36px 56px;
  }
}

@media (max-width: 959px) {
  .desktop-only {
    display: none !important;
  }

  .mobile-only {
    display: inline-flex !important;
  }

  .error-page {
    flex-direction: column;
    min-height: 100dvh;
  }

  .error-field {
    width: 100%;
    min-height: 0;
    height: 180px;
    padding: 20px 24px;
  }

  .wordmark {
    font-size: 23px;
  }

  .field-code {
    font-size: 48px;
  }

  .error-column {
    flex: 1;
    justify-content: flex-start;
    padding: 32px 24px 24px 24px;
    gap: 24px;
  }

  .error-body {
    max-width: none;
    gap: 14px;
  }

  .error-eyebrow {
    font-size: 13px;
  }

  .error-title {
    font-size: 34px;
  }

  .error-description {
    font-size: 15px;
  }

  .back-btn {
    padding: 14px 22px;
    font-size: 15px;
  }
}
</style>
