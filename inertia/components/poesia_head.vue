<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'

const props = withDefaults(
  defineProps<{
    title?: string
    description?: string
  }>(),
  {
    title: 'poesia.pics',
    description: undefined,
  }
)

const { alternateLinks, canonicalUrl, t } = useI18n()
const metaDescription = computed(() => props.description ?? t('meta.description'))
</script>

<template>
  <Head :title="title">
    <meta head-key="description" name="description" :content="metaDescription" />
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
