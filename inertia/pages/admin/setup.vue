<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser'
import type { Data } from '@generated/data'
import LucideIcon from '~/components/lucide_icon.vue'
import MoodFieldCanvas from '~/components/mood_field_canvas.vue'
import DefaultLayout from '~/layouts/default.vue'
import {
  createPasskeyResponse,
  isPasskeySupported,
  requestPasskeyChallenge,
} from '~/utils/passkeys'
import { NEUTRAL_SHADER } from '#shared/moods'

defineOptions({ layout: DefaultLayout })

const props = defineProps<{
  valid: boolean
  account: Data.User | null
  challengeUrl: string | null
  registerUrl: string | null
}>()

const processing = ref(false)
const supported = ref(true)
const errorMessage = ref<string | null>(null)

onMounted(() => {
  supported.value = isPasskeySupported()
})

async function registerPasskey() {
  if (processing.value || !props.challengeUrl || !props.registerUrl) {
    return
  }

  errorMessage.value = null
  processing.value = true

  try {
    const options = await requestPasskeyChallenge<PublicKeyCredentialCreationOptionsJSON>(
      props.challengeUrl
    )
    const response = await createPasskeyResponse(options)

    if (!response) {
      processing.value = false
      return
    }

    router.post(
      props.registerUrl,
      {
        response: {
          id: response.id,
          rawId: response.rawId,
          type: response.type,
          response: {
            clientDataJSON: response.response.clientDataJSON,
            attestationObject: response.response.attestationObject,
            ...(response.response.transports ? { transports: response.response.transports } : {}),
          },
          clientExtensionResults: {},
        },
      },
      {
        onFinish: () => {
          processing.value = false
        },
      }
    )
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to register passkey. Try again.'
    processing.value = false
  }
}
</script>

<template>
  <Head title="Passkey setup — poesia.pics" />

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

      <p class="field-caption desktop-only">One-time passkey enrollment.</p>
    </aside>

    <main class="auth-column">
      <div v-if="valid && account" class="auth-card">
        <p class="eyebrow">Admin setup</p>
        <h1 class="auth-title">Register your passkey</h1>
        <p class="auth-lead">
          This one-time link registers a passkey for
          <strong>{{ account.email }}</strong><span v-if="account.fullName">
            ({{ account.fullName }})</span
          >
          and signs you into the admin panel immediately.
        </p>

        <p v-if="!supported" class="inline-alert" role="alert">
          This browser does not support WebAuthn passkeys. Open this link in a browser that supports
          passkeys.
        </p>

        <p v-if="errorMessage" class="inline-alert" role="alert">
          {{ errorMessage }}
        </p>

        <div class="auth-actions">
          <button
            type="button"
            class="primary-btn"
            :disabled="processing || !supported"
            @click="registerPasskey"
          >
            <LucideIcon name="key-round" :size="16" :stroke-width="1.8" />
            <span>{{ processing ? 'Waiting for passkey…' : 'Register passkey' }}</span>
          </button>
        </div>

        <footer class="auth-note">
          <p>
            Once completed, this link is invalidated immediately. You can add backup passkeys later
            from the Passkeys tab.
          </p>
          <Link route="admin.login" class="back-link">
            <LucideIcon name="arrow-left" :size="14" :stroke-width="1.8" />
            <span>Go to admin sign in</span>
          </Link>
        </footer>
      </div>

      <div v-else class="auth-card">
        <p class="eyebrow">Admin setup</p>
        <h1 class="auth-title">Setup link expired</h1>
        <p class="auth-lead">
          This passkey setup link is invalid, expired, or has already been used. Run
          <code>node ace admin:setup</code> on the server to issue a fresh one-time link.
        </p>

        <footer class="auth-note">
          <Link route="admin.login" class="back-link">
            <LucideIcon name="arrow-left" :size="14" :stroke-width="1.8" />
            <span>Go to admin sign in</span>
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

.auth-lead strong {
  color: var(--ink);
  font-weight: 500;
}

.auth-lead code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  color: var(--ink);
  background: #f5f5f5;
  padding: 2px 6px;
  border-radius: 3px;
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
