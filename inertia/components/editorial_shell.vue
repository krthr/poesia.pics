<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import LocaleSwitcher from '~/components/locale_switcher.vue'
import LucideIcon from '~/components/lucide_icon.vue'
import MoodFieldCanvas from '~/components/mood_field_canvas.vue'
import SiteCredits from '~/components/site_credits.vue'
import { useI18n } from '~/composables/use_i18n'
import { NEUTRAL_SHADER } from '#shared/moods'

defineProps<{
  currentPage: 'about' | 'privacy'
  eyebrow: string
  title: string
  lead: string
  fieldCaption: string
  metaNote?: string
}>()

const { homeRoute, aboutRoute, privacyRoute, t } = useI18n()
</script>

<template>
  <div class="editorial-page">
    <aside class="editorial-field">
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

      <header class="editorial-field-top">
        <Link :route="homeRoute" class="wordmark">poesia.pics</Link>
        <div class="mobile-header-actions mobile-only">
          <LocaleSwitcher tone="field" />
          <Link :route="homeRoute" class="mobile-home-link">
            {{ t('editorial.home') }}
          </Link>
        </div>
      </header>

      <p class="field-caption desktop-only">{{ fieldCaption }}</p>
    </aside>

    <main class="editorial-column">
      <nav class="editorial-nav desktop-only" :aria-label="t('editorial.navAria')">
        <Link :route="homeRoute" class="nav-link">{{ t('editorial.home') }}</Link>
        <Link
          :route="aboutRoute"
          class="nav-link"
          :class="{ 'is-active': currentPage === 'about' }"
          :aria-current="currentPage === 'about' ? 'page' : undefined"
        >
          {{ t('home.about') }}
        </Link>
        <Link
          :route="privacyRoute"
          class="nav-link"
          :class="{ 'is-active': currentPage === 'privacy' }"
          :aria-current="currentPage === 'privacy' ? 'page' : undefined"
        >
          {{ t('home.privacy') }}
        </Link>
        <LocaleSwitcher tone="surface" />
      </nav>

      <article class="editorial-article">
        <header class="editorial-header">
          <p class="editorial-eyebrow">{{ eyebrow }}</p>
          <h1 class="editorial-title">{{ title }}</h1>
          <p class="editorial-lead">{{ lead }}</p>
          <p v-if="metaNote" class="editorial-meta">{{ metaNote }}</p>
        </header>

        <div class="editorial-sections">
          <slot />
        </div>

        <footer class="editorial-footer">
          <div class="editorial-cta-row">
            <Link :route="homeRoute" class="cta-btn">
              <span>{{ t('editorial.writePoemCta') }}</span>
              <LucideIcon name="arrow-right" :size="17" :stroke-width="1.8" />
            </Link>
          </div>

          <div class="editorial-footer-links">
            <p class="editorial-crosslink">
              <template v-if="currentPage === 'about'">
                {{ t('aboutPage.privacyLinkNote') }}
                <Link :route="privacyRoute" class="inline-link">{{
                  t('aboutPage.privacyLinkLabel')
                }}</Link>.
              </template>
              <template v-else>
                {{ t('privacyPage.aboutLinkNote') }}
                <Link :route="aboutRoute" class="inline-link">{{
                  t('privacyPage.aboutLinkLabel')
                }}</Link>.
              </template>
            </p>
            <SiteCredits v-if="currentPage !== 'about'" />
          </div>
        </footer>
      </article>
    </main>
  </div>
</template>

<style scoped>
.editorial-page {
  display: flex;
  flex-direction: row;
  width: 100%;
  min-height: 100dvh;
  background: var(--surface);
}

.mobile-only {
  display: none !important;
}

.editorial-field {
  position: sticky;
  top: 0;
  width: 33.333%;
  flex-shrink: 0;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-start;
  padding: calc(36 * var(--u)) calc(48 * var(--u));
  overflow: hidden;
  color: var(--ink);
}

.editorial-field > *:not(.mood-field-canvas-wrap) {
  position: relative;
  z-index: 1;
}

.editorial-field-top {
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

.field-caption {
  margin: 0;
  max-width: 18ch;
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 400;
  font-size: calc(30 * var(--u));
  line-height: 1.15;
  color: var(--ink-muted);
}

.editorial-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: calc(36 * var(--u)) calc(88 * var(--u)) calc(80 * var(--u)) calc(112 * var(--u));
  gap: calc(52 * var(--u));
}

.editorial-nav {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: calc(24 * var(--u));
}

