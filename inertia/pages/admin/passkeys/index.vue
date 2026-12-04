<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Form, useRouter } from '@adonisjs/inertia/vue'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser'
import type { Data } from '@generated/data'
import { urlFor } from '~/client'
import LucideIcon from '~/components/lucide_icon.vue'
import AdminLayout from '~/layouts/admin.vue'
import {
  createPasskeyResponse,
  isPasskeySupported,
  requestPasskeyChallenge,
} from '~/utils/passkeys'

defineOptions({ layout: AdminLayout })

defineProps<{
  passkeys: Data.Passkey[]
}>()

const router = useRouter()
const adding = ref(false)
const supported = ref(true)
const errorMessage = ref<string | null>(null)
const editingId = ref<string | null>(null)
const confirmingDeleteId = ref<string | null>(null)

onMounted(() => {
  supported.value = isPasskeySupported()
})

async function addPasskey() {
  if (adding.value) {
    return
  }

  errorMessage.value = null
  adding.value = true

  try {
    const options = await requestPasskeyChallenge<PublicKeyCredentialCreationOptionsJSON>(
      urlFor('admin.passkey_registration_challenges.store')
    )
    const response = await createPasskeyResponse(options)

    if (!response) {
      adding.value = false
      return
    }

    router.post(
      { route: 'admin.passkeys.store' },
      { response },
      {
        preserveScroll: true,
        onFinish: () => {
          adding.value = false
        },
      }
    )
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to add passkey. Try again.'
    adding.value = false
  }
}
</script>

<template>
  <Head title="Passkeys — Admin — poesia.pics" />

  <div class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">Account security</p>
        <h1 class="page-title">Passkeys</h1>
        <p class="page-lead">
          Manage the passkeys that can sign in to your admin account. Adding a second passkey on
          another device or password manager gives you a backup.
        </p>
      </div>

      <button
        type="button"
        class="primary-btn"
        :disabled="adding || !supported"
        @click="addPasskey"
      >
        <LucideIcon name="plus" :size="15" :stroke-width="1.8" />
        <span>{{ adding ? 'Waiting for passkey…' : 'Add passkey' }}</span>
      </button>
    </header>

    <p v-if="!supported" class="inline-alert" role="alert">
      This browser does not support WebAuthn passkeys.
    </p>

    <p v-if="errorMessage" class="inline-alert" role="alert">
      {{ errorMessage }}
    </p>

    <section class="panel">
      <div v-if="passkeys.length === 0" class="empty-state">
        <p class="empty-title">No passkeys registered yet</p>
        <p class="empty-body">Add a passkey now so you can sign in from this device.</p>
      </div>

      <ul v-else class="passkey-list">
        <li
          v-for="passkey in passkeys"
          :key="passkey.identifier"
          class="passkey-item"
          data-testid="passkey-row"
        >
          <div class="passkey-main">
            <div class="passkey-icon">
              <LucideIcon name="key-round" :size="18" :stroke-width="1.7" />
            </div>

            <div class="passkey-info">
              <Form
                v-if="editingId === passkey.identifier"
                v-slot="{ errors, processing }"
                route="admin.passkeys.update"
                :params="{ id: passkey.identifier }"
                :error-bag="`rename-${passkey.identifier}`"
                :options="{ preserveScroll: true }"
                class="rename-form"
                @success="editingId = null"
              >
                <div class="rename-fields">
                  <label :for="`passkey-name-${passkey.identifier}`" class="sr-only">
                    Passkey name
                  </label>
                  <input
                    :id="`passkey-name-${passkey.identifier}`"
                    name="name"
                    type="text"
                    :value="passkey.name"
                    maxlength="100"
                    required
                    class="text-input"
                  />
                  <button type="submit" class="primary-btn-sm" :disabled="processing">
                    {{ processing ? 'Saving…' : 'Save' }}
                  </button>
                  <button type="button" class="action-btn" @click="editingId = null">Cancel</button>
                </div>
                <p v-if="errors.name" class="field-error" role="alert">{{ errors.name }}</p>
              </Form>

              <template v-else>
                <div class="passkey-heading">
                  <strong class="passkey-name">{{ passkey.name }}</strong>
                  <span class="device-pill">
                    {{ passkey.backedUp ? 'Synced' : 'Single device' }}
                  </span>
                </div>
                <p class="passkey-meta">
                  Added {{ passkey.createdAt.formatted }}
                  ·
                  {{
                    passkey.lastUsedAt ? `Last used ${passkey.lastUsedAt.formatted}` : 'Never used'
                  }}
                </p>
              </template>
            </div>
          </div>

          <div v-if="editingId !== passkey.identifier" class="passkey-actions">
            <button type="button" class="action-btn" @click="editingId = passkey.identifier">
              <LucideIcon name="pencil" :size="13" :stroke-width="1.8" />
              <span>Rename</span>
            </button>

            <template v-if="confirmingDeleteId === passkey.identifier">
              <Form
                v-slot="{ processing }"
                route="admin.passkeys.destroy"
                :params="{ id: passkey.identifier }"
                :options="{ preserveScroll: true }"
                @success="confirmingDeleteId = null"
              >
                <button type="submit" class="action-btn is-danger-solid" :disabled="processing">
                  Confirm remove
                </button>
              </Form>
              <button type="button" class="action-btn" @click="confirmingDeleteId = null">
                Cancel
              </button>
            </template>

            <button
              v-else
              type="button"
              class="action-btn is-danger"
              :disabled="passkeys.length <= 1"
              :title="
                passkeys.length <= 1
                  ? 'Add another passkey before removing your only one'
                  : 'Remove passkey'
              "
              @click="confirmingDeleteId = passkey.identifier"
            >
              <LucideIcon name="trash-2" :size="13" :stroke-width="1.8" />
              <span>Remove</span>
            </button>
          </div>
        </li>
      </ul>
    </section>

    <aside class="recovery-note">
      <h2 class="recovery-title">Recovery</h2>
      <p class="recovery-body">
        If you ever lose access to all registered passkeys, run
        <code>node ace admin:setup</code> on the server to print a one-time signed link and enroll a
        replacement passkey.
      </p>
    </aside>
  </div>
