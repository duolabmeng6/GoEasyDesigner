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
      :editing
      :children-of="childrenOf"
      :is-active
      @action="(...args) => emit('action', ...args)"
    />
  </div>
</template>

<script setup>
import {computed} from 'vue'
import {indexDesign, ROOT} from './model.js'
import KitNode from './KitNode.vue'
import './controls.css'

const {design, editing = false, isActive, tree} = defineProps(['design', 'editing', 'isActive', 'tree'])
const emit = defineEmits(['action'])
const win = computed(() => design.window)
const index = computed(() => tree ?? indexDesign(design))
const childrenOf = id => index.value.byParent.get(id) ?? []
const roots = computed(() => childrenOf(ROOT))
</script>
