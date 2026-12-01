<script setup lang="ts">
import EditorialShell from '~/components/editorial_shell.vue'
import PoesiaHead from '~/components/poesia_head.vue'
import { useI18n } from '~/composables/use_i18n'
import DefaultLayout from '~/layouts/default.vue'

defineOptions({ layout: DefaultLayout })

const { t } = useI18n()

const dataItems = [
  { labelKey: 'privacyPage.dataItems.photoLabel', bodyKey: 'privacyPage.dataItems.photoBody' },
  { labelKey: 'privacyPage.dataItems.moodLabel', bodyKey: 'privacyPage.dataItems.moodBody' },
  { labelKey: 'privacyPage.dataItems.poemLabel', bodyKey: 'privacyPage.dataItems.poemBody' },
  {
    labelKey: 'privacyPage.dataItems.rateLimitLabel',
    bodyKey: 'privacyPage.dataItems.rateLimitBody',
  },
] as const
</script>

<template>
  <PoesiaHead :title="t('privacyPage.metaTitle')" :description="t('privacyPage.metaDescription')" />

  <EditorialShell
    current-page="privacy"
    :eyebrow="t('privacyPage.eyebrow')"
    :title="t('privacyPage.title')"
    :lead="t('privacyPage.lead')"
    :field-caption="t('privacyPage.fieldCaption')"
    :meta-note="t('privacyPage.updated')"
  >
    <section class="editorial-section" aria-labelledby="privacy-data-heading">
      <h2 id="privacy-data-heading" class="section-heading">{{ t('privacyPage.dataHeading') }}</h2>
      <p class="section-body">{{ t('privacyPage.dataIntro') }}</p>
      <ul class="detail-list">
        <li v-for="item in dataItems" :key="item.labelKey" class="detail-item">
          <strong class="detail-label">{{ t(item.labelKey) }}</strong>
          {{ t(item.bodyKey) }}
        </li>
      </ul>
    </section>

    <section class="editorial-section" aria-labelledby="privacy-ai-heading">
      <h2 id="privacy-ai-heading" class="section-heading">{{ t('privacyPage.aiHeading') }}</h2>
      <p class="section-body">{{ t('privacyPage.aiP1') }}</p>
      <p class="section-body">
        {{ t('privacyPage.aiP2') }}
        <a
          href="https://openrouter.ai/privacy"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-link"
        >
          {{ t('privacyPage.aiLinkLabel') }} </a>.
      </p>
    </section>

    <section class="editorial-section" aria-labelledby="privacy-deletion-heading">
      <h2 id="privacy-deletion-heading" class="section-heading">
        {{ t('privacyPage.deletionHeading') }}
      </h2>
      <p class="section-body">{{ t('privacyPage.deletionP1') }}</p>
      <p class="section-body">{{ t('privacyPage.deletionP2') }}</p>
      <p class="section-body">{{ t('privacyPage.deletionP3') }}</p>
    </section>

    <section class="editorial-section" aria-labelledby="privacy-cookies-heading">
      <h2 id="privacy-cookies-heading" class="section-heading">
        {{ t('privacyPage.cookiesHeading') }}
      </h2>
      <p class="section-body">{{ t('privacyPage.cookiesP1') }}</p>
      <p class="section-body">{{ t('privacyPage.cookiesP2') }}</p>
    </section>

    <section class="editorial-section" aria-labelledby="privacy-contact-heading">
      <h2 id="privacy-contact-heading" class="section-heading">
        {{ t('privacyPage.contactHeading') }}
      </h2>
      <p class="section-body">
        {{ t('privacyPage.contactP1') }}
        <a :href="`mailto:${t('privacyPage.contactEmail')}`" class="inline-link">
          {{ t('privacyPage.contactEmail') }} </a>.
      </p>
    </section>
  </EditorialShell>
</template>

<style scoped>
.editorial-section {
  padding-top: calc(32 * var(--u));
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: calc(16 * var(--u));
}

.section-heading {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: calc(28 * var(--u));
  line-height: 1.15;
  letter-spacing: -0.005em;
  color: var(--ink);
}

.section-body {
  margin: 0;
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  line-height: 1.65;
  color: var(--ink-muted);
}

.detail-list {
  margin: 0;
  padding-left: calc(18 * var(--u));
  display: flex;
  flex-direction: column;
  gap: calc(12 * var(--u));
}

.detail-item {
  font-family: var(--font-sans);
  font-size: calc(15 * var(--ui));
  line-height: 1.65;
  color: var(--ink-muted);
}

.detail-label {
  font-weight: 500;
  color: var(--ink);
}

.inline-link {
  color: var(--ink);
  text-decoration: underline;
  text-decoration-color: var(--ink-faint);
  text-underline-offset: 3px;
  transition: text-decoration-color 150ms ease;
}

.inline-link:hover {
  text-decoration-color: var(--ink);
}

@media (max-width: 959px) {
  .editorial-section {
    padding-top: 24px;
    gap: 14px;
  }

  .section-heading {
    font-size: 24px;
  }

  .section-body,
  .detail-item {
    font-size: 15px;
  }

  .detail-list {
    padding-left: 18px;
    gap: 10px;
  }
}
</style>
