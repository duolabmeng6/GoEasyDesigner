<template>
  <div
    v-if="!item.hidden || (editing && isActive(item))"
    :data-control-id="item.id"
    :data-name="item.name"
    :data-kind="item.type"
    class="kit-node"
    :class="{'is-disabled': item.disabled, 'is-ghost': item.hidden, 'is-raised': menuOpen}"
    :style="frame"
    @click.stop="send('click')"
    @dblclick.stop="send('doubleClick')"
  >
    <div class="kit-face" :inert="editing || compositeDisabled">
      <button v-if="item.type === 'button'" class="kit-button" :class="item.variant" :disabled="disabled">
        <component v-if="buttonIcons[item.icon]" :is="buttonIcons[item.icon]" :size="15" aria-hidden="true" />
        <span>{{ item.text }}</span>
      </button>
      <div
        v-else-if="item.type === 'label'"
        class="kit-label"
        :style="{
          fontSize: item.size + 'px',
          textAlign: item.align,
          fontWeight: item.weight,
          color: item.color || undefined
        }"
      >
        <span>{{ item.text }}</span>
      </div>
      <component
        v-else-if="item.type === 'input' || item.type === 'textarea'"
        :is="item.type === 'input' ? 'input' : 'textarea'"
        class="kit-field"
        :aria-label="item.name"
        :type="item.password ? 'password' : 'text'"
        :placeholder="item.placeholder"
        :value="item.text"
        :disabled="disabled"
        @input="fieldInput"
        @change="send('change', item.text)"
        @keydown.enter="!isComposing($event) && send('submit', item.text)"
        @focus="send('focus')"
        @blur="send('blur')"
      />
      <label
        v-else-if="['checkbox', 'toggle', 'radio'].includes(item.type)"
        class="kit-choice"
        :class="item.type"
      >
        <input
          :type="item.type === 'radio' ? 'radio' : 'checkbox'"
          :checked="item.checked"
          :role="item.type === 'toggle' ? 'switch' : undefined"
          :disabled="disabled"
          :name="item.type === 'radio' ? item.parent + '-' + item.group : item.name"
          :aria-label="item.text || item.name"
          @change="checkChanged"
          @click.stop="send('click')"
        />
        <span class="kit-indicator">
          <Check v-if="item.checked && item.type === 'checkbox'" :size="13" :stroke-width="3.5" />
        </span>
        <span v-if="item.text">{{ item.text }}</span>
      </label>
      <div v-else-if="item.type === 'select'" class="kit-select">
        <select
          :aria-label="item.name"
          :value="item.value"
          :disabled="disabled"
          @change="choose(Number($event.target.value))"
        >
          <option v-for="(option, index) in item.items" :key="index" :value="index">{{ option }}</option>
        </select>
        <ChevronsUpDown class="select-arrow" :size="18" aria-hidden="true" />
      </div>
      <div v-else-if="item.type === 'slider' || item.type === 'progress'" class="kit-meter">
        <input
          v-if="item.type === 'slider'"
          type="range"
          :aria-label="item.name"
          :value="item.value"
          :disabled="disabled"
          :max="item.max"
          :min="item.min"
          :step="item.step"
          :style="{'--percent': percent}"
          @input="rangeInput"
          @change="send('change', item.value)"
        />
        <div
          v-else
          class="kit-progress"
          role="progressbar"
          :aria-label="item.name"
          :aria-valuenow="item.value"
          :aria-valuemin="item.min"
          :aria-valuemax="item.max"
        >
          <div :style="{width: percent}"></div>
        </div>
      </div>
      <div v-else-if="item.type === 'segmented'" class="kit-segmented" role="group" :aria-label="item.name">
        <button
          v-for="(name, index) in item.items"
          :key="index"
          :aria-pressed="item.value === index"
          @click="choose(index)"
        >
          {{ name }}
        </button>
      </div>
      <div
        v-else-if="item.type === 'container'"
        class="kit-container"
        :style="{
          borderRadius: item.radius + 'px',
          backgroundColor: item.background || undefined,
          borderColor: item.border ? undefined : 'transparent'
        }"
      ></div>
      <div v-else-if="item.type === 'tabs'" class="kit-tabs">
        <div role="tablist">
          <button
            v-for="(name, index) in item.items"
            :key="index"
            role="tab"
            :aria-selected="item.value === index"
            @click="choose(index)"
          >
            {{ name }}
          </button>
        </div>
      </div>
      <div v-else-if="item.type === 'toolbar'" class="kit-toolbar" role="toolbar" :aria-label="item.name">
        <button v-for="(name, index) in item.items" :key="index" @click="choose(index, 'select')">
          <component :is="toolIcons[name] || SquareMousePointer" :size="15" />
          <span>{{ name }}</span>
        </button>
      </div>
      <div
        v-else-if="item.type === 'menu'"
        class="kit-menu"
        @keydown.esc="menuOpen = false"
        @focusout="!$event.currentTarget.contains($event.relatedTarget) && (menuOpen = false)"
      >
        <button
          type="button"
          class="kit-button secondary"
          :aria-expanded="menuOpen"
          aria-haspopup="menu"
          @click="menuOpen = !menuOpen"
        >
          <span>{{ item.text }}</span>
          <ChevronDown :size="14" />
        </button>
        <div v-if="menuOpen" role="menu">
          <button
            v-for="(name, index) in item.items"
            :key="index"
            role="menuitem"
            @click="chooseMenuItem(index)"
          >
            {{ name }}
          </button>
        </div>
      </div>
      <DataRows
        v-else-if="item.type === 'table' || item.type === 'tree'"
        :item
        @select="choose($event, 'select')"
      />
      <Landscape
        v-else-if="item.type === 'picture'"
        :art="item.art"
        :style="{borderRadius: item.radius + 'px'}"
      />
    </div>
    <KitNode
      v-for="child in nested"
      :key="child.id"
      :item="child"
      :parent-disabled="disabled"
      :editing
      :children-of
      :is-active
      @action="(...args) => emit('action', ...args)"
    />
  </div>
