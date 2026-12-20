<template>
  <tr
    tabindex="0"
    :aria-rowindex="index + 2"
    :class="{striped: index % 2}"
    :aria-selected="selected"
    @click="emit('select', index)"
    @keydown.enter="emit('select', index)"
  >
    <td v-for="i in columns" :key="i" :title="row[i - 1]">{{ row[i - 1] }}</td>
  </tr>
</template>

<script setup>
// Track cell values in their own row so an in-place change through 组件.表格1.数据
// updates immediately without making each selection read every visible cell.
const {row, index, columns, selected} = defineProps(['row', 'index', 'columns', 'selected'])
const emit = defineEmits(['select'])
</script>
