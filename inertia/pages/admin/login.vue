<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser'
import { urlFor } from '~/client'
import AdminAuthShell from '~/components/admin_auth_shell.vue'
import LucideIcon from '~/components/lucide_icon.vue'
import DefaultLayout from '~/layouts/default.vue'
import { createLoginResponse, isPasskeySupported, requestPasskeyChallenge } from '~/utils/passkeys'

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
  <AdminAuthShell title="Admin sign in — poesia.pics" caption="Private editorial desk.">
    <p class="eyebrow">Admin panel</p>
    <h1 class="auth-title">Sign in with a passkey</h1>
    <p class="auth-lead">
      Use your device passkey (Touch ID, Face ID, security key, or password manager) to open the
      poesia.pics admin panel.
    </p>

    <p v-if="!supported" class="inline-alert" role="alert">
      This browser does not support WebAuthn passkeys. Try a modern browser with passkey support.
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
  </AdminAuthShell>
</template>
