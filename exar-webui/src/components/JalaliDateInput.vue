<template>
  <div ref="root" class="relative block text-sm">
    <span v-if="label" class="field-label">{{ label }}</span>
    <button
      type="button"
      :class="[inputClass, label ? 'mt-0' : '']"
      class="flex w-full items-center justify-between gap-2 text-left"
      @click.stop="toggle"
    >
      <span :class="modelValue ? 'text-stone-900' : 'text-stone-400'">
        {{ modelValue || 'YYYY/MM/DD' }}
      </span>
      <svg
        class="h-4 w-4 shrink-0 text-stone-400"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    </button>
    <!-- Hidden input so required works in native forms -->
    <input
      v-if="required"
      type="text"
      class="sr-only"
      tabindex="-1"
      :value="modelValue"
      required
      @focus="open = true"
    />

    <div
      v-if="open"
      class="modal-panel absolute z-30 mt-2 w-72 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-lift"
      @click.stop
    >
      <div class="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          class="grid h-8 w-8 place-items-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-stone-950"
          @click="prevMonth"
        >
          ‹
        </button>
        <span class="text-sm font-semibold tabular-nums text-stone-900">
          {{ viewYear }}/{{ pad(viewMonth) }}
        </span>
        <button
          type="button"
          aria-label="Next month"
          class="grid h-8 w-8 place-items-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-stone-950"
          @click="nextMonth"
        >
          ›
        </button>
      </div>
      <div
        class="mb-1 grid grid-cols-7 gap-1 py-1 text-center text-[10px] font-semibold uppercase tracking-wider text-stone-400"
      >
        <span v-for="d in weekdays" :key="d">{{ d }}</span>
      </div>
      <div class="grid grid-cols-7 gap-1">
        <button
          v-for="(cell, idx) in cells"
          :key="idx"
          type="button"
          class="flex h-8 items-center justify-center rounded-full text-xs tabular-nums transition"
          :class="cellClasses(cell)"
          :disabled="!cell.day"
          @click="selectDay(cell.day)"
        >
          {{ cell.day || '' }}
        </button>
      </div>
      <div class="mt-2.5 flex items-center justify-between border-t border-stone-100 pt-2.5">
        <button type="button" class="btn-text !text-xs font-semibold text-stone-800" @click="pickToday">
          Today
        </button>
        <button type="button" class="btn-ghost !text-xs" @click="open = false">Close</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { isValidJalaaliDate, jalaaliMonthLength, toGregorian } from 'jalaali-js'
import { todayJalali } from '../utils/dates'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: '' },
  required: { type: Boolean, default: false },
  inputClass: {
    type: String,
    default: 'input',
  },
})

const emit = defineEmits(['update:modelValue', 'change'])

const root = ref(null)
const open = ref(false)
const viewYear = ref(1400)
const viewMonth = ref(1)
const weekdays = ['Sh', 'Ye', 'Do', 'Se', 'Ch', 'Pa', 'Jo']

function pad(n) {
  return String(n).padStart(2, '0')
}

function parseJalali(value) {
  if (!value) return null
  const parts = String(value).trim().replace(/-/g, '/').split('/').map(Number)
  if (parts.length !== 3) return null
  const [jy, jm, jd] = parts
  if (!isValidJalaaliDate(jy, jm, jd)) return null
  return { jy, jm, jd }
}

function syncViewFromValue() {
  const parsed = parseJalali(props.modelValue) || parseJalali(todayJalali())
  if (parsed) {
    viewYear.value = parsed.jy
    viewMonth.value = parsed.jm
  }
}

watch(
  () => props.modelValue,
  () => {
    if (!open.value) syncViewFromValue()
  }
)

const cells = computed(() => {
  const length = jalaaliMonthLength(viewYear.value, viewMonth.value)
  const g = toGregorian(viewYear.value, viewMonth.value, 1)
  const jsDay = new Date(g.gy, g.gm - 1, g.gd).getDay()
  const startOffset = (jsDay + 1) % 7

  const result = []
  for (let i = 0; i < startOffset; i++) result.push({ day: 0 })
  for (let d = 1; d <= length; d++) result.push({ day: d })
  while (result.length % 7 !== 0) result.push({ day: 0 })
  return result
})

function cellClasses(cell) {
  if (!cell.day) return 'cursor-default text-transparent'
  const selected = parseJalali(props.modelValue)
  const isSelected =
    selected &&
    selected.jy === viewYear.value &&
    selected.jm === viewMonth.value &&
    selected.jd === cell.day
  if (isSelected) return 'bg-stone-900 font-semibold text-white hover:bg-stone-900'
  return 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
}

function toggle() {
  open.value = !open.value
  if (open.value) syncViewFromValue()
}

function prevMonth() {
  if (viewMonth.value === 1) {
    viewMonth.value = 12
    viewYear.value -= 1
  } else {
    viewMonth.value -= 1
  }
}

function nextMonth() {
  if (viewMonth.value === 12) {
    viewMonth.value = 1
    viewYear.value += 1
  } else {
    viewMonth.value += 1
  }
}

function selectDay(day) {
  if (!day) return
  const value = `${viewYear.value}/${pad(viewMonth.value)}/${pad(day)}`
  emit('update:modelValue', value)
  emit('change')
  open.value = false
}

function pickToday() {
  emit('update:modelValue', todayJalali())
  emit('change')
  open.value = false
  syncViewFromValue()
}

function outsideClose(e) {
  if (!open.value) return
  if (root.value && !root.value.contains(e.target)) {
    open.value = false
  }
}

onMounted(() => {
  syncViewFromValue()
  document.addEventListener('click', outsideClose)
})

onUnmounted(() => {
  document.removeEventListener('click', outsideClose)
})
</script>
