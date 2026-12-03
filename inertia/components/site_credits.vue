<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'
import { SITE_CREDITS } from '#shared/credits'

const { t } = useI18n()
</script>

<template>
  <p class="site-credits">
    <span>{{ t('credits.madeBy', { name: SITE_CREDITS.creatorName }) }}</span>
    <span class="credit-sep" aria-hidden="true">·</span>
    <a
      :href="SITE_CREDITS.instagramUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="credit-link"
      :aria-label="t('credits.instagramAria', { name: SITE_CREDITS.creatorName })"
    >
      {{ t('credits.instagram') }}
    </a>
    <span class="credit-sep" aria-hidden="true">·</span>
    <a
      :href="SITE_CREDITS.githubUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="credit-link"
      :aria-label="
        t('credits.githubAria', {
          name: SITE_CREDITS.creatorName,
          handle: SITE_CREDITS.githubHandle,
        })
      "
    >
      {{ t('credits.github') }}
    </a>
    <span class="credit-sep" aria-hidden="true">·</span>
    <a
      :href="SITE_CREDITS.repoUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="credit-link"
      :aria-label="t('credits.repoAria')"
    >
      {{ t('credits.source') }}
    </a>
  </p>
</template>

<style scoped>
.site-credits {
  margin: 0;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(6 * var(--ui));
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  line-height: 1.5;
  color: var(--ink-soft);
}

.credit-sep {
  color: var(--ink-faint);
}

.credit-link {
  color: var(--ink-soft);
  text-decoration: underline;
  text-decoration-color: transparent;
  text-underline-offset: 3px;
  transition:
    color 150ms ease,
    text-decoration-color 150ms ease;
}

.credit-link:hover {
  color: var(--ink);
  text-decoration-color: var(--ink-faint);
}

@media (max-width: 959px) {
  .site-credits {
    justify-content: center;
    gap: 6px;
    font-size: 12px;
  }
}
</style>
