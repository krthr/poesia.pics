<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'

withDefaults(
  defineProps<{
    title?: string
  }>(),
  {
    title: 'poesia.pics',
  }
)

const { alternateLinks, canonicalUrl, t } = useI18n()
</script>

<template>
  <Head :title="title">
    <meta head-key="description" name="description" :content="t('meta.description')" />
    <link head-key="canonical" rel="canonical" :href="canonicalUrl" />
    <link
      v-for="item in alternateLinks"
      :key="item.code"
      :head-key="`alternate-${item.code}`"
      rel="alternate"
      :hreflang="item.hreflang"
      :href="item.href"
    />
  </Head>
</template>
