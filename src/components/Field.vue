<template>
  <label class="field" :class="{stack: area}" :data-prop="prop">
    <span>{{ label }}</span>
    <select v-if="options" :value="item[prop]" :aria-label="label" @change="choose">
      <option v-for="[value, title] in options" :key="value" :value="value">{{ title }}</option>
    </select>
    <button
      v-else-if="area && !expanded && Array.isArray(item[prop]) && item[prop].length > LONG_LIST"
      class="list-toggle"
      @click="expand"
    >
      编辑 {{ item[prop].length.toLocaleString() }} 行
      <Pencil :size="13" />
    </button>
    <textarea
      v-else-if="area"
      ref="editor"
      :value="rendered"
      :rows="area"
      :placeholder="placeholder"
      :aria-label="label"
      @change="multiline"
    />
    <input
      v-else-if="typeof item[prop] === 'boolean'"
      class="native-toggle"
      type="checkbox"
      :aria-label="label"
      :checked="item[prop]"
      @change="s.change(prop, $event.target.checked)"
    />
    <input
      v-else-if="typeof item[prop] === 'number'"
      type="number"
      :value="item[prop]"
      :min="min"
      :max="max"
      :aria-label="label"
      @change="number"
      @keydown.enter="finish"
    />
    <input
      v-else
      :value="item[prop]"
      :placeholder="placeholder"
      :aria-label="label"
      @input="immediate && s.change(prop, $event.target.value)"
      @change="text"
      @keydown.enter="finish"
    />
  </label>
</template>

<script setup>
import {computed, inject, nextTick, ref} from 'vue'
import {Pencil} from '@lucide/vue'
import {LONG_LIST} from '../core/editing.js'
import {studioKey} from '../core/studio.js'
import {isComposing} from '../../window/src/keyboard.js'

const {prop, label, options, area, placeholder, min, max} = defineProps([
  'prop',
  'label',
  'options',
  'area',
  'placeholder',
  'min',
  'max'
])
const s = inject(studioKey)
const item = computed(() => s.active)
const editor = ref()
const expanded = ref(false)
async function expand() {
  expanded.value = true
  await nextTick()
  editor.value?.focus()
}
const immediate = computed(() => prop !== 'name' && !(prop === 'text' && item.value.type === 'window'))
const rendered = computed(() => {
  const value = item.value[prop]
  if (prop === 'rows') return value.map(row => row.join(' | ')).join('\n')
  return Array.isArray(value) ? value.join('\n') : value
})
function choose(event) {
  const target = options[event.target.selectedIndex]
  if (target && !s.change(prop, target[0])) event.target.value = item.value[prop]
}
function finish(event) {
  if (isComposing(event)) return
  event.preventDefault()
  event.target.blur()
}
function number(event) {
  let value = event.target.valueAsNumber
  if (Number.isFinite(value)) {
    if (min != null) value = Math.max(min, value)
    if (max != null) value = Math.min(max, value)
    s.change(prop, value)
  }
  event.target.value = item.value[prop]
}
function text(event) {
  if (!immediate.value && !s.change(prop, event.target.value.trim())) event.target.value = item.value[prop]
}
function multiline(event) {
  let value = event.target.value
  if (['items', 'columns', 'rows'].includes(prop)) {
    value = value.split('\n').filter(line => line.trim())
    if (item.value.type !== 'tree') value = value.map(line => line.trim())
    if (prop === 'rows') value = value.map(line => line.split('|').map(cell => cell.trim()))
    if (prop === 'columns' && !value.length) {
      s.message('请至少保留一列', true)
      event.target.value = rendered.value
      return
    }
  }
  s.change(prop, value)
  event.target.value = rendered.value
}
</script>
