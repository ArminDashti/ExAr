<template>
  <div class="flex min-h-screen flex-col bg-stone-100 text-stone-900 sm:flex-row">
    <aside
      v-if="showChrome"
      class="border-b border-stone-200/80 bg-white px-4 py-3.5 sm:sticky sm:top-0 sm:flex sm:h-screen sm:w-64 sm:shrink-0 sm:flex-col sm:border-b-0 sm:border-r sm:px-5 sm:py-6"
    >
      <div class="flex items-center gap-3">
        <div
          class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-stone-900 text-sm font-bold tracking-tight text-white shadow-sm"
          aria-hidden="true"
        >
          E
        </div>
        <div class="min-w-0">
          <h1 class="truncate text-[17px] font-semibold leading-tight tracking-tight text-stone-950">
            ExAR
          </h1>
          <p class="hidden text-xs leading-tight text-stone-400 sm:block">Shared expenses</p>
        </div>
        <button
          type="button"
          class="btn-ghost ml-auto sm:mt-auto sm:hidden"
          aria-label="Sign out"
          @click="onLogout"
        >
          <svg
            class="h-[18px] w-[18px]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <path d="m16 17 5-5-5-5" />
            <path d="M21 12H9" />
          </svg>
        </button>
      </div>

      <nav class="mt-3 flex gap-1 overflow-x-auto pb-0.5 sm:mt-9 sm:flex-col sm:overflow-visible sm:pb-0">
        <router-link
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="nav-link"
          active-class="nav-link-active"
        >
          <svg
            class="h-[18px] w-[18px] shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path :d="link.icon" />
          </svg>
          {{ link.label }}
        </router-link>
      </nav>

      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        class="mt-4 hidden items-center gap-2.5 rounded-full px-2 py-1.5 text-left text-sm text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 sm:mt-auto sm:flex"
        @click="onLogout"
      >
        <span
          class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-stone-100 text-xs font-semibold text-stone-600"
          aria-hidden="true"
        >
          {{ userInitial }}
        </span>
        <span class="min-w-0 flex-1 truncate font-medium text-stone-700">{{ userLabel }}</span>
        <svg
          class="h-[18px] w-[18px] shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="m16 17 5-5-5-5" />
          <path d="M21 12H9" />
        </svg>
      </button>
    </aside>

    <main class="w-full min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10">
      <div class="mx-auto w-full max-w-6xl">
        <router-view />
      </div>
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
  {
    to: '/expenses',
    label: 'Expenses',
    icon: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1Z M8 8h8 M8 12h8 M8 16h5',
  },
  {
    to: '/shops',
    label: 'Shops',
    icon: 'M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8L5 8Z M8.5 11V6a3.5 3.5 0 0 1 7 0v5',
  },
  {
    to: '/items',
    label: 'Items',
    icon: 'm12 3 9 5-9 5-9-5 9-5Z M3 13l9 5 9-5',
  },
  {
    to: '/stats',
    label: 'Stats',
    icon: 'M4 20h16 M7 20v-6 M12 20V8 M17 20v-9',
  },
]

const showChrome = computed(() => route.name !== 'login')
const userLabel = computed(() => getUser()?.username || 'Sign out')
const userInitial = computed(() => (getUser()?.username?.[0] || 'E').toUpperCase())

function onLogout() {
  logoutAndRedirect()
}
</script>
