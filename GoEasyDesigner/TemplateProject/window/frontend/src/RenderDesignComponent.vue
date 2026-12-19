<template>
  <div v-show="item.visible !== false" :style="getItemStyleShape(item)">
    <div :id="item.name" class="window-component" :class="{disabled: item.disable}" v-on="listeners">
      <template v-if="item.componentName === 'Window' || item.componentName === 'elContainer'">
        <RenderDesignComponent v-for="child in item.childComponents" :key="child.id" :item="child"/>
      </template>
      <component v-else :is="item.componentName" :item="item" @CustomEvent="customEvent"/>
    </div>
  </div>
</template>

<script setup>
import {computed, onMounted} from 'vue'
import {getItemStyleShape} from './public'
import {__load_data} from './win/__load_data'

const {item} = defineProps(['item'])
const win = __load_data()

function dispatch(name, ...args) {
    const handler = item['event_' + name]
    if (handler && typeof win[handler] === 'function') return win[handler](...args)
}

const listeners = computed(() => {
    const result = {}
    for (const key of Object.keys(item)) {
        if (!key.startsWith('event_')) continue
        const name = key.slice(6)
        if (name === 'created' || name === 'onChange' || (item.componentName === 'tdSwitch' && name === 'change')) continue
        const type = {focus: 'focusin', blur: 'focusout', mousewheel: 'wheel'}[name] || name
        result[type] = event => dispatch(name, event, item)
    }
    return result
})

function customEvent(name, value) {
    return dispatch(name, name, value)
}

onMounted(() => dispatch('created', item))
</script>

<style>
.window-component { position: relative; width: 100%; height: 100%; }
.window-component.disabled { pointer-events: none; opacity: 0.6; }
</style>
