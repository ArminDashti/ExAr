<template>
  <div class="relative mx-auto flex min-h-[72vh] w-full max-w-sm flex-col justify-center">
    <div
      aria-hidden="true"
      class="pointer-events-none absolute -top-16 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-stone-300/30 blur-3xl"
    />
    <div class="card relative rounded-3xl p-8 shadow-lift">
      <div
        class="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-stone-900 text-base font-bold text-white shadow-sm"
        aria-hidden="true"
      >
        E
      </div>
      <h1 class="mt-5 text-center text-xl font-semibold tracking-tight text-stone-950">
        Welcome back
      </h1>
      <p class="mt-1 text-center text-sm text-stone-500">Sign in to your ExAR account</p>

      <form class="mt-7 space-y-4" @submit.prevent="submit">
        <label class="block">
          <span class="field-label">Username</span>
          <input
            v-model.trim="username"
            autocomplete="username"
            class="input"
            required
          />
        </label>

        <label class="block">
          <span class="field-label">Password</span>
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            class="input"
            required
          />
        </label>

        <p v-if="error" role="alert" class="alert-error">{{ error }}</p>

        <button type="submit" class="btn-primary h-11 w-full !text-[15px]" :disabled="loading">
          {{ loading ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { api } from '../api'
import { setSession } from '../auth'

const router = useRouter()
const route = useRoute()

const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    const data = await api.login(username.value, password.value)
    setSession(data.token, {
      username: data.username,
      person_id: data.person_id,
    })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/expenses/list'
    await router.replace(redirect || '/expenses/list')
  } catch (err) {
    error.value = err.message || 'Login failed'
  } finally {
    loading.value = false
  }
}
</script>
