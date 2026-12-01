<script setup lang="ts">
import type { Data } from '@generated/data'
import PoemView from '~/components/poem_view.vue'

defineProps<{
  poem: Data.Poem
}>()
</script>

<template>
  <PoemView :poem="poem" />
</template>
