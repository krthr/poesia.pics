<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Form, Link, useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import LucideIcon from '~/components/lucide_icon.vue'
import { useI18n } from '~/composables/use_i18n'
import AdminLayout from '~/layouts/admin.vue'
import type { Paginated } from '~/types'
import Guard from '~/utils/permissions.vue'
import { MOODS } from '#shared/moods'

defineOptions({ layout: AdminLayout })

const props = defineProps<{
  poems: Paginated<Data.Poem.Variants['forAdminList']>
  filters: {
    status: 'active' | 'expired' | null
    mood: string | null
    locale: 'es' | 'en' | null
    q: string | null
  }
}>()

const router = useRouter()
const { t } = useI18n()
const searchInput = ref(props.filters.q ?? '')
const confirmingDeleteId = ref<number | null>(null)

watch(
  () => props.filters.q,
  (value) => {
    searchInput.value = value ?? ''
  }
)

const activeFilterQs = computed(() => ({
  ...(props.filters.status ? { status: props.filters.status } : {}),
  ...(props.filters.mood ? { mood: props.filters.mood } : {}),
  ...(props.filters.locale ? { locale: props.filters.locale } : {}),
  ...(props.filters.q ? { q: props.filters.q } : {}),
}))

const hasActiveFilters = computed(() =>
  Boolean(props.filters.status || props.filters.mood || props.filters.locale || props.filters.q)
)

function applyFilters(overrides: Partial<typeof props.filters>) {
  const merged = {
    status: overrides.status !== undefined ? overrides.status : props.filters.status,
    mood: overrides.mood !== undefined ? overrides.mood : props.filters.mood,
    locale: overrides.locale !== undefined ? overrides.locale : props.filters.locale,
    q: overrides.q !== undefined ? overrides.q : searchInput.value.trim() || null,
  }

  router.get(
    { route: 'admin.poems.index' },
    {
      ...(merged.status ? { status: merged.status } : {}),
      ...(merged.mood ? { mood: merged.mood } : {}),
      ...(merged.locale ? { locale: merged.locale } : {}),
      ...(merged.q ? { q: merged.q } : {}),
    },
    { preserveState: true, replace: true }
  )
}

function submitSearch() {
  applyFilters({ q: searchInput.value.trim() || null })
}

function onMoodChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  applyFilters({ mood: value || null })
}

function onLocaleChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value as 'es' | 'en' | ''
  applyFilters({ locale: value || null })
}
</script>

