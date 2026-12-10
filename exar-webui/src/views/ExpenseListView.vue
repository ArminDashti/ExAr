<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { jalaliToGregorian, toJalaliDisplay } from '../utils/dates'
import { formatMoney } from '../utils/money'
import JalaliDateInput from '../components/JalaliDateInput.vue'

const route = useRoute()
const router = useRouter()
const persons = ref([])
const expenses = ref([])
const loading = ref(true)
const error = ref('')
const duplicateWarning = ref('')
const duplicateAcknowledged = ref(false)
const editingId = ref(null)
const saving = ref(false)

const filters = reactive({
  person_id: '',
  from_date: '',
  to_date: '',
})

const editForm = reactive({
  person_id: 1,
  shop_name: '',
  shop_id: null,
  date: '',
  name: '',
  amount: '',
  armin_share: 0.5,
  ramin_share: 0.5,
  shopSuggestions: [],
  showShopSuggestions: false,
})

let shopTimer = null

const grandTotal = computed(() =>
  (expenses.value ?? []).reduce((sum, e) => sum + e.amount, 0)
)

function parseWholeAmount(value) {
  if (value === '' || value === null || value === undefined) return NaN
  const text = String(value).trim()
  if (!/^\d+$/.test(text)) return NaN
  return Number(text)
}

