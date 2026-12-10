<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { jalaliToGregorian, todayJalali } from '../utils/dates'
import { formatMoney } from '../utils/money'
import JalaliDateInput from '../components/JalaliDateInput.vue'

const router = useRouter()
const persons = ref([])
const saving = ref(false)
const error = ref('')
const duplicateWarning = ref('')
const duplicateAcknowledged = ref(false)

const form = reactive({
  person_id: 1,
  shop_name: '',
  shop_id: null,
  shopSuggestions: [],
  showShopSuggestions: false,
  date: todayJalali(),
  items: [emptyLine()],
})

let shopTimer = null
let itemTimers = {}

function emptyLine() {
  return {
    name: '',
    amount: '',
    armin_share: 0.5,
    ramin_share: 0.5,
    suggestions: [],
    showSuggestions: false,
  }
}

const lineTotal = computed(() =>
  form.items.reduce((sum, item) => sum + (parseWholeAmount(item.amount) || 0), 0)
)

const sharesValid = computed(() =>
  form.items.every((item) => {
    const a = parseFloat(item.armin_share)
    const r = parseFloat(item.ramin_share)
    if (Number.isNaN(a) || Number.isNaN(r)) return false
    return Math.abs(a + r - 1) <= 0.001
  })
)

function parseWholeAmount(value) {
  if (value === '' || value === null || value === undefined) return NaN
  const text = String(value).trim()
  if (!/^\d+$/.test(text)) return NaN
  return Number(text)
}

function setShare(item, person, value) {
  const n = parseFloat(value)
  if (Number.isNaN(n)) {
    if (person === 'armin') item.armin_share = value
    else item.ramin_share = value
    return
  }
  const clamped = Math.min(1, Math.max(0, n))
  if (person === 'armin') {
    item.armin_share = clamped
    item.ramin_share = Math.round((1 - clamped) * 1000) / 1000
  } else {
    item.ramin_share = clamped
    item.armin_share = Math.round((1 - clamped) * 1000) / 1000
  }
}

function addLineItem() {
  form.items.push(emptyLine())
  clearDuplicateWarning()
}

function removeLineItem(index) {
  if (form.items.length > 1) form.items.splice(index, 1)
  clearDuplicateWarning()
}

function clearDuplicateWarning() {
  duplicateWarning.value = ''
  duplicateAcknowledged.value = false
}

function onShopInput() {
  form.shop_id = null
  clearTimeout(shopTimer)
  const q = form.shop_name.trim()
  if ([...q].length < 3) {
    form.shopSuggestions = []
    form.showShopSuggestions = false
    return
  }
  shopTimer = setTimeout(async () => {
    try {
      form.shopSuggestions = (await api.searchShops(q)) ?? []
      form.showShopSuggestions = true
    } catch {
      form.shopSuggestions = []
      form.showShopSuggestions = false
    }
  }, 250)
}

function pickShop(shop) {
  form.shop_name = shop.name
  form.shop_id = shop.id
  form.shopSuggestions = []
  form.showShopSuggestions = false
}

function hideShopSuggestions() {
  setTimeout(() => {
    form.showShopSuggestions = false
  }, 150)
}

function onItemNameInput(index) {
  clearDuplicateWarning()
  const item = form.items[index]
  clearTimeout(itemTimers[index])
  const q = item.name.trim()
  if ([...q].length < 3) {
    item.suggestions = []
    item.showSuggestions = false
    return
  }
  itemTimers[index] = setTimeout(async () => {
    try {
      item.suggestions = (await api.searchItems(q)) ?? []
      item.showSuggestions = true
    } catch {
      item.suggestions = []
      item.showSuggestions = false
    }
  }, 250)
}

function pickItemSuggestion(index, name) {
  const item = form.items[index]
  item.name = name
  item.suggestions = []
  item.showSuggestions = false
  clearDuplicateWarning()
}

function hideItemSuggestions(index) {
  setTimeout(() => {
    if (form.items[index]) form.items[index].showSuggestions = false
  }, 150)
}

async function resolveShopId() {
  const name = form.shop_name.trim()
  if (!name) throw new Error('Shop is required')
  if (form.shop_id) return form.shop_id
  try {
    const shop = await api.createShop(name)
    return shop.id
  } catch (e) {
    if (/already exists/i.test(e.message)) {
      const matches = await api.searchShops(name)
      const exact = (matches ?? []).find((s) => s.name.toLowerCase() === name.toLowerCase())
      if (exact) return exact.id
      const all = await api.getShops()
      const found = (all ?? []).find((s) => s.name.toLowerCase() === name.toLowerCase())
      if (found) return found.id
    }
    throw e
  }
}

async function findDuplicateNames(gregorianDate) {
  const duplicates = []
  const seen = new Set()
  for (const item of form.items) {
    const name = item.name.trim()
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    const result = await api.checkDuplicateExpense({ name, date: gregorianDate })
    if (result?.exists) duplicates.push(name)
  }
  return duplicates
}

