<template>
  <div class="color-well">
    <input
      type="color"
      :value="s.active[prop] || '#ffffff'"
      :aria-label="label"
      @input="s.change(prop, $event.target.value)"
    />
    <span>{{ s.active[prop] || '自动' }}</span>
    <button v-if="s.active[prop]" aria-label="恢复自动颜色" @click="s.change(prop, '')">
      <RotateCcw :size="12" />
    </button>
  </div>
</template>

<script setup>
import {inject} from 'vue'
import {RotateCcw} from '@lucide/vue'
import {studioKey} from '../core/studio.js'
defineProps(['prop', 'label'])
const s = inject(studioKey)
</script>
