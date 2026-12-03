<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser'
import { urlFor } from '~/client'
import LucideIcon from '~/components/lucide_icon.vue'
import MoodFieldCanvas from '~/components/mood_field_canvas.vue'
import DefaultLayout from '~/layouts/default.vue'
import { createLoginResponse, isPasskeySupported, requestPasskeyChallenge } from '~/utils/passkeys'
import { NEUTRAL_SHADER } from '#shared/moods'

defineOptions({ layout: DefaultLayout })

const router = useRouter()
const processing = ref(false)
const supported = ref(true)
const errorMessage = ref<string | null>(null)

onMounted(() => {
  supported.value = isPasskeySupported()
})

async function signInWithPasskey() {
  if (processing.value) {
    return
  }

  errorMessage.value = null
  processing.value = true

  try {
    const options = await requestPasskeyChallenge<PublicKeyCredentialRequestOptionsJSON>(
      urlFor('admin.passkey_login_challenges.store')
    )
    const response = await createLoginResponse(options)

    if (!response) {
      processing.value = false
      return
    }

    router.post(
      { route: 'admin.sessions.store' },
      { response },
      {
        onFinish: () => {
          processing.value = false
        },
      }
    )
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to sign in with passkey. Try again.'
    processing.value = false
  }
}
</script>

<template>
  <Head title="Admin sign in — poesia.pics" />

  <div class="auth-page">
    <aside class="auth-field">
      <MoodFieldCanvas
        :color-a="NEUTRAL_SHADER.colorA"
        :color-b="NEUTRAL_SHADER.colorB"
        :color-c="NEUTRAL_SHADER.colorC"
        :scale="NEUTRAL_SHADER.scale"
        :seed="NEUTRAL_SHADER.seed"
        :grain="NEUTRAL_SHADER.grain"
        :speed="NEUTRAL_SHADER.speed"
        :texture-mode="NEUTRAL_SHADER.textureMode"
        :animate="false"
      />

      <header class="auth-field-top">
        <Link route="home" class="wordmark">poesia.pics</Link>
      </header>

      <p class="field-caption desktop-only">Private editorial desk.</p>
    </aside>

    <main class="auth-column">
      <div class="auth-card">
        <p class="eyebrow">Admin panel</p>
        <h1 class="auth-title">Sign in with a passkey</h1>
        <p class="auth-lead">
          Use your device passkey (Touch ID, Face ID, security key, or password manager) to open the
          poesia.pics admin panel.
        </p>

        <p v-if="!supported" class="inline-alert" role="alert">
          This browser does not support WebAuthn passkeys. Try a modern browser with passkey
          support.
        </p>

        <p v-if="errorMessage" class="inline-alert" role="alert">
          {{ errorMessage }}
        </p>

        <div class="auth-actions">
          <button
            type="button"
            class="primary-btn"
            :disabled="processing || !supported"
            @click="signInWithPasskey"
          >
            <LucideIcon name="key-round" :size="16" :stroke-width="1.8" />
            <span>{{ processing ? 'Waiting for passkey…' : 'Sign in with passkey' }}</span>
          </button>
        </div>

        <footer class="auth-note">
          <p>
            First time here or need to register a new device? Run
            <code>node ace admin:setup</code> on the server to generate a one-time setup link.
          </p>
          <Link route="home" class="back-link">
            <LucideIcon name="arrow-left" :size="14" :stroke-width="1.8" />
            <span>Back to poesia.pics</span>
          </Link>
        </footer>
      </div>
    </main>
  </div>
</template>

<style scoped>
.auth-page {
  display: flex;
  min-height: 100dvh;
  background: var(--surface);
}

.auth-field {
  position: relative;
  width: 38%;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 36px 44px;
  overflow: hidden;
  color: var(--ink);
}

.auth-field > *:not(.mood-field-canvas-wrap) {
  position: relative;
  z-index: 1;
}

.wordmark {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: 28px;
  line-height: 1;
  color: inherit;
}

.field-caption {
  margin: 0;
  max-width: 16ch;
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 30px;
  line-height: 1.15;
  color: var(--ink-muted);
}

.auth-column {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 32px;
}

.auth-card {
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.eyebrow {
  margin: 0;
  font-size: 13px;
  color: var(--ink-soft);
}

.auth-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 40px;
  line-height: 1.1;
  letter-spacing: -0.01em;
  color: var(--ink);
}

.auth-lead {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  color: var(--ink-muted);
}

.inline-alert {
  margin: 0;
  padding: 12px 14px;
  border-radius: 4px;
  border: 1px solid rgba(153, 27, 27, 0.25);
  color: #991b1b;
  font-size: 14px;
  line-height: 1.45;
}

.auth-actions {
  padding-top: 4px;
}

.primary-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 14px 20px;
  border-radius: 4px;
  background: var(--ink);
  color: #ffffff;
  font-size: 15px;
  font-weight: 500;
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.primary-btn:hover:not(:disabled) {
  opacity: 0.88;
}

.primary-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.primary-btn:disabled {
  background: var(--btn-disabled);
  color: var(--surface);
}

.auth-note {
  margin-top: 12px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-soft);
}

.auth-note p {
  margin: 0;
}

.auth-note code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  color: var(--ink);
  background: #f5f5f5;
  padding: 2px 6px;
  border-radius: 3px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ink);
  font-size: 13px;
}

.back-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 860px) {
  .desktop-only {
    display: none;
  }

  .auth-page {
    flex-direction: column;
  }

  .auth-field {
    width: 100%;
    padding: 20px 24px;
  }

  .auth-column {
    align-items: flex-start;
    padding: 36px 24px;
  }

  .auth-title {
    font-size: 32px;
  }
}
</style>
