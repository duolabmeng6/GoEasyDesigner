<template>
  <aside class="sidebar left-panel" aria-label="控件与图层">
    <div class="side-tabs">
      <div class="segmented">
        <button v-for="(tab, id) in tabs" :key="id" :aria-pressed="s.sidebar === id" @click="setTab(id)">
          {{ tab }}
        </button>
      </div>
    </div>
    <div class="search">
      <Search :size="15" />
      <input
        v-model="search"
        :placeholder="s.sidebar === 'library' ? '搜索控件' : '搜索图层'"
        aria-label="搜索"
        @keydown.esc="!isComposing($event) && (search = '')"
        @keydown.enter="chooseFirst"
      />
      <button v-if="search" aria-label="清空搜索" @click="search = ''"><CircleX :size="14" /></button>
    </div>
    <div v-if="s.sidebar === 'library'" class="side-scroll">
      <section v-for="group in matches" :key="group.name" class="library-group">
        <button
          class="group-label"
          :aria-expanded="searching || !collapsed.has(group.name)"
          @click="toggle(group.name)"
        >
          <ChevronDown :class="{folded: collapsed.has(group.name)}" :size="13" />
          {{ group.name }}
        </button>
        <div v-if="searching || !collapsed.has(group.name)" class="tool-grid">
          <button
            v-for="type in group.types"
            :key="type"
            class="tool-item"
            :data-tool="type"
            :aria-label="controls[type].label"
            :title="'拖入画布或点击添加' + controls[type].label"
            draggable="true"
            @dragstart="drag($event, type)"
            @dragend="s.dragType = null"
            @click="insert(type)"
          >
            <span class="tool-preview" :class="'mini-' + type" aria-hidden="true">
              <template v-if="type === 'button'"><b>确定</b></template>
              <template v-else-if="type === 'label'"><span>Aa</span></template>
              <template v-else-if="type === 'input'">
                <b>
                  Abc
                  <span></span>
                </b>
              </template>
              <template v-else-if="type === 'textarea'">
                <b>
                  <i></i>
                  <i></i>
                  <i></i>
                </b>
              </template>
              <template v-else-if="type === 'checkbox'">
                <b><Check :size="13" :stroke-width="3.2" /></b>
                <i></i>
              </template>
              <template v-else-if="type === 'radio'">
                <b></b>
                <i></i>
              </template>
              <template v-else-if="type === 'toggle'"><b></b></template>
              <template v-else-if="type === 'select'">
                <b>
                  <i></i>
                  <ChevronsUpDown :size="14" />
                </b>
              </template>
              <template v-else-if="type === 'progress' || type === 'slider'"><b></b></template>
              <template v-else-if="type === 'segmented' || type === 'tabs'">
                <b>
                  <i></i>
                  <i></i>
                  <i></i>
                </b>
              </template>
              <template v-else-if="type === 'picture'"><Image :size="23" :stroke-width="1.7" /></template>
              <template v-else-if="type === 'container'"><b></b></template>
              <template v-else-if="type === 'toolbar'">
                <b>
                  <Plus />
                  <Pencil />
                  <Share />
                </b>
              </template>
              <template v-else-if="type === 'menu'">
                <b>
                  菜单
                  <ChevronDown :size="11" />
                </b>
              </template>
              <component v-else :is="typeIcons[type]" :size="24" :stroke-width="1.6" />
            </span>
            <span>{{ controls[type].label }}</span>
          </button>
        </div>
      </section>
      <p v-if="!matches.length" class="side-empty">没有匹配的控件</p>
    </div>
    <RowList v-else v-slot="{rows}" class="layer-list" :rows="layers" :reset="search">
      <p v-if="!layers.length" class="side-empty">没有匹配的图层</p>
      <div
        v-for="{node, depth, foldable} in rows"
        :key="node.id"
        class="layer-row"
        :class="{chosen: selected.has(node.id), muted: node.hidden}"
        :style="{paddingLeft: depth * 13 + 3 + 'px'}"
        @click="s.select(node.id, $event.shiftKey)"
        @dblclick="s.editEvent(node)"
      >
        <button v-if="foldable" class="fold" title="展开或折叠" @click.stop="toggle(node.id)">
          <ChevronDown :size="12" :class="{folded: collapsed.has(node.id)}" />
        </button>
        <span v-else class="fold"></span>
        <component :is="typeIcons[node.type]" :size="15" />
        <button class="layer-name" :title="node.name">{{ node.name }}</button>
        <button
          v-if="node.id !== ROOT"
          class="visibility"
          :aria-label="node.hidden ? '显示图层' : '隐藏图层'"
          @click.stop="switchVisibility(node)"
        >
          <component :is="node.hidden ? EyeOff : Eye" :size="14" />
        </button>
      </div>
    </RowList>
    <div class="side-footer">
      <button title="打开项目目录" :disabled="!s.dir" @click="s.reveal('project')">
        <FolderOpen :size="15" />
        <span>{{ s.name }}</span>
      </button>
      <button class="icon-button small" title="新建项目" aria-label="新建项目" @click="s.command('new')">
        <Plus :size="17" />
      </button>
    </div>
  </aside>
