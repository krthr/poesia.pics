<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { router } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser'
import type { Data } from '@generated/data'
import AdminAuthShell from '~/components/admin_auth_shell.vue'
import LucideIcon from '~/components/lucide_icon.vue'
import DefaultLayout from '~/layouts/default.vue'
import {
  createPasskeyResponse,
  isPasskeySupported,
  requestPasskeyChallenge,
} from '~/utils/passkeys'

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
  <AdminAuthShell title="Passkey setup — poesia.pics" caption="One-time passkey enrollment.">
    <template v-if="valid && account">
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
    </template>

    <template v-else>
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
    </template>
  </AdminAuthShell>
</template>
