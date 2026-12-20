<template>
  <div ref="header" :class="{'review-filters': searchable}">
    <h3>
      控件改动
      <span>{{ query ? matches.length + ' / ' : '' }}{{ rows.length }}</span>
    </h3>
    <template v-if="searchable">
      <div class="search">
        <Search :size="14" />
        <input
          v-model="query"
          aria-label="搜索改动"
          placeholder="控件名、事件或拼音"
          @keydown.enter="pick"
          @keydown.esc="clear"
        />
        <button v-if="query" aria-label="清空改动搜索" @click="query = ''"><CircleX :size="14" /></button>
      </div>
      <div v-if="matches.length > pageSize" class="review-pages">
        <button
          class="icon-button small"
          aria-label="上一页改动"
          :disabled="!page"
          @click="goToPage(page - 1)"
        >
          <ChevronLeft :size="15" />
        </button>
        <span>{{ page + 1 }} / {{ Math.ceil(matches.length / pageSize) }}</span>
        <button
          class="icon-button small"
          aria-label="下一页改动"
          :disabled="offset + pageSize >= matches.length"
          @click="goToPage(page + 1)"
        >
          <ChevronRight :size="15" />
        </button>
      </div>
      <small v-if="query">搜索只影响显示，采用时包含全部改动。</small>
    </template>
  </div>
  <p v-if="query && !matches.length">没有匹配的改动</p>
  <details v-for="row in visible" :key="row.node.id" :class="row.kind" :open="focused === row.node.id">
    <summary @click.prevent="toggle(row, $event)">
      <component :is="typeIcons[row.node.type]" :size="15" />
      <span :title="row.node.name">{{ row.node.name }}</span>
      <small>{{ kinds[row.kind] }}</small>
      <ChevronRight :size="12" />
    </summary>
    <dl v-if="focused === row.node.id">
      <template v-for="key in fields(row)" :key="key">
        <dt>{{ labels[key] || key }}</dt>
        <dd>
          <del v-if="row.prev">{{ display(key, row.prev, true) }}</del>
          <span>{{ display(key, row.node, row.kind === 'removed') }}</span>
        </dd>
      </template>
    </dl>
  </details>
</template>

<script setup>
import {computed, ref, watch, nextTick} from 'vue'
import {Search, CircleX, ChevronLeft, ChevronRight} from '@lucide/vue'
import {eventLabels, controls, indexDesign} from '../../window/src/model.js'
import {isComposing} from '../../window/src/keyboard.js'
import {searchKeys} from '../core/events.js'
import {typeIcons} from '../core/icons.js'
import {propertyLabels as labels, propertyOptions} from '../core/properties.js'

const {rows, before, after, focused} = defineProps(['rows', 'before', 'after', 'focused'])
const previous = computed(() => indexDesign(before).byId)
const current = computed(() => indexDesign(after).byId)
const emit = defineEmits(['locate'])
const kinds = {added: '新增', updated: '修改', removed: '移除'}
const pageSize = 30
const header = ref()
const page = ref(0)
const query = ref('')
const searchable = computed(() => rows.length > 10)
const offset = computed(() => page.value * pageSize)
// Index only when searching. Old names and removed bindings are useful when
// reviewing a rename or deletion. Do not index potentially huge table data.
const index = computed(() =>
  rows.map(({node, prev, kind}) => {
    const terms = new Set([node.name, node.type, controls[node.type].label, kinds[kind]])
    for (const item of prev ? [node, prev] : [node]) {
      terms.add(item.name)
      for (const [key, fn] of Object.entries(item.events)) {
        terms.add(fn)
        terms.add(eventLabels[key])
      }
    }
    return [...terms].map(term => searchKeys(term))
  })
)
const matches = computed(() => {
  const term = query.value.trim().toLowerCase()
  if (!term) return rows
  const keys = index.value
  return rows.filter((_, i) =>
    keys[i].some(k => k.lower.includes(term) || k.short.includes(term) || k.full.includes(term))
  )
})
const visible = computed(() => matches.value.slice(offset.value, offset.value + pageSize))
function goToPage(number) {
  page.value = number
  emit('locate', null)
  header.value.parentElement.scrollTop = 0
}
watch(
  () => rows,
  () => {
    query.value = ''
    page.value = 0
    emit('locate', null)
  }
)
watch(query, () => goToPage(0))
function pick(event) {
  if (isComposing(event)) return
  event.preventDefault()
  if (visible.value.length) emit('locate', visible.value[0])
}
function clear(event) {
  if (isComposing(event) || !query.value) return
  event.preventDefault()
  query.value = ''
}
async function toggle(row, event) {
  const detail = event.currentTarget.parentElement
  const opening = focused !== row.node.id
  emit('locate', opening ? row : null)
  if (opening) {
    await nextTick()
    detail.scrollIntoView({block: 'nearest'})
  }
}
function parent(node, old) {
  return (old ? previous : current).value.get(node.parent)
}
function fields(row) {
  if (row.prev) return row.keys
  const onTab = parent(row.node, row.kind === 'removed')?.type === 'tabs'
  return Object.keys(row.node).filter(
    key => !['id', 'name', 'type'].includes(key) && (key !== 'page' || onTab)
  )
}
function display(key, node, old) {
  const value = node[key]
  if (value === undefined) return '—'
  const option = Object.hasOwn(propertyOptions, key) && propertyOptions[key].find(([id]) => id === value)
  if (option) return option[1]
  if (key === 'type') return controls[value]?.label ?? value
  if (key === 'parent') return parent(node, old)?.name || value
  if (key === 'page') return parent(node, old)?.items?.[value] ?? '—'
  if (key === 'value' && (node.items || node.rows)) {
    if (value < 0) return '未选择'
    return value + 1 + ' · ' + (node.items?.[value] ?? node.rows[value].join(' | '))
  }
  if (value === '') return '—'
  if (key === 'events')
    return (
      Object.entries(value)
        .map(([k, v]) => eventLabels[k] + ' → ' + v)
        .join('\n') || '无'
    )
  if (typeof value === 'boolean') return value ? '是' : '否'
  return typeof value === 'object' ? JSON.stringify(value) : value
}
</script>
