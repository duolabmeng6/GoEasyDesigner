<template>
  <aside class="assistant-panel" aria-label="AI 协作面板" @keydown.esc="escape">
    <div class="ai-heading">
      <Sparkles :size="18" />
      <h2>AI 协作</h2>
      <div class="spacer"></div>
      <button
        class="icon-button small"
        title="重新检测工具和项目技能"
        aria-label="重新检测"
        :disabled="blocked"
        @click="ai.refresh()"
      >
        <RefreshCw :size="14" />
      </button>
      <button class="icon-button small" title="关闭" aria-label="关闭 AI 协作" @click="ai.toggle(false)">
        <X :size="17" />
      </button>
    </div>
    <div class="assistant-body">
      <div class="segmented assistant-tabs" aria-label="协作方式">
        <button
          v-for="(title, id) in tabs"
          :key="id"
          :aria-pressed="ai.view === id"
          :disabled="!!ai.busy"
          @click="choose(id)"
        >
          {{ title }}
        </button>
      </div>
      <section v-if="ai.proposal" class="assistant-ready">
        <CircleCheck :size="17" />
        <span>{{ ai.revising ? '正在调整 · ' : '' }}{{ ai.proposal.title }}</span>
        <button v-if="ai.revising" class="ai-link" :disabled="blocked" @click="ai.revising = false">
          退出调整
        </button>
        <button class="ai-link" :disabled="blocked" @click="ai.show(ai.proposal)">继续审阅</button>
      </section>
      <section class="assistant-form">
        <div class="assistant-provider">
          <select
            v-model="ai.provider"
            aria-label="选择 AI 工具"
            :disabled="blocked"
            @change="changeProvider"
          >
            <option v-for="(label, id) in tools" :key="id" :value="id">{{ label }}</option>
          </select>
          <ChevronDown :size="13" />
          <div class="spacer"></div>
          <span v-if="compose" :class="{available: installed}">
            <i></i>
            {{ !ai.agents ? '检测中' : installed ? '已检测到 CLI' : '未检测到 CLI' }}
          </span>
          <span v-else :class="{available: ai.skills}">
            <i></i>
            {{ !s.dir ? '项目未保存' : ai.skills ? '技能已就绪' : '待添加技能' }}
          </span>
        </div>
        <div class="assistant-input">
          <div class="assistant-context">
            <button
              v-if="selection"
              :title="selection + ' · 取消指定选区'"
              :disabled="blocked"
              @click="ai.includeSelection = false"
            >
              <Scan :size="13" />
              <span>{{ selection }}</span>
              <X :size="12" />
            </button>
            <button v-else-if="s.active.id !== ROOT" :disabled="blocked" @click="ai.includeSelection = true">
              <Plus :size="13" />
              指定当前选区
            </button>
            <span v-else>
              <AppWindow :size="13" />
              整个窗口
            </span>
          </div>
          <textarea
            ref="input"
            v-model="ai.request"
            aria-label="描述需求"
            :placeholder="placeholder"
            rows="4"
            maxlength="5000"
            :disabled="blocked"
            @keydown="key"
          ></textarea>
          <div class="assistant-prompt-footer">
            <button title="填入示例需求" :disabled="blocked" v-if="!ai.request" @click="example">
              试试示例需求
            </button>
            <button v-else :disabled="blocked" @click="clearRequest">清空</button>
            <span>{{ ai.request.length }} / 5000</span>
          </div>
        </div>
        <template v-if="compose">
          <p v-if="!installed && ai.agents">
            请安装并登录 {{ provider }} 命令行工具，再点上方刷新。也可以使用已有的助手会话。
          </p>
          <p v-else>
            发送会把需求、{{ ai.revising ? '草稿设计和草稿' : '当前设计和' }} event.js 交给{{
              ai.provider === 'codex' ? ' Codex 默认服务（忽略个人配置）' : ' Claude Code 配置的服务'
            }}。请移除敏感信息。
          </p>
          <button
            v-if="ai.busy === '生成方案' || ai.busy === '正在取消'"
            :disabled="ai.busy === '正在取消'"
            class="action ai-primary"
            data-testid="ai-cancel"
            @click="ai.cancel()"
          >
            <LoaderCircle class="spinner" :size="15" />
            {{ ai.busy === '正在取消' ? '正在取消…' : '生成中，点击取消' }}
          </button>
          <button
            v-else
            class="action primary ai-primary"
            data-testid="ai-generate"
            :disabled="!canSubmit"
            :title="shortcut"
            @click="submit"
          >
            <Send :size="15" />
            发送给 {{ provider }}
            <kbd>{{ shortcut }}</kbd>
          </button>
          <button
            v-if="!installed && ai.agents && !ai.revising"
            class="assistant-retry"
            :disabled="blocked"
            @click="choose('skills')"
          >
            用项目技能继续
            <ChevronRight :size="13" />
          </button>
        </template>
        <template v-else>
          <p>
            在项目目录启动 {{ provider }}，把带有
            <code>{{ skill }}</code>
            的任务粘贴到对话框。
          </p>
          <button
            v-if="s.dir && !ai.skills"
            class="action ai-primary"
            :disabled="blocked || !!ai.warning"
            data-testid="ai-install"
            @click="ai.install()"
          >
            <PackagePlus :size="16" />
            添加项目技能
          </button>
          <button
            class="action primary ai-primary"
            data-testid="ai-handoff"
            :disabled="!canSubmit"
            @click="submit"
          >
            <Copy :size="15" />
            {{ s.dir && !s.dirty && !s.external ? '复制任务' : '保存并复制任务' }}
          </button>
          <details v-if="ai.copiedTask" class="assistant-task" :open="!ai.copiedTask.ok">
            <summary>
              {{ ai.copiedTask.ok ? '任务已复制，查看内容' : '手动复制任务' }}
            </summary>
            <textarea
              aria-label="任务内容"
              rows="6"
              readonly
              spellcheck="false"
              :value="ai.copiedTask.text"
              @focus="$event.target.select()"
            ></textarea>
          </details>
        </template>
      </section>
      <div v-if="ai.error || (!compose && ai.warning)" class="assistant-error" role="alert">
        <CircleAlert :size="15" />
        <div>
          <span>{{ ai.error || ai.warning }}</span>
          <button
            v-if="compose && ai.request.trim() && !ai.revising"
            class="assistant-retry"
            :disabled="blocked"
            @click="choose('skills')"
          >
            保留需求，改用项目技能
            <ChevronRight :size="13" />
          </button>
        </div>
      </div>
      <p v-if="ai.revising">本次基于上次的方案继续修改。新的审阅页会列出相对原项目的全部改动。</p>
      <section v-else-if="compose" class="assistant-recipes">
        <h3>
          本地示例
          <span>离线可用</span>
        </h3>
        <button
          v-for="{id, title, hint, icon} of recipes"
          :key="id"
          :data-recipe="id"
          :disabled="blocked"
          @click="ai.prepare(id)"
        >
          <i><component :is="icon" :size="17" /></i>
          <span>
            <b>{{ title }}</b>
            <small>{{ hint }}</small>
          </span>
          <ChevronRight :size="14" />
        </button>
      </section>
      <section v-else class="assistant-folder">
        <h3>项目目录</h3>
        <button v-if="s.dir" class="assistant-dir" :title="s.dir" @click="s.reveal('project')">
          <FolderOpen :size="16" />
          <span>{{ s.dir }}</span>
          <ArrowUpRight :size="14" />
        </button>
        <p v-else>首次保存时会自动添加 Codex 和 Claude Code 技能。</p>
        <p>
          生成
          <code>designer.plan.json</code>
          后，设计器会提示你审阅。工具若直接修改了源文件，请用「对比改动」检查。
        </p>
      </section>
      <div v-if="!ai.revising" class="assistant-import">
        <button v-if="s.dir" class="ai-link" :disabled="blocked" @click="ai.prepare('read')">
          <FileJson :size="14" />
          读取项目方案
        </button>
        <button class="ai-link" :aria-expanded="paste" :disabled="blocked" @click="paste = !paste">
          <ClipboardPaste :size="14" />
          粘贴方案
        </button>
      </div>
      <section v-if="paste && !ai.revising" class="assistant-paste">
        <textarea
          v-model="pasted"
          aria-label="方案 JSON"
          placeholder="粘贴完整的方案 JSON"
          rows="4"
          spellcheck="false"
        ></textarea>
        <button class="action" :disabled="blocked || !pasted.trim()" @click="ai.prepare('paste', pasted)">
          检查并审阅
        </button>
      </section>
    </div>
  </aside>