</template>

<style scoped>
.admin-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.eyebrow {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--ink-soft);
}

.page-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 40px;
  line-height: 1.1;
}

.page-lead {
  margin: 8px 0 0;
  max-width: 60ch;
  font-size: 14px;
  line-height: 1.6;
  color: var(--ink-muted);
}

.primary-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 4px;
  background: var(--ink);
  color: #ffffff;
  font-size: 14px;
  font-weight: 500;
  transition: opacity 150ms ease;
}

.primary-btn:hover:not(:disabled) {
  opacity: 0.88;
}

.primary-btn:disabled {
  background: var(--btn-disabled);
  color: var(--surface);
}

.inline-alert {
  margin: 0;
  padding: 12px 14px;
  border-radius: 4px;
  border: 1px solid rgba(153, 27, 27, 0.25);
  color: #991b1b;
  font-size: 14px;
}

.panel {
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 4px 24px;
}

.empty-state {
  padding: 40px 0;
  text-align: center;
}

.empty-title {
  margin: 0 0 6px;
  font-family: var(--font-serif);
  font-size: 22px;
}

.empty-body {
  margin: 0;
  font-size: 14px;
  color: var(--ink-soft);
}

.passkey-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.passkey-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 0;
  border-top: 1px solid var(--border);
  flex-wrap: wrap;
}

.passkey-item:first-child {
  border-top: 0;
}

.passkey-main {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  flex: 1;
}

.passkey-icon {
  width: 38px;
  height: 38px;
  border-radius: 4px;
  border: 1px solid var(--border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-muted);
  flex-shrink: 0;
}

.passkey-info {
  min-width: 0;
  flex: 1;
}

.passkey-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.passkey-name {
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
}

.device-pill {
  font-size: 11px;
  color: var(--ink-muted);
  background: #f5f5f5;
  padding: 2px 7px;
  border-radius: 3px;
}

.passkey-meta {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--ink-soft);
}

.rename-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rename-fields {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.text-input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 13px;
  color: var(--ink);
  min-width: 220px;
}

.primary-btn-sm {
  height: 34px;
  padding: 0 12px;
  border-radius: 4px;
  background: var(--ink);
  color: #ffffff;
  font-size: 12px;
  font-weight: 500;
}

.field-error {
  margin: 0;
  font-size: 12px;
  color: #991b1b;
}

.passkey-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 4px;
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--ink);
  transition: border-color 150ms ease;
}

.action-btn:hover:not(:disabled) {
  border-color: var(--ink);
}

.action-btn:disabled {
  opacity: 0.45;
}

.action-btn.is-danger {
  color: #991b1b;
  border-color: rgba(153, 27, 27, 0.25);
}

.action-btn.is-danger:hover:not(:disabled) {
  border-color: #991b1b;
}

.action-btn.is-danger-solid {
  background: #991b1b;
  border-color: #991b1b;
  color: #ffffff;
}

.recovery-note {
  border-top: 1px solid var(--border);
  padding-top: 20px;
}

.recovery-title {
  margin: 0 0 6px;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 20px;
}

.recovery-body {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-muted);
}

.recovery-body code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  color: var(--ink);
  background: #f5f5f5;
  padding: 2px 6px;
  border-radius: 3px;
}
</style>
