<script setup lang="ts">
import type { Data } from '@generated/data'
import PoemView from '~/components/poem_view.vue'
import DefaultLayout from '~/layouts/default.vue'

defineOptions({ layout: DefaultLayout })

withDefaults(
  defineProps<{
    poem?: Data.Poem | null
  }>(),
  {
    poem: null,
  }
)
</script>

<template>
  <PoemView :poem="poem" />
</template>