.nav-link {
  font-family: var(--font-sans);
  font-size: calc(14 * var(--ui));
  color: var(--ink-soft);
  transition: color 150ms ease;
}

.nav-link:hover,
.nav-link.is-active {
  color: var(--ink);
}

.nav-link.is-active {
  font-weight: 500;
}

.editorial-article {
  width: 100%;
  max-width: calc(640 * var(--u));
  display: flex;
  flex-direction: column;
  gap: calc(44 * var(--u));
}

.editorial-header {
  display: flex;
  flex-direction: column;
  gap: calc(16 * var(--u));
}

.editorial-eyebrow {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  color: var(--ink-soft);
}

.editorial-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(48 * var(--u));
  line-height: 1.08;
  letter-spacing: -0.01em;
  color: var(--ink);
}

.editorial-lead {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(16 * var(--ui));
  line-height: 1.65;
  color: var(--ink-muted);
}

.editorial-meta {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  color: var(--ink-soft);
}

.editorial-sections {
  display: flex;
  flex-direction: column;
  gap: calc(40 * var(--u));
}

.editorial-sections :deep(.editorial-section) {
  padding-top: calc(32 * var(--u));
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: calc(16 * var(--u));
}

.editorial-sections :deep(.section-heading) {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(28 * var(--u));
  line-height: 1.15;
  letter-spacing: -0.005em;
  color: var(--ink);
}

.editorial-sections :deep(.section-body) {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  line-height: 1.65;
  color: var(--ink-muted);
}

.editorial-footer {
  padding-top: calc(32 * var(--u));
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: calc(18 * var(--u));
}

.editorial-cta-row {
  display: flex;
  align-items: center;
}

.cta-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: calc(10 * var(--ui));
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

.cta-btn:hover {
  opacity: 0.88;
}

.cta-btn:active {
  transform: translateY(1px);
}

.editorial-footer-links {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: calc(10 * var(--u));
}

.editorial-crosslink {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(14 * var(--ui));
  line-height: 1.5;
  color: var(--ink-soft);
}

.inline-link,
.editorial-sections :deep(.inline-link) {
  color: var(--ink);
  text-decoration: underline;
  text-decoration-color: var(--ink-faint);
  text-underline-offset: 3px;
  transition: text-decoration-color 150ms ease;
}

.inline-link:hover,
.editorial-sections :deep(.inline-link:hover) {
  text-decoration-color: var(--ink);
}

@media (max-width: 1280px) and (min-width: 960px) {
  .editorial-field {
    padding: 32px;
  }

  .editorial-column {
    padding: 32px 48px 64px 56px;
  }
}

@media (max-width: 959px) {
  .desktop-only {
    display: none !important;
  }

  .mobile-only {
    display: inline-flex !important;
  }

  .editorial-page {
    flex-direction: column;
    min-height: 100dvh;
  }

  .editorial-field {
    position: relative;
    top: auto;
    width: 100%;
    height: auto;
    min-height: 84px;
    padding: 20px 24px;
    justify-content: center;
  }

  .wordmark {
    font-size: 23px;
  }

  .mobile-header-actions {
    align-items: center;
    gap: 14px;
    color: inherit;
  }

  .mobile-home-link {
    font-size: 14px;
    color: inherit;
  }

  .editorial-column {
    flex: 1;
    padding: 32px 24px 56px 24px;
    gap: 32px;
  }

  .editorial-article {
    max-width: none;
    gap: 32px;
  }

  .editorial-header {
    gap: 12px;
  }

  .editorial-eyebrow {
    font-size: 13px;
  }

  .editorial-title {
    font-size: 34px;
  }

  .editorial-lead {
    font-size: 15px;
  }

  .editorial-meta {
    font-size: 13px;
  }

  .editorial-sections {
    gap: 32px;
  }

  .editorial-sections :deep(.editorial-section) {
    padding-top: 24px;
    gap: 14px;
  }

  .editorial-sections :deep(.section-heading) {
    font-size: 24px;
  }

  .editorial-sections :deep(.section-body) {
    font-size: 15px;
  }

  .editorial-footer {
    padding-top: 24px;
    gap: 16px;
  }

  .cta-btn {
    padding: 14px 22px;
    font-size: 15px;
  }

  .editorial-crosslink {
    font-size: 14px;
  }

  .editorial-footer-links {
    gap: 10px;
  }

  .editorial-footer-links :deep(.site-credits) {
    justify-content: flex-start;
  }
}
</style>
