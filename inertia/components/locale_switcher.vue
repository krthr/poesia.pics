<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/composables/use_i18n'

withDefaults(
  defineProps<{
    tone?: 'surface' | 'field'
  }>(),
  {
    tone: 'surface',
  }
)

const { locale, locales, switchLocalePath, t } = useI18n()

const options = computed(() =>
  locales.value.map((item) => ({
    code: item.code,
    short: item.code.toUpperCase(),
    label: item.name,
    to: switchLocalePath(item.code),
  }))
)
</script>

<template>
  <div
    class="locale-switcher"
    :class="`is-${tone}`"
    role="group"
    :aria-label="t('localeSwitcher.label')"
  >
    <template v-for="(item, idx) in options" :key="item.code">
      <span v-if="idx > 0" class="locale-sep" aria-hidden="true">/</span>
      <Link
        :href="item.to"
        preserve-scroll
        :lang="item.code"
        :hreflang="item.code"
        :aria-label="item.label"
        :aria-current="locale === item.code ? 'page' : undefined"
        class="locale-link"
        :class="{ 'is-active': locale === item.code }"
      >
        {{ item.short }}
      </Link>
    </template>
  </div>
</template>

<style scoped>
.locale-switcher {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-sans);
  font-size: calc(13 * var(--ui));
  line-height: 1;
  letter-spacing: 0.03em;
}

.locale-link {
  transition:
    opacity 150ms ease,
    color 150ms ease;
}

.locale-switcher.is-surface .locale-link {
  color: var(--ink-soft);
}

.locale-switcher.is-surface .locale-link:hover {
  color: var(--ink);
}

.locale-switcher.is-surface .locale-link.is-active {
  color: var(--ink);
  font-weight: 500;
}

.locale-switcher.is-surface .locale-sep {
  color: var(--ink-faint);
}

.locale-switcher.is-field {
  font-size: 13px;
  color: inherit;
}

.locale-switcher.is-field .locale-link {
  opacity: 0.65;
}

.locale-switcher.is-field .locale-link:hover {
  opacity: 0.9;
}

.locale-switcher.is-field .locale-link.is-active {
  opacity: 1;
  font-weight: 500;
}

.locale-switcher.is-field .locale-sep {
  opacity: 0.45;
}
</style>
