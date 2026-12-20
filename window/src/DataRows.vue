<template>
  <div
    ref="viewport"
    class="kit-data"
    :class="{'kit-tree': tree}"
    :role="tree ? 'tree' : undefined"
    :aria-label="tree ? item.name : undefined"
    @scroll.passive="scrollTop = $event.target.scrollTop"
  >
    <template v-if="tree">
      <div v-if="range.before" aria-hidden="true" :style="{height: range.before + 'px'}"></div>
      <div
        v-for="row in visible"
        :key="row.index"
        v-memo="[row, item.value === row.index, collapsed.has(row.index)]"
        role="treeitem"
        tabindex="0"
        :style="{paddingLeft: row.depth * 15 + 4 + 'px'}"
        :aria-level="row.depth + 1"
        :aria-selected="item.value === row.index"
        :aria-expanded="row.group ? !collapsed.has(row.index) : undefined"
        @click="emit('select', row.index)"
        @keydown.enter.self="emit('select', row.index)"
        @keydown.space.self.prevent="row.group && toggleRow(row.index)"
      >
        <button
          v-if="row.group"
          :aria-label="collapsed.has(row.index) ? '展开' : '折叠'"
          @click.stop="toggleRow(row.index)"
        >
          <ChevronRight :size="13" :style="{transform: collapsed.has(row.index) ? '' : 'rotate(90deg)'}" />
        </button>
        <span v-else style="width: 14px" />
        <component :is="row.group ? Folder : File" :size="15" />
        {{ row.text }}
      </div>
      <div v-if="range.after" aria-hidden="true" :style="{height: range.after + 'px'}"></div>
    </template>
    <table v-else :aria-label="item.name" :aria-rowcount="item.rows.length + 1">
      <thead>
        <tr aria-rowindex="1">
          <th v-for="(column, i) in item.columns" :key="i" :title="column">{{ column }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="range.before" aria-hidden="true" :style="{height: range.before + 'px'}"></tr>
        <TableRow
          v-for="(row, offset) in visible"
          :key="range.start + offset"
          v-memo="[row, item.value === range.start + offset, item.columns.length]"
          :row
          :index="range.start + offset"
          :columns="item.columns.length"
          :selected="item.value === range.start + offset"
          @select="emit('select', $event)"
        />
        <tr v-if="range.after" aria-hidden="true" :style="{height: range.after + 'px'}"></tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import {computed, ref, useTemplateRef, watch} from 'vue'
import {ChevronRight, File, Folder} from '@lucide/vue'
import TableRow from './TableRow.vue'
import {expandedRows, rowRange, treeNodes} from './rows.js'

const {item} = defineProps(['item'])
const emit = defineEmits(['select'])
const collapsed = ref(new Set())
const viewport = useTemplateRef('viewport')
const scrollTop = ref(0)
// A replaced table can represent a new search or month. Keeping the old
// scroll offset would hide the first matches. Cell edits preserve the offset.
watch(
  () => item.rows,
  () => {
    scrollTop.value = 0
    if (viewport.value) viewport.value.scrollTop = 0
  }
)
const tree = computed(() => item.type === 'tree')
const nodes = computed(() => treeNodes(item.items))
const rows = computed(() => (tree.value ? expandedRows(nodes.value, collapsed.value) : item.rows))
// Fixed logical row heights match controls.css, regardless of canvas zoom.
// A sticky table heading occupies the first 30 pixels of the scroll area.
const range = computed(() => rowRange(rows.value.length, tree.value ? 28 : 30, item.height, scrollTop.value))
const visible = computed(() => rows.value.slice(range.value.start, range.value.end))
function toggleRow(index) {
  if (collapsed.value.has(index)) collapsed.value.delete(index)
  else collapsed.value.add(index)
}
</script>
