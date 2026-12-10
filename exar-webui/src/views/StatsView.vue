<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '../api'
import { jalaliToGregorian } from '../utils/dates'
import { formatMoney } from '../utils/money'
import JalaliDateInput from '../components/JalaliDateInput.vue'

const loading = ref(true)
const error = ref('')
const stats = ref({ by_month: [] })

const filters = reactive({
  from_date: '',
  to_date: '',
})

const totals = computed(() => {
  const rows = stats.value.by_month ?? []
  return {
    armin: rows.reduce((sum, r) => sum + r.armin, 0),
    ramin: rows.reduce((sum, r) => sum + r.ramin, 0),
    total: rows.reduce((sum, r) => sum + r.total, 0),
  }
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const from = filters.from_date ? jalaliToGregorian(filters.from_date) : undefined
    const to = filters.to_date ? jalaliToGregorian(filters.to_date) : undefined
    if (filters.from_date && !from) throw new Error('Invalid from date')
    if (filters.to_date && !to) throw new Error('Invalid to date')

    stats.value = await api.getStats({
      from_date: from,
      to_date: to,
    })
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="page-title">Stats</h1>
      <p class="page-subtitle">Monthly totals for Armin and Ramin.</p>
    </div>

    <div class="card grid items-end gap-3 p-4 sm:grid-cols-[1fr_1fr_auto]">
      <JalaliDateInput v-model="filters.from_date" label="From" input-class="input" />
      <JalaliDateInput v-model="filters.to_date" label="To" input-class="input" />
      <button class="btn-primary w-full px-6 sm:w-auto" @click="load">Apply</button>
    </div>

    <div v-if="error" role="alert" class="alert-error">
      {{ error }}
    </div>

    <div v-if="!loading && stats.by_month?.length" class="grid gap-3 sm:grid-cols-3">
      <div class="card p-5">
        <p class="text-[11px] font-semibold uppercase tracking-wider text-stone-400">Total</p>
        <p class="mt-1.5 text-xl font-semibold tabular-nums tracking-tight text-stone-950">
          {{ formatMoney(totals.total) }}
        </p>
      </div>
      <div class="card p-5">
        <p class="text-[11px] font-semibold uppercase tracking-wider text-stone-400">Armin</p>
        <p class="mt-1.5 text-xl font-semibold tabular-nums tracking-tight text-stone-950">
          {{ formatMoney(totals.armin) }}
        </p>
      </div>
      <div class="card p-5">
        <p class="text-[11px] font-semibold uppercase tracking-wider text-stone-400">Ramin</p>
        <p class="mt-1.5 text-xl font-semibold tabular-nums tracking-tight text-stone-950">
          {{ formatMoney(totals.ramin) }}
        </p>
      </div>
    </div>

    <div v-if="loading" class="space-y-3" aria-label="Loading stats">
      <div class="h-24 animate-pulse rounded-2xl bg-stone-200/60" />
      <div class="h-40 animate-pulse rounded-2xl bg-stone-200/60" />
    </div>
    <section v-else class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Month</th>
              <th class="!text-right">Armin</th>
              <th class="!text-right">Ramin</th>
              <th class="!text-right">Total</th>
              <th class="!text-right">Armin share</th>
              <th class="!text-right">Ramin share</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-stone-100">
            <tr v-if="!stats.by_month?.length">
              <td colspan="6" class="empty-state">No data in this range.</td>
            </tr>
            <tr v-for="row in stats.by_month" :key="row.month">
              <td class="font-medium tabular-nums !text-stone-900">{{ row.month }}</td>
              <td class="text-right tabular-nums">{{ formatMoney(row.armin) }}</td>
              <td class="text-right tabular-nums">{{ formatMoney(row.ramin) }}</td>
              <td class="text-right font-semibold tabular-nums !text-stone-950">
                {{ formatMoney(row.total) }}
              </td>
              <td class="text-right tabular-nums">{{ formatMoney(row.armin_share) }}</td>
              <td class="text-right tabular-nums">{{ formatMoney(row.ramin_share) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
