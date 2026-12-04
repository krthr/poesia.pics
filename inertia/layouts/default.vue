<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import LucideIcon from '~/components/lucide_icon.vue'
import { useI18n } from '~/composables/use_i18n'
import { sendPasskeySignals } from '~/utils/passkeys'

const page = usePage()
const { t } = useI18n()
const dismissed = ref(false)
let stopSignalsWatcher: (() => void) | undefined

watch(
  () => [page.flash.error, page.flash.success, page.url],
  () => {
    dismissed.value = false
  }
)

onMounted(() => {
  stopSignalsWatcher = watch(
    () => page.flash.passkeySignals,
    (signals) => {
      if (signals && signals.length > 0) {
        sendPasskeySignals(signals)
      }
    },
    { immediate: true }
  )
})

onUnmounted(() => {
  stopSignalsWatcher?.()
})

const flash = computed<{ tone: 'error' | 'success'; message: string } | null>(() => {
  if (dismissed.value) {
    return null
  }
  if (page.flash.error) {
    return { tone: 'error', message: page.flash.error }
  }
  if (page.flash.success) {
    return { tone: 'success', message: page.flash.success }
  }
  return null
})
</script>

<template>
  <slot />

  <div v-if="flash" class="flash-region">
    <div
      class="flash-banner"
      :class="flash.tone === 'error' ? 'is-error' : 'is-success'"
      :role="flash.tone === 'error' ? 'alert' : 'status'"
    >
      <span class="flash-message">{{ flash.message }}</span>
      <button
        type="button"
        class="flash-dismiss"
        :aria-label="t('flash.dismissAria')"
        @click="dismissed = true"
      >
        <LucideIcon name="x" :size="15" :stroke-width="1.8" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.flash-region {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 60;
  width: min(calc(100vw - 32px), 520px);
  pointer-events: none;
}

.flash-banner {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
  font-family: var(--font-sans);
  font-size: calc(14 * var(--ui));
  line-height: 1.45;
}

.flash-banner.is-error {
  border-color: rgba(153, 27, 27, 0.25);
  color: #991b1b;
}

.flash-message {
  min-width: 0;
}

.flash-dismiss {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: currentColor;
  opacity: 0.7;
  transition: opacity 150ms ease;
}

.flash-dismiss:hover {
  opacity: 1;
}
</style>
