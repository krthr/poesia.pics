<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import MoodFieldCanvas from '~/components/mood_field_canvas.vue'
import { NEUTRAL_SHADER } from '#shared/moods'

defineProps<{
  title: string
  caption: string
}>()
</script>

<template>
  <Head :title="title">
    <meta head-key="robots" name="robots" content="noindex, nofollow" />
  </Head>

  <div class="auth-page">
    <aside class="auth-field">
      <MoodFieldCanvas
        :color-a="NEUTRAL_SHADER.colorA"
        :color-b="NEUTRAL_SHADER.colorB"
        :color-c="NEUTRAL_SHADER.colorC"
        :scale="NEUTRAL_SHADER.scale"
        :seed="NEUTRAL_SHADER.seed"
        :grain="NEUTRAL_SHADER.grain"
        :speed="NEUTRAL_SHADER.speed"
        :texture-mode="NEUTRAL_SHADER.textureMode"
        :animate="false"
      />

      <header class="auth-field-top">
        <Link route="home" class="wordmark">poesia.pics</Link>
      </header>

      <p class="field-caption desktop-only">{{ caption }}</p>
    </aside>

    <main class="auth-column">
      <div class="auth-card">
        <slot />
      </div>
    </main>
  </div>
</template>

<style scoped>
.auth-page {
  display: flex;
  min-height: 100dvh;
  background: var(--surface);
}

.auth-field {
  position: relative;
  width: 38%;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 36px 44px;
  overflow: hidden;
  color: var(--ink);
}

.auth-field > *:not(.mood-field-canvas-wrap) {
  position: relative;
  z-index: 1;
}

.wordmark {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: 28px;
  line-height: 1;
  color: inherit;
}

.field-caption {
  margin: 0;
  max-width: 16ch;
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 30px;
  line-height: 1.15;
  color: var(--ink-muted);
}

.auth-column {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 32px;
}

.auth-card {
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.auth-card :deep(.eyebrow) {
  margin: 0;
  font-size: 13px;
  color: var(--ink-soft);
}

.auth-card :deep(.auth-title) {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 40px;
  line-height: 1.1;
  letter-spacing: -0.01em;
  color: var(--ink);
}

.auth-card :deep(.auth-lead) {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  color: var(--ink-muted);
}

.auth-card :deep(.auth-lead strong) {
  color: var(--ink);
  font-weight: 500;
}

.auth-card :deep(.inline-alert) {
  margin: 0;
  padding: 12px 14px;
  border-radius: 4px;
  border: 1px solid rgba(153, 27, 27, 0.25);
  color: #991b1b;
  font-size: 14px;
  line-height: 1.45;
}

.auth-card :deep(.auth-actions) {
  padding-top: 4px;
}

.auth-card :deep(.primary-btn) {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 14px 20px;
  border-radius: 4px;
  background: var(--ink);
  color: #ffffff;
  font-size: 15px;
  font-weight: 500;
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.auth-card :deep(.primary-btn:hover:not(:disabled)) {
  opacity: 0.88;
}

.auth-card :deep(.primary-btn:active:not(:disabled)) {
  transform: translateY(1px);
}

.auth-card :deep(.primary-btn:disabled) {
  background: var(--btn-disabled);
  color: var(--surface);
}

.auth-card :deep(.auth-note) {
  margin-top: 12px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-soft);
}

.auth-card :deep(.auth-note p) {
  margin: 0;
}

.auth-card :deep(code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  color: var(--ink);
  background: #f5f5f5;
  padding: 2px 6px;
  border-radius: 3px;
}

.auth-card :deep(.back-link) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ink);
  font-size: 13px;
}

.auth-card :deep(.back-link:hover) {
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 860px) {
  .desktop-only {
    display: none;
  }

  .auth-page {
    flex-direction: column;
  }

  .auth-field {
    width: 100%;
    padding: 20px 24px;
  }

  .auth-column {
    align-items: flex-start;
    padding: 36px 24px;
  }

  .auth-card :deep(.auth-title) {
    font-size: 32px;
  }
}
</style>