function gregorianFilter() {
  const from = filters.from_date ? jalaliToGregorian(filters.from_date) : undefined
  const to = filters.to_date ? jalaliToGregorian(filters.to_date) : undefined
  if (filters.from_date && !from) throw new Error('Invalid from date')
  if (filters.to_date && !to) throw new Error('Invalid to date')
  return { from_date: from || undefined, to_date: to || undefined }
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const dates = gregorianFilter()
    const [p, list] = await Promise.all([
      api.getPersons(),
      api.getExpenses({
        person_id: filters.person_id || undefined,
        ...dates,
      }),
    ])
    persons.value = p ?? []
    expenses.value = list ?? []
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

function shareOf(exp, personId) {
  return exp.shares?.find((s) => s.person_id === personId)?.share ?? 0
}

function setEditShare(person, value) {
  const n = parseFloat(value)
  if (Number.isNaN(n)) {
    if (person === 'armin') editForm.armin_share = value
    else editForm.ramin_share = value
    return
  }
  const clamped = Math.min(1, Math.max(0, n))
  if (person === 'armin') {
    editForm.armin_share = clamped
    editForm.ramin_share = Math.round((1 - clamped) * 1000) / 1000
  } else {
    editForm.ramin_share = clamped
    editForm.armin_share = Math.round((1 - clamped) * 1000) / 1000
  }
}

function clearDuplicateWarning() {
  duplicateWarning.value = ''
  duplicateAcknowledged.value = false
}

function startEdit(exp) {
  editingId.value = exp.id
  editForm.person_id = exp.person_id
  editForm.shop_name = exp.shop_name
  editForm.shop_id = exp.shop_id
  editForm.date = toJalaliDisplay(exp.date)
  editForm.name = exp.name
  editForm.amount = String(Math.trunc(exp.amount))
  editForm.armin_share = shareOf(exp, 1)
  editForm.ramin_share = shareOf(exp, 2)
  editForm.shopSuggestions = []
  editForm.showShopSuggestions = false
  clearDuplicateWarning()
}

function cancelEdit() {
  editingId.value = null
  clearDuplicateWarning()
}

function onShopInput() {
  editForm.shop_id = null
  clearTimeout(shopTimer)
  const q = editForm.shop_name.trim()
  if ([...q].length < 3) {
    editForm.shopSuggestions = []
    editForm.showShopSuggestions = false
    return
  }
  shopTimer = setTimeout(async () => {
    try {
      editForm.shopSuggestions = (await api.searchShops(q)) ?? []
      editForm.showShopSuggestions = true
    } catch {
      editForm.shopSuggestions = []
      editForm.showShopSuggestions = false
    }
  }, 250)
}

function pickShop(shop) {
  editForm.shop_name = shop.name
  editForm.shop_id = shop.id
  editForm.shopSuggestions = []
  editForm.showShopSuggestions = false
}

async function resolveShopId() {
  const name = editForm.shop_name.trim()
  if (!name) throw new Error('Shop is required')
  if (editForm.shop_id) return editForm.shop_id
  try {
    const shop = await api.createShop(name)
    return shop.id
  } catch (e) {
    if (/already exists/i.test(e.message)) {
      const all = await api.getShops()
      const found = (all ?? []).find((s) => s.name.toLowerCase() === name.toLowerCase())
      if (found) return found.id
    }
    throw e
  }
}

async function saveEdit() {
  saving.value = true
  error.value = ''
  try {
    const amount = parseWholeAmount(editForm.amount)
    if (Number.isNaN(amount)) {
      throw new Error('Amount must be a whole number (e.g. 100, 200)')
    }

    const a = parseFloat(editForm.armin_share)
    const r = parseFloat(editForm.ramin_share)
    if (Number.isNaN(a) || Number.isNaN(r) || Math.abs(a + r - 1) > 0.001) {
      throw new Error('Shares must sum to 1')
    }

    const gregorianDate = jalaliToGregorian(editForm.date)
    if (!gregorianDate) throw new Error('Invalid date')

    const name = editForm.name.trim()
    if (!name) throw new Error('Item is required')

    if (!duplicateAcknowledged.value) {
      const result = await api.checkDuplicateExpense({
        name,
        date: gregorianDate,
        exclude_id: editingId.value,
      })
      if (result?.exists) {
        duplicateWarning.value =
          'Same item already recorded on this date. Save again to continue.'
        duplicateAcknowledged.value = true
        return
      }
    }

    const shopId = await resolveShopId()
    await api.updateExpense(editingId.value, {
      person_id: Number(editForm.person_id),
      shop_id: Number(shopId),
      date: gregorianDate,
      name,
      amount,
      shares: [
        { person_id: 1, share: parseFloat(editForm.armin_share) || 0 },
        { person_id: 2, share: parseFloat(editForm.ramin_share) || 0 },
      ],
    })
    editingId.value = null
    clearDuplicateWarning()
    await loadData()
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}

async function deleteExpense(id) {
  if (!confirm('Delete this expense?')) return
  try {
    await api.deleteExpense(id)
    await loadData()
  } catch (e) {
    error.value = e.message
  }
}

watch(
  () => route.name,
  (name, prevName) => {
    if (name === 'expenses-list' && prevName === 'expenses-add') loadData()
  },
)

onMounted(loadData)
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-stone-500">
        <span class="font-semibold text-stone-950">{{ expenses.length }}</span>
        {{ expenses.length === 1 ? 'record' : 'records' }} ·
        <span class="font-semibold tabular-nums text-stone-950">{{ formatMoney(grandTotal) }}</span>
        total
      </p>
      <button class="btn-primary" @click="router.push('/expenses/add')">
        <svg
          class="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add expense
      </button>
    </div>

    <div v-if="error" role="alert" class="alert-error">
      {{ error }}
    </div>

    <div v-if="duplicateWarning" role="alert" class="alert-warning">
      {{ duplicateWarning }}
    </div>

    <section class="card overflow-hidden">
      <div class="flex flex-col gap-3 border-b border-stone-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 class="text-sm font-semibold text-stone-900">All expenses</h2>
        <div class="grid gap-2 sm:grid-cols-[170px_170px_170px]">
          <select
            v-model="filters.person_id"
            aria-label="Filter by person"
            class="input !py-2"
            @change="loadData"
          >
            <option value="">All people</option>
            <option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <JalaliDateInput v-model="filters.from_date" input-class="input !py-2" @change="loadData" />
          <JalaliDateInput v-model="filters.to_date" input-class="input !py-2" @change="loadData" />
        </div>
      </div>

      <div v-if="loading" class="space-y-3 px-5 py-6" aria-label="Loading expenses">
        <div v-for="i in 4" :key="i" class="h-11 animate-pulse rounded-xl bg-stone-100" />
      </div>
      <div v-else-if="expenses.length === 0" class="empty-state">
        <p class="font-medium text-stone-600">No expenses yet</p>
        <p class="mt-1">Add your first expense to start tracking.</p>
      </div>
      <div v-else class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Item</th>
              <th>Shop</th>
              <th>Date</th>
              <th>Armin share</th>
              <th>Ramin share</th>
              <th class="!text-right">Amount</th>
              <th><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-stone-100">
            <tr v-for="exp in expenses" :key="exp.id" class="group">
              <td colspan="8" v-if="editingId === exp.id" class="!px-4 !py-4 hover:bg-transparent">
                <div class="space-y-4 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                  <div class="grid gap-3 sm:grid-cols-3">
                    <label class="block text-sm">
                      <span class="field-label">Person</span>
                      <select v-model="editForm.person_id" class="input-compact">
                        <option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option>
                      </select>
                    </label>
                    <JalaliDateInput
                      v-model="editForm.date"
                      label="Date"
                      input-class="input-compact"
                      required
                      @update:model-value="clearDuplicateWarning"
                    />
                    <div class="relative block text-sm">
                      <span class="field-label">Shop</span>
                      <input
                        v-model="editForm.shop_name"
                        type="text"
                        class="input-compact"
                        @input="onShopInput"
                        @blur="editForm.showShopSuggestions = false"
                      />
                      <ul
                        v-if="editForm.showShopSuggestions && editForm.shopSuggestions.length"
                        class="suggestions"
                      >
                        <li
                          v-for="s in editForm.shopSuggestions"
                          :key="s.id"
                          class="suggestion-item"
                          @mousedown.prevent="pickShop(s)"
                        >
                          {{ s.name }}
                        </li>
                      </ul>
                    </div>
                  </div>
                  <div class="grid gap-2 sm:grid-cols-4">
                    <label class="block">
                      <span class="mini-label">Item</span>
                      <input
                        v-model="editForm.name"
                        type="text"
                        placeholder="Item"
                        class="input-compact"
                        @input="clearDuplicateWarning"
                      />
                    </label>
                    <label class="block">
                      <span class="mini-label">Amount</span>
                      <input
                        v-model="editForm.amount"
                        type="text"
                        inputmode="numeric"
                        pattern="[0-9]*"
                        placeholder="Amount"
                        class="input-compact"
                      />
                    </label>
                    <label class="block">
                      <span class="mini-label">Armin share</span>
                      <input
                        :value="editForm.armin_share"
                        type="number"
                        step="0.1"
                        min="0"
                        max="1"
                        placeholder="0.5"
                        class="input-compact"
                        @input="setEditShare('armin', $event.target.value)"
                      />
                    </label>
                    <label class="block">
                      <span class="mini-label">Ramin share</span>
                      <input
                        :value="editForm.ramin_share"
                        type="number"
                        step="0.1"
                        min="0"
                        max="1"
                        placeholder="0.5"
                        class="input-compact"
                        @input="setEditShare('ramin', $event.target.value)"
                      />
                    </label>
                  </div>
                  <div class="flex gap-2">
                    <button type="button" class="btn-primary h-9" :disabled="saving" @click="saveEdit">
                      {{
                        saving
                          ? 'Saving…'
                          : duplicateAcknowledged && duplicateWarning
                            ? 'Save anyway'
                            : 'Save'
                      }}
                    </button>
                    <button type="button" class="btn-ghost" @click="cancelEdit">Cancel</button>
                  </div>
                </div>
              </td>
              <template v-else>
                <td class="whitespace-nowrap">
                  <span class="flex items-center gap-2.5">
                    <span
                      class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-stone-100 text-[11px] font-semibold text-stone-600"
                      aria-hidden="true"
                    >
                      {{ (exp.person_name || '?').trim().charAt(0).toUpperCase() }}
                    </span>
                    <span class="font-medium text-stone-800">{{ exp.person_name }}</span>
                  </span>
                </td>
                <td class="font-medium !text-stone-900">{{ exp.name }}</td>
                <td>{{ exp.shop_name }}</td>
                <td class="whitespace-nowrap tabular-nums">{{ toJalaliDisplay(exp.date) }}</td>
                <td class="whitespace-nowrap">
                  <span class="tabular-nums">{{ Math.round(shareOf(exp, 1) * 100) }}%</span>
                  <span class="mt-1.5 block h-1 w-14 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                    <span
                      class="block h-full rounded-full bg-stone-900"
                      :style="{ width: `${Math.round(shareOf(exp, 1) * 100)}%` }"
                    />
                  </span>
                </td>
                <td class="whitespace-nowrap">
                  <span class="tabular-nums">{{ Math.round(shareOf(exp, 2) * 100) }}%</span>
                  <span class="mt-1.5 block h-1 w-14 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                    <span
                      class="block h-full rounded-full bg-stone-300"
                      :style="{ width: `${Math.round(shareOf(exp, 2) * 100)}%` }"
                    />
                  </span>
                </td>
                <td class="whitespace-nowrap text-right font-semibold tabular-nums !text-stone-950">
                  {{ formatMoney(exp.amount) }}
                </td>
                <td class="whitespace-nowrap text-right">
                  <span class="inline-flex transition-opacity focus-within:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                    <button class="btn-text" @click="startEdit(exp)">Edit</button>
                    <button class="btn-danger-ghost" @click="deleteExpense(exp.id)">Delete</button>
                  </span>
                </td>
              </template>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
