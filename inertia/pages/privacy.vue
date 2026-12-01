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
          >{{ t('privacyPage.aiLinkLabel') }}</a>.
      </p>
      <p class="section-body">{{ t('privacyPage.fontsP') }}</p>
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
        <a :href="`mailto:${t('privacyPage.contactEmail')}`" class="inline-link">{{
          t('privacyPage.contactEmail')
        }}</a>.
      </p>
    </section>
  </EditorialShell>
</template>

<style scoped>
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

@media (max-width: 959px) {
  .detail-item {
    font-size: 15px;
  }

  .detail-list {
    padding-left: 18px;
    gap: 10px;
  }
}
</style>
