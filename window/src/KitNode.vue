<template>
  <div
    v-if="!item.hidden || (editing && item.id === activeId)"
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
        @keydown.enter="send('submit', item.text)"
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
      <div v-else-if="item.type === 'table'" class="kit-data">
        <table :aria-label="item.name">
          <thead>
            <tr>
              <th v-for="(column, i) in item.columns" :key="i">{{ column }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in item.rows"
              :key="index"
              tabindex="0"
              :aria-selected="item.value === index"
              @click="choose(index, 'select')"
              @keydown.enter="choose(index, 'select')"
            >
              <td v-for="(_, i) in item.columns" :key="i">{{ row[i] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else-if="item.type === 'tree'" class="kit-data kit-tree" role="tree" :aria-label="item.name">
        <div
          v-for="row in treeRows"
          :key="row.index"
          role="treeitem"
          tabindex="0"
          :style="{paddingLeft: row.depth * 15 + 4 + 'px'}"
          :aria-level="row.depth + 1"
          :aria-selected="item.value === row.index"
          :aria-expanded="row.group ? !collapsed.has(row.index) : undefined"
          @click="choose(row.index, 'select')"
          @keydown.enter="choose(row.index, 'select')"
          @keydown.space.prevent="row.group && toggleRow(row.index)"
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
      </div>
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
      :design
      :editing
      :active-id
      @action="(...args) => emit('action', ...args)"
    />
  </div>
</template>

<script setup>
import {computed, ref} from 'vue'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  File,
  Folder,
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
import {children, isParent, visibleOnPage} from './model.js'

const {
  item,
  design,
  editing,
  activeId,
  parentDisabled = false
} = defineProps(['item', 'design', 'editing', 'activeId', 'parentDisabled'])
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
const collapsed = ref(new Set())
const frame = computed(() => ({
  left: item.x + 'px',
  top: item.y + 'px',
  width: item.width + 'px',
  height: item.height + 'px'
}))
const nested = computed(() =>
  isParent(item.type) ? children(design, item.id).filter(child => visibleOnPage(child, item)) : []
)
const percent = computed(() => ((item.value - item.min) * 100) / (item.max - item.min) + '%')
const treeRows = computed(() => {
  const rows = []
  const levels = item.items.map(text => Math.floor((text.length - text.trimStart().length) / 2))
  let hiddenBelow = Infinity
  for (const [index, text] of item.items.entries()) {
    const depth = levels[index]
    if (depth > hiddenBelow) continue
    const group = levels[index + 1] > depth
    hiddenBelow = group && collapsed.value.has(index) ? depth : Infinity
    rows.push({text: text.trim(), depth, index, group})
  }
  return rows
})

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
    for (const other of design.controls) {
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
function toggleRow(index) {
  if (collapsed.value.has(index)) collapsed.value.delete(index)
  else collapsed.value.add(index)
}
</script>
