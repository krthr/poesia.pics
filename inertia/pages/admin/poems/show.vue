<script setup lang="ts">
import { ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Form, Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import LucideIcon from '~/components/lucide_icon.vue'
import AdminLayout from '~/layouts/admin.vue'
import Guard from '~/utils/permissions.vue'

defineOptions({ layout: AdminLayout })

defineProps<{
  poem: Data.Poem.Variants['forAdminDetail']
}>()

const confirmingDelete = ref(false)
</script>

<template>
  <Head :title="`${poem.title || poem.slug} — Poems — Admin — poesia.pics`" />

  <div class="admin-page">
    <nav class="breadcrumb">
      <Link route="admin.poems.index" class="back-link">
        <LucideIcon name="arrow-left" :size="14" :stroke-width="1.8" />
        <span>All poems</span>
      </Link>
    </nav>

    <header class="page-header">
      <div>
        <div class="title-meta">
          <span class="slug-tag">{{ poem.slug }}</span>
          <span class="status-pill" :class="poem.status === 'active' ? 'is-active' : 'is-expired'">
            {{ poem.status }}
          </span>
        </div>
        <h1 class="page-title">{{ poem.title || 'Expired poem' }}</h1>
      </div>

      <div class="header-actions">
        <a
          v-if="poem.status === 'active'"
          :href="poem.publicPath"
          target="_blank"
          rel="noopener noreferrer"
          class="secondary-btn"
        >
          <span>Open public page</span>
          <LucideIcon name="external-link" :size="14" :stroke-width="1.8" />
        </a>

        <Guard for="admin:poem.expire">
          <Form
            v-if="poem.status === 'active'"
            v-slot="{ processing }"
            route="admin.poem_expirations.store"
            :params="{ id: poem.id }"
            :options="{ preserveScroll: true }"
          >
            <button type="submit" class="secondary-btn" :disabled="processing">
              <LucideIcon name="clock" :size="14" :stroke-width="1.8" />
              <span>{{ processing ? 'Expiring…' : 'Expire now' }}</span>
            </button>
          </Form>
        </Guard>

        <Guard for="admin:poem.delete">
          <template v-if="confirmingDelete">
            <Form v-slot="{ processing }" route="admin.poems.destroy" :params="{ id: poem.id }">
              <button type="submit" class="danger-solid-btn" :disabled="processing">
                <LucideIcon name="trash-2" :size="14" :stroke-width="1.8" />
                <span>{{ processing ? 'Deleting…' : 'Confirm permanent delete' }}</span>
              </button>
            </Form>
            <button type="button" class="secondary-btn" @click="confirmingDelete = false">
              Cancel
            </button>
          </template>
          <button v-else type="button" class="danger-btn" @click="confirmingDelete = true">
            <LucideIcon name="trash-2" :size="14" :stroke-width="1.8" />
            <span>Delete poem</span>
          </button>
        </Guard>
      </div>
    </header>

    <div class="detail-grid">
      <section class="panel content-panel">
        <div v-if="poem.photoUrl" class="photo-preview-wrap">
          <img
            :src="poem.photoUrl"
            :alt="poem.title || poem.slug"
            class="photo-preview"
            :width="poem.photoWidth ?? undefined"
            :height="poem.photoHeight ?? undefined"
          />
        </div>
        <div v-else class="photo-removed">Photo removed (poem expired or no photo stored).</div>

        <div v-if="poem.stanzas.length > 0" class="poem-stanzas">
          <p v-for="(stanza, index) in poem.stanzas" :key="index" class="stanza">
            {{ stanza }}
          </p>
        </div>
        <p v-else class="empty-body">Poem text was cleared when this poem expired.</p>
      </section>

      <aside class="panel meta-panel">
        <h2 class="panel-title">Metadata</h2>
        <dl class="meta-list">
          <div class="meta-row">
            <dt>ID</dt>
            <dd>{{ poem.id }}</dd>
          </div>
          <div class="meta-row">
            <dt>Slug</dt>
            <dd class="mono">{{ poem.slug }}</dd>
          </div>
          <div class="meta-row">
            <dt>Mood</dt>
            <dd>{{ poem.moodLabel }} ({{ poem.mood }})</dd>
          </div>
          <div class="meta-row">
            <dt>Language</dt>
            <dd class="upper">{{ poem.locale }}</dd>
          </div>
          <div class="meta-row">
            <dt>AI model</dt>
            <dd class="mono">{{ poem.model || '—' }}</dd>
          </div>
          <div class="meta-row">
            <dt>Created</dt>
            <dd>{{ poem.createdAt.formatted }}</dd>
          </div>
          <div class="meta-row">
            <dt>Expires</dt>
            <dd>{{ poem.expiresAt.formatted }}</dd>
          </div>
          <div class="meta-row">
            <dt>Expired at</dt>
            <dd>{{ poem.expiredAt ? poem.expiredAt.formatted : '—' }}</dd>
          </div>
          <div class="meta-row">
            <dt>Palette</dt>
            <dd class="swatches">
              <span
                class="swatch"
                :style="{ background: poem.palette.colorA }"
                :title="poem.palette.colorA"
              />
              <span
                class="swatch"
                :style="{ background: poem.palette.colorB }"
                :title="poem.palette.colorB"
              />
              <span
                class="swatch"
                :style="{ background: poem.palette.colorC }"
                :title="poem.palette.colorC"
              />
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.admin-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--ink-muted);
}