async function submitExpense() {
  saving.value = true
  error.value = ''
  try {
    if (!sharesValid.value) throw new Error('Each item shares must sum to 1')

    for (const item of form.items) {
      const amount = parseWholeAmount(item.amount)
      if (Number.isNaN(amount)) {
        throw new Error('Amount must be a whole number (e.g. 100, 200)')
      }
    }

    const gregorianDate = jalaliToGregorian(form.date)
    if (!gregorianDate) throw new Error('Invalid date')

    if (!duplicateAcknowledged.value) {
      const duplicates = await findDuplicateNames(gregorianDate)
      if (duplicates.length) {
        duplicateWarning.value = `Same item already recorded on this date: ${duplicates.join(', ')}. Save again to continue.`
        duplicateAcknowledged.value = true
        return
      }
    }

    const shopId = await resolveShopId()

    await api.createExpenses({
      person_id: Number(form.person_id),
      shop_id: Number(shopId),
      date: gregorianDate,
      items: form.items.map((item) => ({
        name: item.name.trim(),
        amount: parseWholeAmount(item.amount),
        shares: [
          { person_id: 1, share: parseFloat(item.armin_share) || 0 },
          { person_id: 2, share: parseFloat(item.ramin_share) || 0 },
        ],
      })),
    })

    router.push('/expenses/list')
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  try {
    persons.value = (await api.getPersons()) ?? []
    if (persons.value.length) form.person_id = persons.value[0].id
  } catch (e) {
    error.value = e.message
  }
})
</script>

<template>
  <div class="space-y-4">
    <div v-if="error" role="alert" class="alert-error">
      {{ error }}
    </div>

    <div v-if="duplicateWarning" role="alert" class="alert-warning">
      {{ duplicateWarning }}
    </div>

    <form class="space-y-5" @submit.prevent="submitExpense">
      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block text-sm">
          <span class="field-label">Paid by</span>
          <select v-model="form.person_id" class="input" required>
            <option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </label>

        <JalaliDateInput
          v-model="form.date"
          label="Date"
          input-class="input"
          required
          @update:model-value="clearDuplicateWarning"
        />

        <div class="relative block text-sm">
          <span class="field-label">Shop</span>
          <input
            v-model="form.shop_name"
            type="text"
            placeholder="Search or create shop"
            class="input"
            required
            autocomplete="off"
            @input="onShopInput"
            @focus="onShopInput"
            @blur="hideShopSuggestions"
          />
          <ul v-if="form.showShopSuggestions && form.shopSuggestions.length" class="suggestions">
            <li
              v-for="s in form.shopSuggestions"
              :key="s.id"
              class="suggestion-item"
              @mousedown.prevent="pickShop(s)"
            >
              {{ s.name }}
            </li>
          </ul>
        </div>
      </div>

      <div>
        <div class="mb-2.5 flex items-center justify-between">
          <span class="text-sm font-semibold text-stone-900">Items</span>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 shadow-sm transition hover:border-stone-300 hover:text-stone-950"
            @click="addLineItem"
          >
            <svg
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add item
          </button>
        </div>
        <div class="space-y-2.5">
          <div
            v-for="(item, index) in form.items"
            :key="index"
            class="grid items-start gap-2.5 rounded-2xl border border-stone-200/80 bg-stone-50 p-3.5 sm:grid-cols-12"
          >
            <div class="relative sm:col-span-4">
              <span class="mini-label">Item</span>
              <input
                v-model="item.name"
                type="text"
                placeholder="Item name"
                class="input-compact"
                required
                autocomplete="off"
                @input="onItemNameInput(index)"
                @focus="onItemNameInput(index)"
                @blur="hideItemSuggestions(index)"
              />
              <ul v-if="item.showSuggestions && item.suggestions.length" class="suggestions">
                <li
                  v-for="s in item.suggestions"
                  :key="s.id"
                  class="suggestion-item"
                  @mousedown.prevent="pickItemSuggestion(index, s.name)"
                >
                  {{ s.name }}
                </li>
              </ul>
            </div>
            <label class="block sm:col-span-2">
              <span class="mini-label">Amount</span>
              <input
                v-model="item.amount"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                placeholder="Amount"
                class="input-compact"
                required
              />
            </label>
            <label class="block sm:col-span-2">
              <span class="mini-label">Armin share</span>
              <input
                :value="item.armin_share"
                type="number"
                step="0.1"
                min="0"
                max="1"
                placeholder="0.5"
                class="input-compact"
                required
                @input="setShare(item, 'armin', $event.target.value)"
              />
            </label>
            <label class="block sm:col-span-2">
              <span class="mini-label">Ramin share</span>
              <input
                :value="item.ramin_share"
                type="number"
                step="0.1"
                min="0"
                max="1"
                placeholder="0.5"
                class="input-compact"
                required
                @input="setShare(item, 'ramin', $event.target.value)"
              />
            </label>
            <div class="flex items-end sm:col-span-2 sm:h-full sm:pb-0.5">
              <button
                type="button"
                class="btn-danger-ghost"
                :disabled="form.items.length === 1"
                @click="removeLineItem(index)"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
        <p class="mt-3 text-right text-sm text-stone-500">
          Total:
          <span class="font-semibold tabular-nums text-stone-950">{{ formatMoney(lineTotal) }}</span>
        </p>
      </div>

      <div class="flex flex-wrap gap-2.5 border-t border-stone-100 pt-5">
        <button type="submit" :disabled="saving || !sharesValid" class="btn-primary">
          {{ saving ? 'Saving…' : duplicateAcknowledged && duplicateWarning ? 'Save anyway' : 'Save expense' }}
        </button>
        <button
          type="button"
          class="btn-secondary"
          @click="router.push('/expenses/list')"
        >
          Cancel
        </button>
      </div>
    </form>
  </div>
</template>