<template>
  <Head title="Poems — Admin — poesia.pics" />

  <div class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">Moderation</p>
        <h1 class="page-title">Poems</h1>
      </div>
      <p class="count-summary">{{ poems.metadata.total }} matching</p>
    </header>

    <section class="filters-bar" aria-label="Filter poems">
      <div class="status-tabs" role="tablist" aria-label="Filter by status">
        <Link
          route="admin.poems.index"
          :qs="{
            ...(filters.mood ? { mood: filters.mood } : {}),
            ...(filters.locale ? { locale: filters.locale } : {}),
            ...(filters.q ? { q: filters.q } : {}),
          }"
          class="tab-link"
          :class="{ 'is-active': !filters.status }"
        >
          All
        </Link>
        <Link
          route="admin.poems.index"
          :qs="{
            status: 'active',
            ...(filters.mood ? { mood: filters.mood } : {}),
            ...(filters.locale ? { locale: filters.locale } : {}),
            ...(filters.q ? { q: filters.q } : {}),
          }"
          class="tab-link"
          :class="{ 'is-active': filters.status === 'active' }"
        >
          Active
        </Link>
        <Link
          route="admin.poems.index"
          :qs="{
            status: 'expired',
            ...(filters.mood ? { mood: filters.mood } : {}),
            ...(filters.locale ? { locale: filters.locale } : {}),
            ...(filters.q ? { q: filters.q } : {}),
          }"
          class="tab-link"
          :class="{ 'is-active': filters.status === 'expired' }"
        >
          Expired
        </Link>
      </div>

      <div class="filter-controls">
        <label class="sr-only" for="filter-mood">Mood</label>
        <select
          id="filter-mood"
          class="select-input"
          :value="filters.mood ?? ''"
          @change="onMoodChange"
        >
          <option value="">All moods</option>
          <option v-for="mood in MOODS" :key="mood.id" :value="mood.id">
            {{ t(`moods.${mood.id}.label`) }}
          </option>
        </select>

        <label class="sr-only" for="filter-locale">Language</label>
        <select
          id="filter-locale"
          class="select-input"
          :value="filters.locale ?? ''"
          @change="onLocaleChange"
        >
          <option value="">All languages</option>
          <option value="es">Español (es)</option>
          <option value="en">English (en)</option>
        </select>

        <form class="search-form" @submit.prevent="submitSearch">
          <label class="sr-only" for="poem-search">Search slug or title</label>
          <input
            id="poem-search"
            v-model="searchInput"
            type="search"
            class="text-input"
            placeholder="Search slug or title…"
          />
          <button type="submit" class="secondary-btn">
            <LucideIcon name="search" :size="14" :stroke-width="1.8" />
            <span>Search</span>
          </button>
        </form>

        <Link v-if="hasActiveFilters" route="admin.poems.index" class="clear-link"> Reset </Link>
      </div>
    </section>

    <section class="panel">
      <div v-if="poems.data.length === 0" class="empty-state">
        <p class="empty-title">No poems found</p>
        <p class="empty-body">
          {{
            hasActiveFilters
              ? 'No poems match your current filters.'
              : 'Poems generated on poesia.pics will appear here.'
          }}
        </p>
      </div>

      <div v-else class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Title / Slug</th>
              <th>Mood</th>
              <th>Locale</th>
              <th>Status</th>
              <th>Created</th>
              <th>Expires</th>
              <th class="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="poem in poems.data" :key="poem.id" data-testid="admin-poem-row">
              <td>
                <Link route="admin.poems.show" :params="{ id: poem.id }" class="title-link">
                  {{ poem.title || 'Expired poem' }}
                </Link>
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
              <td class="cell-muted">{{ poem.expiresAt.formatted }}</td>
              <td class="col-actions">
                <div class="row-actions">
                  <Link route="admin.poems.show" :params="{ id: poem.id }" class="action-btn">
                    Inspect
                  </Link>

                  <Guard for="admin:poem.expire">
                    <Form
                      v-if="poem.status === 'active'"
                      v-slot="{ processing }"
                      route="admin.poem_expirations.store"
                      :params="{ id: poem.id }"
                      :options="{ preserveScroll: true }"
                    >
                      <button type="submit" class="action-btn" :disabled="processing">
                        Expire
                      </button>
                    </Form>
                  </Guard>

                  <Guard for="admin:poem.delete">
                    <template v-if="confirmingDeleteId === poem.id">
                      <Form
                        v-slot="{ processing }"
                        route="admin.poems.destroy"
                        :params="{ id: poem.id }"
                        :options="{ preserveScroll: true }"
                      >
                        <button
                          type="submit"
                          class="action-btn is-danger-solid"
                          :disabled="processing"
                        >
                          Confirm delete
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
                      @click="confirmingDeleteId = poem.id"
                    >
                      Delete
                    </button>
                  </Guard>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <nav v-if="poems.metadata.lastPage > 1" class="pagination" aria-label="Pagination">
      <Link
        v-if="poems.metadata.currentPage > 1"
        route="admin.poems.index"
        :qs="{ ...activeFilterQs, page: poems.metadata.currentPage - 1 }"
        class="secondary-btn"
      >
        Previous
      </Link>
      <span class="pagination-info">
        Page {{ poems.metadata.currentPage }} of {{ poems.metadata.lastPage }}
      </span>
      <Link
        v-if="poems.metadata.currentPage < poems.metadata.lastPage"
        route="admin.poems.index"
        :qs="{ ...activeFilterQs, page: poems.metadata.currentPage + 1 }"
        class="secondary-btn"
      >
        Next
      </Link>
    </nav>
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
  gap: 16px;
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

.count-summary {
  margin: 0;
  font-size: 13px;
  color: var(--ink-soft);
}

.filters-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.status-tabs {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: 4px;
  overflow: hidden;
}

.tab-link {
  padding: 8px 14px;
  font-size: 13px;
  color: var(--ink-muted);
  border-right: 1px solid var(--border);
  transition:
    background 150ms ease,
    color 150ms ease;
}

.tab-link:last-child {
  border-right: 0;
}

.tab-link:hover {
  color: var(--ink);
}

.tab-link.is-active {
  background: var(--ink);
  color: #ffffff;
}

.filter-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.select-input,
.text-input {
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
}

.text-input {
  width: 210px;
}

.search-form {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.secondary-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 13px;
  color: var(--ink);
  transition: border-color 150ms ease;
}

.secondary-btn:hover {
  border-color: var(--ink);
}

.clear-link {
  font-size: 13px;
  color: var(--ink-soft);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.clear-link:hover {
  color: var(--ink);
}

.panel {
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 8px 22px;
}

.empty-state {
  padding: 40px 0;
  text-align: center;
}

.empty-title {
  margin: 0 0 6px;
  font-family: var(--font-serif);
  font-size: 22px;
  color: var(--ink);
}

.empty-body {
  margin: 0;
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
  padding: 12px 12px 12px 0;
  border-bottom: 1px solid var(--border);
}

.data-table td {
  padding: 14px 12px 14px 0;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.data-table tbody tr:last-child td {
  border-bottom: 0;
}

.title-link {
  font-weight: 500;
  color: var(--ink);
}

.title-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.cell-sub {
  margin-top: 2px;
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
  font-size: 13px;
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

.col-actions {
  text-align: right;
  padding-right: 0 !important;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 4px;
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--ink);
  transition:
    border-color 150ms ease,
    background 150ms ease;
}

.action-btn:hover:not(:disabled) {
  border-color: var(--ink);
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

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.pagination-info {
  font-size: 13px;
  color: var(--ink-muted);
}
</style>
