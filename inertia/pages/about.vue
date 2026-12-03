<script setup lang="ts">
import EditorialShell from '~/components/editorial_shell.vue'
import MoodSwatch from '~/components/mood_swatch.vue'
import PoesiaHead from '~/components/poesia_head.vue'
import { useI18n } from '~/composables/use_i18n'
import DefaultLayout from '~/layouts/default.vue'
import { SITE_CREDITS } from '#shared/credits'
import { MOODS } from '#shared/moods'

defineOptions({ layout: DefaultLayout })

const { t } = useI18n()

const steps = [
  { number: '01', titleKey: 'aboutPage.steps.uploadTitle', bodyKey: 'aboutPage.steps.uploadBody' },
  { number: '02', titleKey: 'aboutPage.steps.moodTitle', bodyKey: 'aboutPage.steps.moodBody' },
  { number: '03', titleKey: 'aboutPage.steps.poemTitle', bodyKey: 'aboutPage.steps.poemBody' },
  { number: '04', titleKey: 'aboutPage.steps.shareTitle', bodyKey: 'aboutPage.steps.shareBody' },
] as const

const faqs = [
  { qKey: 'aboutPage.faq.q1', aKey: 'aboutPage.faq.a1' },
  { qKey: 'aboutPage.faq.q2', aKey: 'aboutPage.faq.a2' },
  { qKey: 'aboutPage.faq.q3', aKey: 'aboutPage.faq.a3' },
  { qKey: 'aboutPage.faq.q4', aKey: 'aboutPage.faq.a4' },
  { qKey: 'aboutPage.faq.q5', aKey: 'aboutPage.faq.a5' },
] as const
</script>

<template>
  <PoesiaHead :title="t('aboutPage.metaTitle')" :description="t('aboutPage.metaDescription')" />

  <EditorialShell
    current-page="about"
    :eyebrow="t('aboutPage.eyebrow')"
    :title="t('aboutPage.title')"
    :lead="t('aboutPage.lead')"
    :field-caption="t('aboutPage.fieldCaption')"
  >
    <section class="editorial-section" aria-labelledby="about-how-heading">
      <h2 id="about-how-heading" class="section-heading">{{ t('aboutPage.howHeading') }}</h2>
      <p class="section-body">{{ t('aboutPage.howIntro') }}</p>

      <ol class="step-list">
        <li v-for="step in steps" :key="step.number" class="step-item">
          <span class="step-number" aria-hidden="true">{{ step.number }}</span>
          <div class="step-copy">
            <h3 class="step-title">{{ t(step.titleKey) }}</h3>
            <p class="section-body">{{ t(step.bodyKey) }}</p>
          </div>
        </li>
      </ol>
    </section>

    <section class="editorial-section" aria-labelledby="about-moods-heading">
      <h2 id="about-moods-heading" class="section-heading">{{ t('aboutPage.moodsHeading') }}</h2>
      <p class="section-body">{{ t('aboutPage.moodsIntro') }}</p>

      <ul class="mood-grid">
        <li v-for="mood in MOODS" :key="mood.id" class="mood-card">
          <div class="mood-card-head">
            <MoodSwatch
              :color-a="mood.colorA"
              :color-b="mood.colorB"
              :color-c="mood.colorC"
              :seed="mood.swatchSeed"
              :texture-mode="mood.textureMode"
            />
            <h3 class="mood-name">{{ t(`moods.${mood.id}.label`) }}</h3>
          </div>
          <p class="mood-register">{{ t(`moods.${mood.id}.texture`) }}</p>
          <p class="mood-description">{{ t(`moods.${mood.id}.description`) }}</p>
        </li>
      </ul>
    </section>

    <section class="editorial-section" aria-labelledby="about-formats-heading">
      <h2 id="about-formats-heading" class="section-heading">
        {{ t('aboutPage.formatsHeading') }}
      </h2>
      <p class="section-body">{{ t('aboutPage.formatsP1') }}</p>
      <p class="section-body">{{ t('aboutPage.formatsP2') }}</p>
      <p class="section-body">{{ t('aboutPage.formatsP3') }}</p>
    </section>

    <section id="faq" class="editorial-section" aria-labelledby="about-faq-heading">
      <h2 id="about-faq-heading" class="section-heading">{{ t('aboutPage.faqHeading') }}</h2>

      <dl class="faq-list">
        <div v-for="item in faqs" :key="item.qKey" class="faq-item">
          <dt class="faq-question">{{ t(item.qKey) }}</dt>
          <dd class="faq-answer">{{ t(item.aKey) }}</dd>
        </div>
      </dl>
    </section>

    <section id="credits" class="editorial-section" aria-labelledby="about-credits-heading">
      <h2 id="about-credits-heading" class="section-heading">
        {{ t('aboutPage.creditsHeading') }}
      </h2>
      <p class="section-body">
        {{ t('aboutPage.creditsIntro', { name: SITE_CREDITS.creatorName }) }}
      </p>

      <dl class="credit-list">
        <div class="credit-row">
          <dt class="credit-label">{{ t('aboutPage.creditsCreatorLabel') }}</dt>
          <dd class="credit-value">
            <span class="credit-name">{{ SITE_CREDITS.creatorName }}</span>
            <span class="credit-sep" aria-hidden="true">·</span>
            <a
              :href="SITE_CREDITS.instagramUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-link"
              :aria-label="t('credits.instagramAria', { name: SITE_CREDITS.creatorName })"
            >
              {{ t('credits.instagram') }} ({{ SITE_CREDITS.instagramHandle }})
            </a>
            <span class="credit-sep" aria-hidden="true">·</span>
            <a
              :href="SITE_CREDITS.githubUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-link"
              :aria-label="
                t('credits.githubAria', {
                  name: SITE_CREDITS.creatorName,
                  handle: SITE_CREDITS.githubHandle,
                })
              "
            >
              {{ t('credits.github') }} ({{ SITE_CREDITS.githubHandle }})
            </a>
          </dd>
        </div>

        <div class="credit-row">
          <dt class="credit-label">{{ t('aboutPage.creditsSourceLabel') }}</dt>
          <dd class="credit-value">
            <a
              :href="SITE_CREDITS.repoUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-link"
              :aria-label="t('credits.repoAria')"
            >
              {{ SITE_CREDITS.repoName }}
            </a>
          </dd>
        </div>
      </dl>
    </section>
  </EditorialShell>
