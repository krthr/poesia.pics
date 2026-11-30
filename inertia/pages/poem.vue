<script setup lang="ts">
import PoemView from '~/components/poem_view.vue'

withDefaults(
  defineProps<{
    poemId?: string
  }>(),
  {
    poemId: 'k3v9',
  }
)
</script>

<template>
  <PoemView :poem-id="poemId" />
</template>
