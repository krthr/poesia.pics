<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'

withDefaults(
  defineProps<{
    title?: string
    description?: string
    robots?: string
    includeCanonical?: boolean
    includeAlternates?: boolean
  }>(),
  {
    title: 'poesia.pics',
    description: undefined,
    robots: undefined,
    includeCanonical: true,
    includeAlternates: true,
  }
)

const { alternateLinks, canonicalUrl, t } = useI18n()
</script>

<template>
  <Head :title="title">
    <meta v-if="robots" head-key="robots" name="robots" :content="robots" />
    <meta
      head-key="description"
      name="description"
      :content="description || t('meta.description')"
    />
    <link v-if="includeCanonical" head-key="canonical" rel="canonical" :href="canonicalUrl" />
    <template v-if="includeAlternates">
      <link
        v-for="item in alternateLinks"
        :key="item.code"
        :head-key="`alternate-${item.code}`"
        rel="alternate"
        :hreflang="item.hreflang"
        :href="item.href"
      />
    </template>
  </Head>
</template>
