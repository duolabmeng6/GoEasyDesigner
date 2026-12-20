<template>
  <div class="field stack list-selection" data-prop="value" @keydown.esc="dismiss">
    <span>{{ label }}</span>
    <button ref="toggle" class="list-toggle" :aria-expanded="open" @click="open ? close() : expand()">
      <span>{{ caption(s.active.value) }}</span>
      <ChevronsUpDown :size="13" />
    </button>
    <template v-if="open">
      <input
        ref="search"
        v-model="query"
        type="search"
        placeholder="按序号或内容查找"
        :aria-label="'查找' + label"
        @keydown.enter="chooseFirst"
      />
      <RowList v-slot="{rows}" class="list-choices" :rows="matches" :reset="query">
        <span v-if="!rows.length">没有匹配项</span>
        <button
          v-for="index in rows"
          :key="index"
          :aria-pressed="index === s.active.value"
          @click="choose(index)"
        >
          {{ caption(index) }}
        </button>
      </RowList>
    </template>
  </div>
</template>

<script setup>
import {computed, inject, nextTick, ref} from 'vue'
import {ChevronsUpDown} from '@lucide/vue'
import {studioKey} from '../core/studio.js'
import {isComposing} from '../../window/src/keyboard.js'
import RowList from './RowList.vue'

const {label, items, allowNone} = defineProps(['label', 'items', 'allowNone'])
const s = inject(studioKey)
const toggle = ref()
const search = ref()
const open = ref(false)
const query = ref('')

function text(index) {
  if (index === -1) return '未选择'
  const value = items[index]
  return Array.isArray(value) ? value.join(' · ') : value
}
function caption(index) {
  return index < 0 ? text(index) : index + 1 + ' · ' + text(index)
}
// Keep the document's zero-based values even when results are filtered.
// Searching by a displayed row number puts that exact match first.
const indices = computed(() => {
  const result = Array.from({length: items.length}, (_, i) => i)
  if (allowNone) result.unshift(-1)
  return result
})
const terms = computed(() => indices.value.map(i => text(i).toLowerCase()))
const matches = computed(() => {
  const term = query.value.trim().toLowerCase()
  if (!term) return indices.value
  const number = Number(term) - 1
  const results = []
  for (const [offset, index] of indices.value.entries()) {
    if (index >= 0 && index === number) results.unshift(index)
    else if (terms.value[offset].includes(term)) results.push(index)
  }
  return results
})

async function expand() {
  open.value = true
  await nextTick()
  search.value?.focus()
}
function close() {
  open.value = false
  query.value = ''
  toggle.value.focus()
}
function choose(index) {
  if (s.change('value', index)) close()
}
function dismiss(event) {
  if (isComposing(event)) return
  event.preventDefault()
  close()
}
function chooseFirst(event) {
  if (isComposing(event)) return
  event.preventDefault()
  if (matches.value.length) choose(matches.value[0])
}
</script>
