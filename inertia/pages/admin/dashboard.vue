<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import LucideIcon from '~/components/lucide_icon.vue'
import AdminLayout from '~/layouts/admin.vue'
import Guard from '~/utils/permissions.vue'

defineOptions({ layout: AdminLayout })

defineProps<{
  stats: {
    totalPoems: number
    activePoems: number
    expiredPoems: number
    poemsLast24h: number
    passkeysCount: number
    moodBreakdown: Array<{ id: string; label: string; count: number }>
    localeBreakdown: Array<{ code: 'es' | 'en'; label: string; count: number }>
  }
  recentPoems: Array<Data.Poem.Variants['forAdminList']>
}>()
</script>

<template>
  <Head title="Overview — Admin — poesia.pics" />

  <div class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">Overview</p>
        <h1 class="page-title">Editorial desk</h1>
      </div>

      <div class="header-actions">
        <Guard for="admin:poem.view">
          <Link route="admin.poems.index" class="secondary-btn">Browse all poems</Link>
        </Guard>
        <Guard for="admin:passkey.manage">
          <Link route="admin.passkeys.index" class="primary-btn">
            <LucideIcon name="key-round" :size="15" :stroke-width="1.8" />
            <span>Manage passkeys</span>
          </Link>
        </Guard>
      </div>
    </header>

    <section class="stats-grid" aria-label="Overview statistics">
      <div class="stat-card" data-testid="stat-active-poems">
        <span class="stat-label">Active poems</span>
        <strong class="stat-value">{{ stats.activePoems }}</strong>
        <span class="stat-note">Currently live within their 24h window</span>
      </div>

      <div class="stat-card" data-testid="stat-poems-last-24h">
        <span class="stat-label">Created in 24h</span>
        <strong class="stat-value">{{ stats.poemsLast24h }}</strong>
        <span class="stat-note">Recent poem generations</span>
      </div>

      <div class="stat-card" data-testid="stat-total-poems">
        <span class="stat-label">Total poems</span>
        <strong class="stat-value">{{ stats.totalPoems }}</strong>
        <span class="stat-note">{{ stats.expiredPoems }} expired</span>
      </div>

      <div class="stat-card" data-testid="stat-passkeys">
        <span class="stat-label">Passkeys</span>
        <strong class="stat-value">{{ stats.passkeysCount }}</strong>
        <span class="stat-note">Registered for this admin account</span>
      </div>
    </section>

    <section class="split-grid">
      <div class="panel">
        <h2 class="panel-title">By mood</h2>
        <ul class="breakdown-list">
          <li v-for="item in stats.moodBreakdown" :key="item.id" class="breakdown-row">
            <span class="breakdown-label">{{ item.label }}</span>
            <span class="breakdown-count">{{ item.count }}</span>
          </li>
        </ul>
      </div>

      <div class="panel">
        <h2 class="panel-title">By language</h2>
        <ul class="breakdown-list">
          <li v-for="item in stats.localeBreakdown" :key="item.code" class="breakdown-row">
            <span class="breakdown-label">{{ item.label }}</span>
            <span class="breakdown-count">{{ item.count }}</span>
          </li>
        </ul>
      </div>
    </section>

    <Guard for="admin:poem.view">
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">Recent poems</h2>
          <Link route="admin.poems.index" class="inline-link">View all</Link>
        </div>

        <p v-if="recentPoems.length === 0" class="empty-state">No poems have been generated yet.</p>

        <div v-else class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Title / Slug</th>
                <th>Mood</th>
                <th>Locale</th>
                <th>Status</th>
                <th>Created</th>
                <th class="col-actions">Inspect</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="poem in recentPoems" :key="poem.id">
                <td>
                  <div class="cell-title">{{ poem.title || 'Expired poem' }}</div>
                  <div class="cell-sub">{{ poem.slug }}</div>
                </td>
                <td>{{ poem.moodLabel }}</td>
                <td class="cell-upper">{{ poem.locale }}</td>
                <td>
                  <span
                    class="status-pill"
                    :class="poem.status === 'active' ? 'is-active' : 'is-expired'"
                  >
                    {{ poem.status }}
                  </span>
                </td>
                <td class="cell-muted">{{ poem.createdAt.formatted }}</td>
                <td class="col-actions">
                  <Link route="admin.poems.show" :params="{ id: poem.id }" class="row-action-link">
                    Inspect
                  </Link>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </Guard>
  </div>
</template>

<style scoped>
.admin-page {
  display: flex;
  flex-direction: column;
  gap: 32px;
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
  letter-spacing: -0.01em;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.primary-btn,
.secondary-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 4px;
  font-size: 14px;
  font-weight: 500;
  transition:
    opacity 150ms ease,
    border-color 150ms ease;
}

.primary-btn {
  background: var(--ink);
  color: #ffffff;
}

.primary-btn:hover {
  opacity: 0.88;
}

.secondary-btn {
  border: 1px solid var(--border);
  color: var(--ink);
}

.secondary-btn:hover {
  border-color: var(--ink);
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.stat-card {
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stat-label {
  font-size: 13px;
  color: var(--ink-soft);
}

.stat-value {
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 38px;
  line-height: 1.05;
  color: var(--ink);
}

.stat-note {
  font-size: 12px;
  color: var(--ink-muted);
}

.split-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.panel {
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.panel-title {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 24px;
  line-height: 1.2;
}

.inline-link {
  font-size: 13px;
  color: var(--ink-muted);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.inline-link:hover {
  color: var(--ink);
}

.breakdown-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.breakdown-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-top: 1px solid var(--border);
  font-size: 14px;
}

.breakdown-row:first-child {
  border-top: 0;
  padding-top: 0;
}

.breakdown-label {
  color: var(--ink-muted);
}

.breakdown-count {
  font-weight: 500;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.empty-state {
  margin: 0;
  padding: 16px 0;
  font-size: 14px;
  color: var(--ink-soft);
}

.table-wrap {
  width: 100%;
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.data-table th {
  text-align: left;
  font-weight: 500;
  font-size: 12px;
  color: var(--ink-soft);
  padding: 0 12px 10px 0;
  border-bottom: 1px solid var(--border);
}

.data-table td {
  padding: 12px 12px 12px 0;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.data-table tbody tr:last-child td {
  border-bottom: 0;
}

.cell-title {
  font-weight: 500;
  color: var(--ink);
}

.cell-sub {
  font-size: 12px;
  color: var(--ink-soft);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.cell-upper {
  text-transform: uppercase;
  font-size: 12px;
  color: var(--ink-muted);
}

.cell-muted {
  color: var(--ink-muted);
  white-space: nowrap;
}

.col-actions {
  text-align: right;
  padding-right: 0 !important;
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

.row-action-link {
  font-size: 13px;
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 900px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .split-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 520px) {
  .stats-grid {
    grid-template-columns: 1fr;
  }

  .page-title {
    font-size: 32px;
  }
}
</style>
