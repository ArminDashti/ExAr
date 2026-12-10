<template>
  <div class="flex min-h-screen flex-col bg-black text-zinc-100 sm:flex-row">
    <aside
      v-if="showChrome"
      class="border-b border-zinc-800 bg-zinc-950 px-4 py-4 sm:sticky sm:top-0 sm:flex sm:h-screen sm:w-64 sm:shrink-0 sm:flex-col sm:border-b-0 sm:border-r sm:py-5"
    >
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-white">ExAR</h1>
      </div>
      <nav
        class="mt-4 flex flex-wrap gap-1 text-sm font-medium text-zinc-400 sm:mt-8 sm:flex-col sm:flex-nowrap"
      >
        <router-link
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="rounded-lg px-3 py-2 hover:bg-zinc-900 hover:text-zinc-100"
          active-class="!bg-zinc-900 !text-sky-400"
        >
          {{ link.label }}
        </router-link>
      </nav>
      <button
        type="button"
        class="mt-4 rounded-lg px-3 py-2 text-left text-sm text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 sm:mt-auto"
        @click="onLogout"
      >
        Sign out{{ userLabel }}
      </button>
    </aside>

    <main class="w-full min-w-0 flex-1 px-4 py-6 sm:px-6">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { getUser } from './auth'
import { logoutAndRedirect } from './router'

const route = useRoute()
const links = [
  { to: '/expenses', label: 'Expenses' },
  { to: '/shops', label: 'Shops' },
  { to: '/items', label: 'Items' },
  { to: '/stats', label: 'Stats' },
]

const showChrome = computed(() => route.name !== 'login')
const userLabel = computed(() => {
  const user = getUser()
  return user?.username ? ` (${user.username})` : ''
})

function onLogout() {
  logoutAndRedirect()
}
</script>
