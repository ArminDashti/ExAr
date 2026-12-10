<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="page-title">Expenses</h1>
        <p class="page-subtitle">What you spent, split between the two of you.</p>
      </div>
      <nav
        class="inline-flex rounded-full border border-stone-200/80 bg-stone-200/50 p-1"
        aria-label="Expenses"
      >
        <router-link
          v-for="tab in tabs"
          :key="tab.to"
          :to="tab.to"
          class="tab-link"
          active-class="tab-link-active"
        >
          {{ tab.label }}
        </router-link>
      </nav>
    </div>
    <router-view />
    <Teleport to="body">
      <div
        v-if="isAddModal"
        class="modal-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-950/30 p-4 backdrop-blur-[2px] sm:items-center"
        @click.self="closeModal"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add expense"
          class="modal-panel w-full max-w-3xl rounded-3xl border border-stone-200/80 bg-white shadow-lift"
        >
          <div class="flex items-center justify-between border-b border-stone-100 px-6 py-4">
            <h2 class="text-base font-semibold tracking-tight text-stone-950">Add expense</h2>
            <button
              type="button"
              aria-label="Close"
              class="btn-ghost -mr-2 !px-2.5 text-lg leading-none"
              @click="closeModal"
            >
              &times;
            </button>
          </div>
          <div class="p-6">
            <router-view name="modal" />
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const tabs = [
  { to: '/expenses/list', label: 'List' },
  { to: '/expenses/add', label: 'Add' },
]

const isAddModal = computed(() => route.name === 'expenses-add')

function closeModal() {
  router.push('/expenses/list')
}

function onKeydown(event) {
  if (event.key === 'Escape' && isAddModal.value) closeModal()
}

watch(
  isAddModal,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
  },
  { immediate: true },
)

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>
