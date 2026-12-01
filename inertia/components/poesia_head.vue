<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'

const props = withDefaults(
  defineProps<{
    title?: string
    description?: string | null
    robots?: string
    noindex?: boolean
    includeCanonical?: boolean
    includeAlternates?: boolean
  }>(),
  {
    title: 'poesia.pics',
    description: undefined,
    robots: undefined,
    noindex: false,
    includeCanonical: true,
    includeAlternates: true,
  }
)

const { alternateLinks, canonicalUrl, t } = useI18n()

const resolvedRobots = computed(() => {
  if (props.robots) {
    return props.robots
  }
  if (props.noindex) {
    return 'noindex'
  }
  return null
})

const resolvedDescription = computed(() => {
  if (props.description === null) {
    return null
  }
  if (props.description !== undefined) {
    return props.description || null
  }
  return t('meta.description')
})

const visibleAlternateLinks = computed(() => (props.includeAlternates ? alternateLinks.value : []))
</script>

<template>
  <Head :title="title">
    <meta v-if="resolvedRobots" head-key="robots" name="robots" :content="resolvedRobots" />
    <meta
      v-if="resolvedDescription"
      head-key="description"
      name="description"
      :content="resolvedDescription"
    />
    <link v-if="includeCanonical" head-key="canonical" rel="canonical" :href="canonicalUrl" />
    <link
      v-for="item in visibleAlternateLinks"
      :key="item.code"
      :head-key="`alternate-${item.code}`"
      rel="alternate"
      :hreflang="item.hreflang"
      :href="item.href"
    />
  </Head>
</template>