.back-link:hover {
  color: var(--ink);
}

.page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.title-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.slug-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  color: var(--ink-soft);
}

.status-pill {
  display: inline-block;
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 3px;
  text-transform: capitalize;
}

.status-pill.is-active {
  background: #f2f7f2;
  color: #166534;
}

.status-pill.is-expired {
  background: #f5f5f5;
  color: var(--ink-muted);
}

.page-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 38px;
  line-height: 1.1;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.secondary-btn,
.danger-btn,
.danger-solid-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 500;
  transition:
    border-color 150ms ease,
    opacity 150ms ease;
}

.secondary-btn {
  border: 1px solid var(--border);
  color: var(--ink);
}

.secondary-btn:hover:not(:disabled) {
  border-color: var(--ink);
}

.danger-btn {
  border: 1px solid rgba(153, 27, 27, 0.25);
  color: #991b1b;
}

.danger-btn:hover:not(:disabled) {
  border-color: #991b1b;
}

.danger-solid-btn {
  background: #991b1b;
  color: #ffffff;
}

.danger-solid-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(260px, 1fr);
  gap: 20px;
  align-items: start;
}

.panel {
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 24px;
}

.content-panel {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.photo-preview-wrap {
  background: #fafafa;
  border-radius: 3px;
  overflow: hidden;
  display: flex;
  justify-content: center;
}

.photo-preview {
  display: block;
  max-width: 100%;
  max-height: 460px;
  width: auto;
  height: auto;
  object-fit: contain;
}

.photo-removed {
  padding: 24px;
  background: #fafafa;
  border-radius: 3px;
  font-size: 13px;
  color: var(--ink-soft);
  text-align: center;
}

.poem-stanzas {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.stanza {
  margin: 0;
  white-space: pre-line;
  font-family: var(--font-serif);
  font-size: 20px;
  line-height: 1.6;
  color: var(--ink);
}

.empty-body {
  margin: 0;
  font-size: 14px;
  color: var(--ink-soft);
}

.panel-title {
  margin: 0 0 16px;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 24px;
}

.meta-list {
  margin: 0;
  display: flex;
  flex-direction: column;
}

.meta-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  padding: 10px 0;
  border-top: 1px solid var(--border);
  font-size: 13px;
}

.meta-row:first-child {
  border-top: 0;
  padding-top: 0;
}

.meta-row dt {
  color: var(--ink-soft);
  flex-shrink: 0;
}

.meta-row dd {
  margin: 0;
  color: var(--ink);
  text-align: right;
  word-break: break-word;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
}

.upper {
  text-transform: uppercase;
}

.swatches {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.swatch {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.12);
}

@media (max-width: 860px) {
  .detail-grid {
    grid-template-columns: 1fr;
  }
}
</style>