</template>

<script setup>
import {computed, ref} from 'vue'
import {
  Check,
  ChevronDown,
  ChevronsUpDown,
  Heart,
  Pencil,
  Plus,
  Search,
  Send,
  Share,
  SquareMousePointer,
  Star,
  Trash2
} from '@lucide/vue'
import Landscape from './Landscape.vue'
import {isComposing} from './keyboard.js'
import DataRows from './DataRows.vue'
import {isParent, visibleOnPage} from './model.js'

const {
  item,
  childrenOf,
  editing,
  isActive,
  parentDisabled = false
} = defineProps(['item', 'childrenOf', 'editing', 'isActive', 'parentDisabled'])
const disabled = computed(() => item.disabled || parentDisabled)
const compositeDisabled = computed(
  () =>
    disabled.value &&
    !['button', 'input', 'textarea', 'checkbox', 'radio', 'toggle', 'slider', 'select'].includes(item.type)
)
const emit = defineEmits(['action'])
const buttonIcons = {send: Send, plus: Plus, heart: Heart, check: Check, star: Star, share: Share}
const toolIcons = {新增: Plus, 编辑: Pencil, 删除: Trash2, 分享: Share, 搜索: Search, 收藏: Star}
const menuOpen = ref(false)
const frame = computed(() => ({
  left: item.x + 'px',
  top: item.y + 'px',
  width: item.width + 'px',
  height: item.height + 'px'
}))
const nested = computed(() =>
  isParent(item.type) ? childrenOf(item.id).filter(child => visibleOnPage(child, item)) : []
)
const percent = computed(() => ((item.value - item.min) * 100) / (item.max - item.min) + '%')
function send(type, value) {
  if (!editing && !disabled.value && item.events[type]) emit('action', item, type, value)
}
function fieldInput(event) {
  item.text = event.target.value
  send('input', item.text)
}
function rangeInput(event) {
  item.value = Number(event.target.value)
  send('input', item.value)
}
function checkChanged(event) {
  if (item.type === 'radio') {
    for (const other of childrenOf(item.parent)) {
      if (other.type === 'radio' && other.parent === item.parent && other.group === item.group)
        other.checked = false
    }
  }
  item.checked = event.target.checked
  send('change', item.checked)
}
function chooseMenuItem(index) {
  menuOpen.value = false
  choose(index, 'select')
}
function choose(index, event = 'change') {
  if (item.value === index && event === 'change') return
  item.value = index
  send(event, item.type === 'table' ? item.rows[index] : item.items[index])
}
</script>
