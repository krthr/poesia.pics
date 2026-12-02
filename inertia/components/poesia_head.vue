<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'
import { SITE_BASE_URL } from '#shared/locale'

const props = withDefaults(
  defineProps<{
    title?: string
    description?: string
    ogType?: 'website' | 'article'
    ogImage?: string
    ogImageAlt?: string
    robots?: string
    includeCanonical?: boolean
    includeAlternates?: boolean
    jsonLd?: Record<string, unknown> | null
  }>(),
  {
    title: 'poesia.pics',
    description: undefined,
    ogType: 'website',
    ogImage: undefined,
    ogImageAlt: undefined,
    robots: undefined,
    includeCanonical: true,
    includeAlternates: true,
    jsonLd: null,
  }
)

const { alternateLinks, canonicalUrl, locale, t } = useI18n()

const resolvedTitle = computed(() => {
  if (!props.title) {
    return 'poesia.pics'
  }
  if (props.title.includes('poesia.pics')) {
    return props.title
  }
  return `${props.title} — poesia.pics`
})

const resolvedDescription = computed(() => props.description || t('meta.description'))
const ogImageUrl = computed(() => props.ogImage || `${SITE_BASE_URL}/og-${locale.value}.png`)
const resolvedOgImageAlt = computed(() => props.ogImageAlt || t('meta.ogImageAlt'))
const ogLocale = computed(() => (locale.value === 'es' ? 'es_ES' : 'en_US'))
const ogLocaleAlternate = computed(() => (locale.value === 'es' ? 'en_US' : 'es_ES'))

const serializedJsonLd = computed(() => {
  if (!props.jsonLd) {
    return null
  }
  return JSON.stringify(props.jsonLd).replace(/</g, '\\u003c')
})
</script>

<template>
  <Head :title="resolvedTitle">
    <meta v-if="robots" head-key="robots" name="robots" :content="robots" />
    <meta head-key="description" name="description" :content="resolvedDescription" />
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

    <meta head-key="og:title" property="og:title" :content="resolvedTitle" />
    <meta head-key="og:description" property="og:description" :content="resolvedDescription" />
    <meta head-key="og:type" property="og:type" :content="ogType" />
    <meta v-if="includeCanonical" head-key="og:url" property="og:url" :content="canonicalUrl" />
    <meta head-key="og:image" property="og:image" :content="ogImageUrl" />
    <meta head-key="og:image:width" property="og:image:width" content="1200" />
    <meta head-key="og:image:height" property="og:image:height" content="630" />
    <meta head-key="og:image:alt" property="og:image:alt" :content="resolvedOgImageAlt" />
    <meta head-key="og:locale" property="og:locale" :content="ogLocale" />
    <meta
      head-key="og:locale:alternate"
      property="og:locale:alternate"
      :content="ogLocaleAlternate"
    />
    <meta head-key="og:site_name" property="og:site_name" content="poesia.pics" />

    <meta head-key="twitter:card" name="twitter:card" content="summary_large_image" />
    <meta head-key="twitter:title" name="twitter:title" :content="resolvedTitle" />
    <meta
      head-key="twitter:description"
      name="twitter:description"
      :content="resolvedDescription"
    />
    <meta head-key="twitter:image" name="twitter:image" :content="ogImageUrl" />

    <component :is="'script'" v-if="serializedJsonLd" head-key="json-ld" type="application/ld+json">
      {{ serializedJsonLd }}
    </component>
  </Head>
</template>
