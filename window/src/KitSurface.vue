<template>
  <div
    class="kit-surface"
    :class="{'kit-editing': editing}"
    :data-theme="win.theme"
    :style="{
      width: win.width + 'px',
      height: win.height + 'px',
      '--accent': win.accent,
      backgroundColor: win.background || undefined
    }"
  >
    <KitNode
      v-for="item in roots"
      :key="item.id"
      :item
      :design
      :editing
      :active-id
      @action="(...args) => emit('action', ...args)"
    />
  </div>
</template>

<script setup>
import {computed} from 'vue'
import {children, ROOT} from './model.js'
import KitNode from './KitNode.vue'
import './controls.css'

const {design, editing = false, activeId = ''} = defineProps(['design', 'editing', 'activeId'])
const emit = defineEmits(['action'])
const win = computed(() => design.window)
const roots = computed(() => children(design, ROOT))
</script>
