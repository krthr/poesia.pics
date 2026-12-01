<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import LucideIcon from '~/components/lucide_icon.vue'
import { useI18n } from '~/composables/use_i18n'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const isMounted = ref(false)

function onKeydown(event: KeyboardEvent) {
  if (!props.open || event.key !== 'Escape') {
    return
  }

  emit('close')
}

onMounted(() => {
  isMounted.value = true
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport v-if="isMounted" to="body">
    <Transition name="about-fade">
      <div
        v-if="open"
        class="about-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        @click.self="emit('close')"
      >
        <div class="about-card">
          <div class="about-header">
            <h2 id="about-title" class="about-wordmark">poesia.pics</h2>
            <button
              type="button"
              class="about-close"
              :aria-label="t('about.closeAria')"
              @click="emit('close')"
            >
              <LucideIcon name="x" :size="18" />
            </button>
          </div>
          <div class="about-body">
            <p>{{ t('about.p1') }}</p>
            <p>{{ t('about.p2') }}</p>
          </div>
          <div class="about-footer">
            <button type="button" class="about-action" @click="emit('close')">
              {{ t('about.action') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.about-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(20, 20, 20, 0.36);
  backdrop-filter: blur(4px);
}

.about-card {
  width: 100%;
  max-width: 440px;
  padding: 32px;
  background: #ffffff;
  border-radius: 4px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.about-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.about-wordmark {
  margin: 0;
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: 28px;
  line-height: 1;
  color: var(--ink);
}

.about-close {
  width: 32px;
  height: 32px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-muted);
  transition:
    color 150ms ease,
    background 150ms ease;
}

.about-close:hover {
  color: var(--ink);
  background: #f5f5f5;
}

.about-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.about-body p {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  color: var(--ink-muted);
}

.about-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}

.about-action {
  padding: 12px 20px;
  border-radius: 4px;
  background: var(--ink);
  color: #ffffff;
  font-size: 14px;
  font-weight: 500;
  transition: opacity 150ms ease;
}

.about-action:hover {
  opacity: 0.88;
}

.about-fade-enter-active,
.about-fade-leave-active {
  transition: opacity 180ms ease;
}

.about-fade-enter-from,
.about-fade-leave-to {
  opacity: 0;
}
</style>
