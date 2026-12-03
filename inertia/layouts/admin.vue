<script setup lang="ts">
import { computed } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import { Form, Link } from '@adonisjs/inertia/vue'
import DefaultLayout from '~/layouts/default.vue'
import LucideIcon from '~/components/lucide_icon.vue'
import Guard from '~/utils/permissions.vue'

const page = usePage()

const currentPath = computed(() => {
  const path = page.url.split('?')[0] || ''
  return path.replace(/\/+$/, '') || '/'
})

const isDashboard = computed(() => currentPath.value === '/admin')
const isPoems = computed(() => currentPath.value.startsWith('/admin/poems'))
const isPasskeys = computed(() => currentPath.value.startsWith('/admin/passkeys'))
</script>

<template>
  <DefaultLayout>
    <Head>
      <meta head-key="robots" name="robots" content="noindex, nofollow" />
    </Head>

    <div class="admin-shell">
      <header class="admin-header">
        <div class="admin-header-inner">
          <div class="admin-brand">
            <Link route="admin.dashboard" class="wordmark">poesia.pics</Link>
            <span class="admin-badge">Admin</span>
          </div>

          <nav class="admin-nav" aria-label="Admin navigation">
            <Guard for="admin:panel.access">
              <Link
                route="admin.dashboard"
                class="admin-nav-link"
                :class="{ 'is-active': isDashboard }"
                :aria-current="isDashboard ? 'page' : undefined"
              >
                Overview
              </Link>
            </Guard>

            <Guard for="admin:poem.view">
              <Link
                route="admin.poems.index"
                class="admin-nav-link"
                :class="{ 'is-active': isPoems }"
                :aria-current="isPoems ? 'page' : undefined"
              >
                Poems
              </Link>
            </Guard>

            <Guard for="admin:passkey.manage">
              <Link
                route="admin.passkeys.index"
                class="admin-nav-link"
                :class="{ 'is-active': isPasskeys }"
                :aria-current="isPasskeys ? 'page' : undefined"
              >
                Passkeys
              </Link>
            </Guard>
          </nav>

          <div class="admin-account">
            <Link route="home" class="admin-site-link">
              <span>View site</span>
              <LucideIcon name="external-link" :size="13" :stroke-width="1.8" />
            </Link>

            <span v-if="page.props.user" class="admin-user-email">
              {{ page.props.user.email }}
            </span>

            <Form v-slot="{ processing }" route="admin.sessions.destroy">
              <button type="submit" class="admin-signout-btn" :disabled="processing">
                <LucideIcon name="log-out" :size="14" :stroke-width="1.8" />
                <span>Sign out</span>
              </button>
            </Form>
          </div>
        </div>
      </header>

      <main class="admin-main">
        <slot />
      </main>
    </div>
  </DefaultLayout>
</template>

<style scoped>
.admin-shell {
  min-height: 100dvh;
  background: var(--surface);
  color: var(--ink);
  display: flex;
  flex-direction: column;
}

.admin-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
}

.admin-header-inner {
  max-width: 1120px;
  margin: 0 auto;
  padding: 16px 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}

.admin-brand {
  display: inline-flex;
  align-items: baseline;
  gap: 10px;
}

.wordmark {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: 24px;
  line-height: 1;
  color: var(--ink);
}

.admin-badge {
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-muted);
  border: 1px solid var(--border);
  border-radius: 3px;
  padding: 2px 6px;
}

.admin-nav {
  display: flex;
  align-items: center;
  gap: 20px;
}

.admin-nav-link {
  font-size: 14px;
  color: var(--ink-soft);
  padding: 4px 0;
  border-bottom: 1px solid transparent;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.admin-nav-link:hover {
  color: var(--ink);
}

.admin-nav-link.is-active {
  color: var(--ink);
  font-weight: 500;
  border-bottom-color: var(--ink);
}

.admin-account {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-left: auto;
}

.admin-site-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: var(--ink-soft);
  transition: color 150ms ease;
}

.admin-site-link:hover {
  color: var(--ink);
}

.admin-user-email {
  font-size: 13px;
  color: var(--ink-muted);
}

.admin-signout-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--ink);
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  transition:
    border-color 150ms ease,
    background 150ms ease;
}

.admin-signout-btn:hover {
  border-color: var(--ink);
}

.admin-main {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 40px 28px 80px;
  flex: 1;
}

@media (max-width: 760px) {
  .admin-header-inner {
    padding: 14px 18px;
    gap: 12px;
  }

  .admin-user-email {
    display: none;
  }

  .admin-main {
    padding: 28px 18px 64px;
  }
}
</style>
