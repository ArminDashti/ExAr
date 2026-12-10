<script setup>
import { onMounted, ref } from 'vue'
import { api } from '../api'

const shops = ref([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const newName = ref('')
const editingId = ref(null)
const editingName = ref('')
const editSaving = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    shops.value = (await api.getShops()) ?? []
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function createShop() {
  const name = newName.value.trim()
  if (!name) return
  saving.value = true
  error.value = ''
  try {
    await api.createShop(name)
    newName.value = ''
    await load()
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}

function startEdit(shop) {
  editingId.value = shop.id
  editingName.value = shop.name
}

function cancelEdit() {
  editingId.value = null
  editingName.value = ''
}

async function saveEdit(id) {
  const name = editingName.value.trim()
  if (!name) return
  editSaving.value = true
  error.value = ''
  try {
    await api.updateShop(id, name)
    cancelEdit()
    await load()
  } catch (e) {
    error.value = e.message
  } finally {
    editSaving.value = false
  }
}

async function removeShop(id) {
  if (!confirm('Delete this shop?')) return
  error.value = ''
  try {
    await api.deleteShop(id)
    await load()
  } catch (e) {
    error.value = e.message
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="page-title">Shops</h1>
      <p class="page-subtitle">
        {{ shops.length }} {{ shops.length === 1 ? 'shop' : 'shops' }} you spend at.
      </p>
    </div>

    <div v-if="error" role="alert" class="alert-error">
      {{ error }}
    </div>

    <form class="card flex flex-col gap-2.5 p-3 sm:flex-row" @submit.prevent="createShop">
      <input
        v-model="newName"
        type="text"
        placeholder="New shop name"
        class="input flex-1"
        required
      />
      <button type="submit" :disabled="saving" class="btn-primary shrink-0">
        {{ saving ? 'Adding…' : 'Add shop' }}
      </button>
    </form>

    <section class="card overflow-hidden">
      <div v-if="loading" class="space-y-3 px-5 py-5" aria-label="Loading shops">
        <div v-for="i in 3" :key="i" class="h-10 animate-pulse rounded-xl bg-stone-100" />
      </div>
      <div v-else-if="shops.length === 0" class="empty-state">
        <p class="font-medium text-stone-600">No shops yet</p>
        <p class="mt-1">Add a shop above and it will show up here.</p>
      </div>
      <ul v-else class="divide-y divide-stone-100">
        <li
          v-for="shop in shops"
          :key="shop.id"
          class="group flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-stone-50 sm:flex-row sm:items-center"
        >
          <template v-if="editingId === shop.id">
            <input
              v-model="editingName"
              type="text"
              class="input-compact flex-1"
              @keydown.enter.prevent="saveEdit(shop.id)"
              @keydown.escape="cancelEdit"
            />
            <div class="flex gap-1.5">
              <button class="btn-primary h-9" :disabled="editSaving" @click="saveEdit(shop.id)">
                {{ editSaving ? 'Saving…' : 'Save' }}
              </button>
              <button class="btn-ghost" @click="cancelEdit">Cancel</button>
            </div>
          </template>
          <template v-else>
            <span
              class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-stone-100 text-xs font-bold text-stone-500"
              aria-hidden="true"
            >
              {{ (shop.name || '?').trim().charAt(0).toUpperCase() }}
            </span>
            <span class="flex-1 text-sm font-medium text-stone-800">{{ shop.name }}</span>
            <div
              class="flex gap-1.5 transition-opacity focus-within:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <button class="btn-text" @click="startEdit(shop)">Edit</button>
              <button class="btn-danger-ghost" @click="removeShop(shop.id)">Delete</button>
            </div>
          </template>
        </li>
      </ul>
    </section>
  </div>
</template>