</template>

<style scoped>
.step-list {
  margin: calc(8 * var(--u)) 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: calc(22 * var(--u));
}

.step-item {
  display: grid;
  grid-template-columns: calc(32 * var(--u)) minmax(0, 1fr);
  gap: calc(16 * var(--u));
  align-items: baseline;
}

.step-number {
  font-family: var(--font-serif);
  font-style: italic;
  font-size: calc(18 * var(--u));
  color: var(--ink-soft);
}

.step-copy {
  display: flex;
  flex-direction: column;
  gap: calc(4 * var(--u));
}

.step-title {
  margin: 0;
  font-family: var(--font-sans);
  font-weight: 500;
  font-size: calc(15 * var(--ui));
  line-height: 1.4;
  color: var(--ink);
}

.mood-grid {
  margin: calc(8 * var(--u)) 0 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: calc(24 * var(--u)) calc(28 * var(--u));
}

.mood-card {
  padding-top: calc(16 * var(--u));
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: calc(6 * var(--u));
}

.mood-card-head {
  display: flex;
  align-items: center;
  gap: calc(10 * var(--ui));
}

.mood-name {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(24 * var(--u));
  line-height: 1.15;
  color: var(--ink);
}

.mood-register {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(12 * var(--ui));
  color: var(--ink-soft);
}

.mood-description {
  margin: calc(2 * var(--u)) 0 0;
  font-family: var(--font-sans);
  font-size: calc(14 * var(--ui));
  line-height: 1.6;
  color: var(--ink-muted);
}

.faq-list {
  margin: calc(4 * var(--u)) 0 0;
  display: flex;
  flex-direction: column;
  gap: calc(22 * var(--u));
}

.faq-item {
  display: flex;
  flex-direction: column;
  gap: calc(6 * var(--u));
}

.faq-question {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 500;
  font-size: calc(21 * var(--u));
  line-height: 1.25;
  color: var(--ink);
}

.faq-answer {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  line-height: 1.65;
  color: var(--ink-muted);
}

.credit-list {
  margin: calc(4 * var(--u)) 0 0;
  display: flex;
  flex-direction: column;
  gap: calc(14 * var(--u));
}

.credit-row {
  display: grid;
  grid-template-columns: calc(116 * var(--u)) minmax(0, 1fr);
  gap: calc(16 * var(--u));
  align-items: baseline;
}

.credit-label {
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  color: var(--ink-soft);
}

.credit-value {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: calc(6 * var(--ui));
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  line-height: 1.6;
  color: var(--ink-muted);
}

.credit-name {
  color: var(--ink);
  font-weight: 500;
}

.credit-sep {
  color: var(--ink-faint);
}

@media (max-width: 959px) {
  .step-title,
  .faq-answer {
    font-size: 15px;
  }

  .step-list {
    margin-top: 4px;
    gap: 18px;
  }

  .step-item {
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 12px;
  }

  .step-number {
    font-size: 16px;
  }

  .mood-grid {
    margin-top: 4px;
    gap: 20px;
  }

  .mood-name {
    font-size: 22px;
  }

  .mood-register {
    font-size: 12px;
  }

  .mood-description {
    font-size: 14px;
  }

  .faq-list {
    gap: 18px;
  }

  .faq-question {
    font-size: 20px;
  }

  .credit-list {
    gap: 14px;
  }

  .credit-row {
    grid-template-columns: 1fr;
    gap: 4px;
  }

  .credit-label {
    font-size: 13px;
  }

  .credit-value {
    font-size: 15px;
    gap: 6px;
  }
}

@media (max-width: 639px) {
  .mood-grid {
    grid-template-columns: 1fr;
  }
}
</style>
