<template>
  <header class="toolbar">
    <div class="toolbar-left">
      <div class="menu-anchor" ref="files">
        <button
          class="project-name"
          data-testid="project-menu"
          aria-label="项目菜单"
          :aria-expanded="menu === 'files'"
          :title="s.dir || '未保存的示例项目'"
          @click="toggle('files')"
        >
          <img :src="icon" width="33" height="33" alt="" />
          <strong>{{ s.name }}</strong>
          <i v-if="s.dirty" class="modified-dot" title="未保存"></i>
          <ChevronDown :size="13" />
        </button>
        <div v-if="menu === 'files'" class="popover file-menu" @click="close">
          <button
            v-for="[key, label, graphic, shortcut] in fileActions"
            :key="key"
            :disabled="!!s.busy"
            :data-action="key"
            @click="s.command(key)"
          >
            <component :is="graphic" />
            {{ label }}
            <kbd>{{ mod + shortcut }}</kbd>
          </button>
          <button :disabled="!s.dir" @click="s.reveal('project')">
            <Folder />
            显示项目目录
          </button>
          <template v-if="s.recents.length">
            <hr />
            <h4>最近打开</h4>
            <button
              v-for="(path, index) in s.recents"
              :key="path"
              :title="path"
              :data-recent="index"
              @click="s.open(index)"
            >
              <History />
              <span>{{ path.split(/[\\/]/).at(-1) }}</span>
            </button>
          </template>
        </div>
      </div>
      <i class="divider"></i>
      <div class="tool-group file-shortcuts">
        <button
          v-for="[key, label, graphic, shortcut] in fileActions.slice(0, 3)"
          :key="key"
          :title="label + '  ' + mod + shortcut"
          :aria-label="label"
          :data-testid="key"
          :disabled="!!s.busy"
          class="icon-button"
          @click="s.command(key)"
        >
          <component :is="graphic" :size="18" />
        </button>
      </div>
      <template v-if="s.mode === 'design'">
        <i class="divider history-divider"></i>
        <div class="tool-group history-actions">
          <button
            class="icon-button"
            :title="'撤销  ' + mod + 'Z'"
            aria-label="撤销"
            :disabled="!s.canUndo"
            @click="s.step(-1)"
          >
            <Undo2 :size="18" />
          </button>
          <button
            class="icon-button"
            :title="'重做  ' + mod + '⇧Z'"
            aria-label="重做"
            :disabled="!s.canRedo"
            @click="s.step(1)"
          >
            <Redo2 :size="18" />
          </button>
        </div>
      </template>
    </div>
    <div class="segmented modes" aria-label="工作区">
      <button
        v-for="(title, key) in modes"
        :key="key"
        :data-mode="key"
        :aria-pressed="s.mode === key"
        @click="s.setMode(key)"
      >
        <component :is="modeIcons[key]" :size="16" />
        {{ title }}
      </button>
    </div>
    <div class="toolbar-right">
      <div class="menu-anchor" ref="appearance">
        <button
          class="icon-button"
          title="外观与布局"
          aria-label="外观与布局"
          :aria-expanded="menu === 'view'"
          @click="toggle('view')"
        >
          <component :is="themeIcons[s.theme]" :size="18" />
        </button>
        <div v-if="menu === 'view'" class="popover appearance-menu" @click="close">
          <h4>设计器外观</h4>
          <button v-for="(title, key) in themes" :key="key" :data-appearance="key" @click="s.theme = key">
            <component :is="themeIcons[key]" />
            {{ title }}
            <span class="spacer"></span>
            <Check v-if="s.theme === key" />
          </button>
          <template v-if="s.mode === 'design'">
            <hr />
            <h4>布局</h4>
            <button @click="s.leftOpen = !s.leftOpen">
              <PanelLeft />
              控件与图层
              <span class="spacer"></span>
              <Check v-if="s.leftOpen" />
            </button>
            <button @click="toggleInspector">
              <PanelRight />
              检查器
              <span class="spacer"></span>
              <Check v-if="s.rightOpen && !s.ai.open" />
            </button>
          </template>
        </div>
      </div>
      <button
        class="assistant-trigger"
        :aria-pressed="s.ai.open"
        aria-label="AI 协作"
        :title="'AI 协作  ' + mod + 'K'"
        data-testid="assistant"
        @click="s.command('assistant')"
      >
        <LoaderCircle v-if="s.ai.busy" class="spinner" :size="16" />
        <Sparkles v-else :size="16" />
        <span>
          AI
          <span class="assistant-label">协作</span>
        </span>
        <i v-if="s.hasProposal || s.ai.proposal" class="modified-dot"></i>
      </button>
      <i class="divider"></i>
      <button
        class="action run"
        :class="s.running ? 'stop' : 'primary'"
        :disabled="!!s.busy"
        data-testid="run"
        :title="'运行或停止  ' + mod + 'R'"
        @click="s.command('run')"
      >
        <component :is="s.running ? Square : Play" :size="13" fill="currentColor" />
        {{ s.running ? '停止' : '运行' }}
      </button>
      <button
        class="action package"
        :disabled="!!s.busy"
        data-testid="build"
        :title="'打包项目  ' + mod + '⇧B'"
        @click="s.command('build')"
      >
        <Package :size="16" />
        打包
      </button>
    </div>
  </header>
</template>

<script setup>
import {inject, onBeforeUnmount, onMounted, ref} from 'vue'
import {
  Check,
  ChevronDown,
  CodeXml,
  Eye,
  FilePlus2,
  Folder,
  FolderOpen,
  History,
  Moon,
  LoaderCircle,
  Sparkles,
  Package,
  PanelLeft,
  PanelRight,
  Play,
  Redo2,
  Save,
  SaveAll,
  Square,
  SquareDashedMousePointer,
  Sun,
  SunMoon,
  Undo2
} from '@lucide/vue'
import icon from '../../assets/icon.svg'
import {studioKey, modes} from '../core/studio.js'
import {themes} from '../core/properties.js'

const s = inject(studioKey)
const modeIcons = {design: SquareDashedMousePointer, code: CodeXml, preview: Eye}
const themeIcons = {light: Sun, dark: Moon, system: SunMoon}
const mod = s.isMac ? '⌘' : 'Ctrl+'
const fileActions = [
  ['new', '新建项目', FilePlus2, 'N'],
  ['open', '打开项目', FolderOpen, 'O'],
  ['save', '保存', Save, 'S'],
  ['saveAs', '另存为', SaveAll, '⇧S']
]
const menu = ref('')
const files = ref()
const appearance = ref()
function toggleInspector() {
  s.rightOpen = s.ai.open || !s.rightOpen
  s.ai.toggle(false)
}
function close() {
  menu.value = ''
}
function toggle(key) {
  menu.value = menu.value === key ? '' : key
}
function dismiss(event) {
  if (!files.value?.contains(event.target) && !appearance.value?.contains(event.target)) close()
}
function onKey(event) {
  if (event.key === 'Escape') close()
}
onMounted(() => {
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('keydown', onKey)
  window.addEventListener('blur', close)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('blur', close)
})
</script>