</template>

<script setup>
import {computed, inject, ref} from 'vue'
import {
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleX,
  Eye,
  EyeOff,
  FolderOpen,
  Image,
  Pencil,
  Plus,
  Search,
  Share
} from '@lucide/vue'
import {controls, groups, isParent, ROOT} from '../../window/src/model.js'
import {studioKey} from '../core/studio.js'
import {isComposing} from '../../window/src/keyboard.js'
import {searchKeys} from '../core/events.js'
import RowList from './RowList.vue'
import {typeIcons} from '../core/icons.js'

const s = inject(studioKey)
const search = ref('')
const collapsed = ref(new Set())
const tabs = {library: '控件', layers: '图层'}
function setTab(id) {
  s.sidebar = id
  search.value = ''
}
function switchVisibility(node) {
  node.hidden = !node.hidden
  s.commit()
}
function toggle(key) {
  const set = collapsed.value
  if (set.has(key)) set.delete(key)
  else set.add(key)
}
const selected = computed(() => new Set(s.ids))
const query = computed(() => search.value.trim().toLowerCase())
function match({lower, short, full}, type) {
  const term = query.value
  return lower.includes(term) || type.includes(term) || short.includes(term) || full.includes(term)
}
const matches = computed(() =>
  groups
    .map(group => ({
      ...group,
      types: group.types.filter(type => !query.value || match(searchKeys(controls[type].label), type))
    }))
    .filter(group => group.types.length)
)
const searching = computed(() => !!query.value)
const hierarchy = computed(() => {
  const result = []
  const {byParent} = s.tree
  function visit(node, depth) {
    const items = byParent.get(node.id)
    result.push({node, depth, foldable: !!items})
    if (!items || (!searching.value && collapsed.value.has(node.id))) return
    for (let i = items.length - 1; i >= 0; i--) visit(items[i], depth + 1)
  }
  visit(s.design.window, 0)
  return result
})
const names = computed(() => hierarchy.value.map(({node}) => searchKeys(node.name)))
const layers = computed(() => {
  if (!query.value) return hierarchy.value
  const keys = names.value
  return hierarchy.value.filter(({node}, index) => match(keys[index], node.type))
})
function chooseFirst(event) {
  if (isComposing(event) || !query.value) return
  event.preventDefault()
  if (s.sidebar === 'library') {
    const type = matches.value[0]?.types[0]
    if (type) insert(type)
  } else if (layers.value.length) s.select(layers.value[0].node.id)
}
function insert(type) {
  const parent = isParent(s.active.type) ? s.active.id : s.active.parent
  s.add(type, null, parent)
}
function drag(event, type) {
  s.dragType = type
  event.dataTransfer.setData('application/x-ed-control', type)
  event.dataTransfer.setData('text/plain', controls[type].label)
  event.dataTransfer.effectAllowed = 'copy'
}
</script>
