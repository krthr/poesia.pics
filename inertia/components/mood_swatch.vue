<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { renderMoodSwatchDataUrl } from '~/utils/mood_shader'

const props = withDefaults(
  defineProps<{
    colorA: string
    colorB: string
    colorC: string
    seed: number
    scale?: number
    grain?: number
    textureMode?: number
    selected?: boolean
    muted?: boolean
  }>(),
  {
    scale: 3,
    grain: 0.06,
    textureMode: 0,
    selected: false,
    muted: false,
  }
)

const dataUrl = ref<string | null>(null)
let cancelScheduledTexture: (() => void) | null = null

function cancelPendingUpdate() {
  if (!cancelScheduledTexture) {
    return
  }
  cancelScheduledTexture()
  cancelScheduledTexture = null
}

function updateTexture() {
  cancelScheduledTexture = null
  if (props.muted) {
    dataUrl.value = null
    return
  }

  dataUrl.value = renderMoodSwatchDataUrl({
    colorA: props.colorA,
    colorB: props.colorB,
    colorC: props.colorC,
    scale: props.selected ? 2.2 : props.scale,
    seed: props.seed,
    grain: props.grain,
    textureMode: props.textureMode,
  })
}

function scheduleTextureUpdate() {
  cancelPendingUpdate()

  if (props.muted) {
    dataUrl.value = null
    return
  }

  if (typeof window === 'undefined') {
    return
  }

  if (typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(updateTexture, { timeout: 200 })
    cancelScheduledTexture = () => window.cancelIdleCallback(idleId)
    return
  }

  const timerId = window.setTimeout(updateTexture, 16)
  cancelScheduledTexture = () => window.clearTimeout(timerId)
}

onMounted(scheduleTextureUpdate)
onBeforeUnmount(cancelPendingUpdate)
watch(
  () => [
    props.muted,
    props.selected,
    props.colorA,
    props.colorB,
    props.colorC,
    props.seed,
    props.scale,
    props.grain,
    props.textureMode,
  ],
  scheduleTextureUpdate
)

const swatchStyle = computed(() => {
  if (dataUrl.value) {
    return {
      backgroundImage: `url(${dataUrl.value})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  }
  return {
    background: `radial-gradient(circle at 30% 30%, ${props.colorA}, ${props.colorB} 55%, ${props.colorC})`,
  }
})
</script>

<template>
  <span
    class="mood-swatch"
    :class="{ 'is-selected': selected, 'is-muted': muted }"
    :style="swatchStyle"
    aria-hidden="true"
  />
</template>

<style scoped>
.mood-swatch {
  display: inline-block;
  flex-shrink: 0;
  width: calc(12 * var(--u));
  height: calc(12 * var(--u));
  border-radius: 9999px;
  transition:
    width 220ms cubic-bezier(0.22, 1, 0.36, 1),
    height 220ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 220ms ease,
    transform 220ms ease;
}

.mood-swatch.is-selected {
  width: calc(22 * var(--u));
  height: calc(22 * var(--u));
}

.mood-swatch.is-muted {
  opacity: 0.35;
}

@media (max-width: 959px) {
  .mood-swatch {
    width: 10px;
    height: 10px;
  }

  .mood-swatch.is-selected {
    width: 16px;
    height: 16px;
  }
}
</style>
