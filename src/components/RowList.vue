<template>
  <div ref="viewport" class="side-scroll" @scroll.passive="top = $event.target.scrollTop">
    <div v-if="range.before" aria-hidden="true" :style="{height: range.before + 'px'}"></div>
    <slot :rows="visible" />
    <div v-if="range.after" aria-hidden="true" :style="{height: range.after + 'px'}"></div>
  </div>
</template>

<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {rowRange} from '../../window/src/rows.js'

// Both sidebars use fixed-height rows. Keep extra rows at either end so tabbing
// and keyboard scrolling can reach the next item without losing focus.
const {rows, reset} = defineProps(['rows', 'reset'])
const viewport = ref()
const top = ref(0)
const height = ref(900)
const range = computed(() => rowRange(rows.length, 30, height.value, top.value))
const visible = computed(() => rows.slice(range.value.start, range.value.end))
const observer = new ResizeObserver(([entry]) => {
  if (entry.contentRect.height) height.value = entry.contentRect.height
})
onMounted(() => observer.observe(viewport.value))
onBeforeUnmount(() => observer.disconnect())
watch(
  () => reset,
  () => {
    top.value = 0
    viewport.value.scrollTop = 0
  }
)
</script>