</template>

<script setup>
import {computed, inject, ref, onMounted, watch, toRaw} from 'vue'
import {
  AppWindow,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardPaste,
  Copy,
  FileJson,
  FolderOpen,
  ListPlus,
  LoaderCircle,
  MessageSquare,
  Moon,
  PackagePlus,
  Plus,
  RefreshCw,
  Scan,
  Send,
  Sparkles,
  TextCursorInput,
  X
} from '@lucide/vue'
import {studioKey} from '../core/studio.js'
import {isComposing} from '../../window/src/keyboard.js'
import {matchesNightExample} from '../assistant/recipes.js'
import {ROOT} from '../../window/src/model.js'

const s = inject(studioKey)
const ai = s.ai
const tabs = {compose: '生成方案', skills: '项目技能'}
const tools = {codex: 'Codex', claude: 'Claude Code'}
const compose = computed(() => ai.view === 'compose')
const provider = computed(() => tools[ai.provider])
const skill = computed(() => (ai.provider === 'codex' ? '$' : '/') + 'electron-designer')
const installed = computed(() => !!ai.agents?.[ai.provider])
const blocked = computed(() => !!(s.busy || ai.busy))
const canSubmit = computed(
  () =>
    !blocked.value && ai.request.trim().length > 0 && (compose.value ? installed.value : !s.dir || ai.skills)
)
const selection = computed(() =>
  ai.includeSelection && s.active.id !== ROOT
    ? s.selected.length > 1
      ? '选中 ' + s.selected.length + ' 个控件'
      : s.active.name
    : ''
)
const placeholder = computed(() =>
  ai.revising
    ? '想在这份草稿上继续改什么？'
    : selection.value
      ? '想怎样修改选中的控件和事件？'
      : '描述想做的界面、交互和事件…'
)
const input = ref()
const paste = ref(false)
const pasted = ref('')
const shortcut = s.isMac ? '⌘↵' : 'Ctrl+↵'
const nightReady = ref(false)
watch(
  () => [s.dirty, s.revision],
  async ([dirty], old, cleanup) => {
    let current = true
    cleanup(() => {
      current = false
    })
    nightReady.value = false
    if (!dirty && (await matchesNightExample({design: toRaw(s.design), code: s.code})) && current)
      nightReady.value = true
  },
  {immediate: true}
)
const recipes = computed(() => {
  const list = [
    {id: 'counter', title: '添加计数器', hint: '记录次数，支持一键清零', icon: ListPlus},
    {id: 'form', title: '添加问候表单', hint: '输入检查、回车提交和弹窗', icon: TextCursorInput}
  ]
  if (nightReady.value)
    list.unshift({id: 'night', title: '换上星夜主题', hint: '调整配色和布局，增加计数清零', icon: Moon})
  if (s.active.type === 'button' && !s.active.events.click && s.selected.length === 1 && ai.includeSelection)
    list.unshift({
      id: 'greet',
      title: '给选中按钮绑定事件',
      hint: '点击弹出「祖国 你好」',
      icon: MessageSquare
    })
  return list
})
function changeProvider() {
  localStorage.setItem('agent', ai.provider)
  ai.error = ''
}
function choose(id) {
  if (id === 'skills') ai.revising = false
  ai.view = id
  ai.error = ''
}
function escape(event) {
  if (!isComposing(event)) ai.toggle(false)
}
function clearRequest() {
  ai.request = ''
  input.value.focus()
}
function example() {
  ai.request = ai.revising
    ? '保留草稿的功能，优化对齐和控件间距。'
    : nightReady.value
      ? '保留输入框和发送问候事件。把卡片换成夜景风格，在次数旁加一个清零按钮，点击后同时清零变量和文字。'
      : selection.value
        ? '保留选中控件的位置和功能，优化文字和配色，使层次更清晰。'
        : '设计一张待办卡片，包含输入框、添加按钮和任务列表。按回车也能添加，输入为空时弹窗提示。'
  input.value.focus()
}
function key(event) {
  if (!isComposing(event) && (event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    submit()
  }
}
function submit() {
  if (!canSubmit.value) return
  if (compose.value) ai.prepare('generate')
  else ai.handoff()
}
watch(
  () => ai.revising,
  enabled => {
    if (enabled) input.value.focus()
  },
  {flush: 'post'}
)
watch(
  () => [ai.provider, ai.request, ai.includeSelection, s.ids, s.dirty, s.external],
  () => {
    if (ai.copiedTask && !ai.copiedTask.ok) ai.error = ''
    ai.copiedTask = null
  }
)
onMounted(() => input.value.focus({preventScroll: true}))
</script>
