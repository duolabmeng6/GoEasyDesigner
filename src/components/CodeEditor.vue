<template>
  <section class="code-space">
    <aside class="sidebar left-panel code-nav">
      <h2>事件导航</h2>
      <div class="search">
        <Search :size="15" />
        <input
          v-model="query"
          aria-label="搜索事件"
          placeholder="搜索控件、事件或函数"
          @keydown.esc="!isComposing($event) && (query = '')"
          @keydown.enter="openResult"
        />
        <button v-if="query" aria-label="清空事件搜索" @click="query = ''"><CircleX :size="14" /></button>
      </div>
      <RowList v-slot="{rows}" :rows="navigation" :reset="query">
        <p v-if="!navigation.length" class="side-empty">没有匹配的事件</p>
        <template v-for="{node, event, linked} in rows" :key="(event || '') + ':' + node.id">
          <button
            v-if="!event"
            class="nav-node"
            :class="{chosen: currentNode === node.id}"
            :title="
              linked
                ? '定位 ' + node.events[linked]
                : '添加 ' + node.name + eventLabels[controls[node.type].events[0]]
            "
            @click="linked ? goToHandler(node, linked) : s.editEvent(node)"
          >
            <component :is="typeIcons[node.type]" :size="16" />
            <span>{{ node.name }}</span>
            <Plus v-if="!linked" :size="13" />
          </button>
          <button v-else :title="node.events[event]" class="nav-event" @click="goToHandler(node, event)">
            <Zap :size="13" />
            {{ eventLabels[event] }}
            <span v-if="query" class="nav-handler">{{ node.events[event] }}</span>
          </button>
        </template>
      </RowList>
    </aside>
    <div class="editor-area">
      <div class="canvas-bar">
        <FileCode2 :size="16" class="blue" />
        <strong>event.js</strong>
        <i v-if="s.dirty" class="modified-dot" title="未保存"></i>
        <div class="spacer"></div>
        <button class="tool-action" @click="complete" title="拼音首字母补全">
          <Sparkles :size="14" />
          补全
        </button>
        <button
          class="icon-button small"
          :aria-pressed="wrap"
          aria-label="自动换行"
          title="自动换行"
          @click="toggleWrap"
        >
          <WrapText :size="15" />
        </button>
        <button class="icon-button small" aria-label="查找代码" title="查找代码" @click="search">
          <Search :size="15" />
        </button>
        <button
          class="icon-button small"
          aria-label="打开中文 API"
          title="中文 API"
          :aria-pressed="showHelp && !s.ai.open"
          @click="toggleHelp"
        >
          <BookOpen :size="15" />
        </button>
      </div>
      <div ref="container" class="editor-view" data-testid="editor"></div>
      <div class="canvas-footer">
        <button @click="s.logOpen = !s.logOpen" :class="{active: s.logOpen}">
          <SquareTerminal :size="15" />
          运行日志
          <ChevronUp :size="12" :class="{flipped: s.logOpen}" />
        </button>
        <span v-if="problem" class="code-error" :title="problem" @click="goToError">{{ problem }}</span>
        <div class="spacer"></div>
        <span class="subtle">行 {{ line }}，列 {{ column }}</span>
        <i class="divider"></i>
        <span>JavaScript</span>
      </div>
    </div>
    <aside v-if="showHelp && !s.ai.open" class="sidebar right-panel code-help">
      <h2>中文 API</h2>
      <div class="side-scroll">
        <p>输入拼音首字母，从候选中选择。点击下方示例可插入光标所在位置。</p>
        <button v-for="[name, example, info] in help" :key="name" @click="insert(example)">
          <span>
            <b>{{ name }}</b>
            <kbd>{{ initials(name) }}</kbd>
          </span>
          <code>{{ example }}</code>
          <small>{{ info }}</small>
        </button>
      </div>
    </aside>
  </section>
</template>

<script setup>
import {computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {
  BookOpen,
  ChevronUp,
  CircleX,
  WrapText,
  FileCode2,
  Plus,
  Search,
  Sparkles,
  SquareTerminal,
  Zap
} from '@lucide/vue'
import {Compartment, EditorState} from '@codemirror/state'
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection
} from '@codemirror/view'
import {history, historyKeymap, defaultKeymap, indentWithTab} from '@codemirror/commands'
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  syntaxHighlighting,
  HighlightStyle,
  indentOnInput
} from '@codemirror/language'
import {javascript} from '@codemirror/lang-javascript'
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  startCompletion,
  acceptCompletion
} from '@codemirror/autocomplete'
import {linter, lintGutter, nextDiagnostic} from '@codemirror/lint'
import {searchKeymap, openSearchPanel} from '@codemirror/search'
import {tags} from '@lezer/highlight'
import {controls, eventLabels} from '../../window/src/model.js'
import {apiHelp, initials, parseCode, searchKeys, suggestions, windowCalls} from '../core/events.js'
import {studioKey} from '../core/studio.js'
import {isComposing} from '../../window/src/keyboard.js'
import {handlerIndex} from '../core/handlers.js'
import RowList from './RowList.vue'
import {typeIcons} from '../core/icons.js'

const s = inject(studioKey)
const help = [
  ...apiHelp,
  ['窗口.有未保存内容', '窗口.有未保存内容 = true', '有改动时关闭前提醒。保存或清空后设回 false'],
  ...windowCalls.map(([name, sample, info]) => ['窗口.' + name, 'await 窗口.' + sample, info])
]
const container = ref()
const line = ref(1)
const column = ref(1)
const problem = ref('')
const showHelp = ref(true)
const wrap = ref(localStorage.getItem('wrap') !== 'false')
const wrapping = new Compartment()
function toggleWrap() {
  wrap.value = !wrap.value
  localStorage.setItem('wrap', String(wrap.value))
  editor.dispatch({effects: wrapping.reconfigure(wrap.value ? EditorView.lineWrapping : [])})
}
const query = ref('')
const nodes = computed(() => [s.design.window, ...s.design.controls])
const searchable = computed(() =>
  nodes.value.map(node => ({
    node,
    name: searchKeys(node.name),
    events: Object.keys(node.events).map(event => ({
      event,
      handler: searchKeys(node.events[event]),
      label: searchKeys(eventLabels[event])
    }))
  }))
)
const navigation = computed(() => {
  const result = []
  const term = query.value.trim().toLowerCase()
  if (term) {
    const has = keys => keys.lower.includes(term) || keys.full.includes(term) || keys.short.includes(term)
    for (const {node, name, events} of searchable.value) {
      const include = has(name) || node.type.includes(term)
      const matches = include
        ? events
        : events.filter(
            ({event, handler, label}) => event.toLowerCase().includes(term) || has(label) || has(handler)
          )
      if (include || matches.length) result.push({node, linked: matches[0]?.event})
      for (const {event} of matches) result.push({node, event})
    }
    return result
  }
  for (const node of nodes.value) {
    const events = Object.keys(node.events)
    result.push({node, linked: events[0]})
    for (const event of events) result.push({node, event})
  }
  return result
})
const currentNode = ref(s.active.id)
// Locating an existing binding must not create a handler or change the
// initial page of a tab container in the user's design.
function goToHandler(node, event) {
  try {
    const name = node.events[event]
    const handler = handlerIndex(s.code).get(name)
    if (!handler?.exported)
      return s.message('找不到已导出的事件函数 ' + name + '，请在属性面板检查绑定。', true)
    currentNode.value = node.id
    s.codeFocus = {offset: handler.offset}
  } catch (error) {
    s.message(error.message, true)
  }
}
function openResult(event) {
  if (isComposing(event)) return
  // Default Enter would insert a newline into the newly focused editor.
  event.preventDefault()
  if (!query.value.trim()) return
  const match = navigation.value.find(row => row.event)
  if (match) goToHandler(match.node, match.event)
  else if (navigation.value.length) s.message('尚未绑定事件，可点击控件名添加。')
}
let editor
let editorText = s.code
const lineBreak = s.code.includes('\r\n') ? '\r\n' : '\n'

function toggleHelp() {
  showHelp.value = s.ai.open || !showHelp.value
  s.ai.toggle(false)
}
function completion(context) {
  const word = context.matchBefore(/[$_\p{ID_Continue}]*/u)
  if (!word) return null
  const before = context.state.sliceDoc(Math.max(0, word.from - 150), word.from)
  if (!context.explicit && !word.text && !before.endsWith('.')) return null
  const options = suggestions(s.design, before, word.text)
  return options.length ? {from: word.from, options, filter: false} : null
}
function complete() {
  editor.focus()
  startCompletion(editor)
}
function search() {
  openSearchPanel(editor)
}
function goToError() {
  editor.focus()
  nextDiagnostic(editor)
}
function insert(text) {
  editor.dispatch(editor.state.replaceSelection(text))
  editor.focus()
  if (text.endsWith('.')) complete()
}
function lint(view) {
  try {
    parseCode(view.state.doc.toString())
    problem.value = ''
    return []
  } catch (error) {
    problem.value = '语法错误 · ' + error.message
    const from = Math.min(view.state.doc.length, error.pos ?? 0)
    return [{from, to: Math.min(view.state.doc.length, from + 1), severity: 'error', message: problem.value}]
  }
}
const syntax = HighlightStyle.define([
  {tag: tags.keyword, color: 'var(--syntax-keyword)'},
  {tag: [tags.string, tags.regexp, tags.special(tags.string)], color: 'var(--syntax-string)'},
  {tag: [tags.number, tags.bool, tags.null], color: 'var(--syntax-number)'},
  {
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.definition(tags.variableName)
    ],
    color: 'var(--syntax-function)'
  },
  {tag: tags.comment, color: 'var(--syntax-comment)', fontStyle: 'italic'},
  {tag: [tags.propertyName, tags.className], color: 'var(--syntax-property)'}
])

function position(view) {
  const pos = view.state.selection.main.head
  const row = view.state.doc.lineAt(pos)
  line.value = row.number
  column.value = pos - row.from + 1
}
async function locate() {
  await nextTick()
  if (!editor || s.mode !== 'code') return
  editor.requestMeasure()
  if (s.codeFocus) {
    const anchor = Math.min(s.codeFocus.offset, editor.state.doc.length)
    editor.dispatch({selection: {anchor}, effects: EditorView.scrollIntoView(anchor, {y: 'center'})})
    s.codeFocus = null
  }
  editor.focus()
}

onMounted(() => {
  editor = new EditorView({
    parent: container.value,
    state: EditorState.create({
      doc: s.code.replaceAll('\r\n', '\n'),
      extensions: [
        EditorView.contentAttributes.of({'aria-label': 'JavaScript 事件代码', spellcheck: 'false'}),
        wrapping.of(wrap.value ? EditorView.lineWrapping : []),
        lineNumbers(),
        foldGutter(),
        history(),
        drawSelection(),
        indentOnInput(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        bracketMatching(),
        closeBrackets(),
        javascript(),
        syntaxHighlighting(syntax),
        linter(lint, {delay: 300}),
        lintGutter(),
        autocompletion({override: [completion], activateOnTypingDelay: 80, maxRenderedOptions: 16}),
        keymap.of([
          ...closeBracketsKeymap,
          ...completionKeymap,
          {key: 'Tab', run: acceptCompletion},
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          indentWithTab
        ]),
        EditorState.phrases.of({
          Find: '查找',
          Replace: '替换',
          next: '下一个',
          previous: '上一个',
          replace: '替换',
          'replace all': '全部替换',
          all: '全部',
          'match case': '区分大小写',
          'by word': '全字匹配',
          regexp: '正则表达式',
          close: '关闭'
        }),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            editorText = update.state.doc.sliceString(0, undefined, lineBreak)
            s.code = editorText
          }
          if (update.selectionSet || update.docChanged) position(update.view)
        })
      ]
    })
  })
  locate()
})
watch(
  () => s.code,
  value => {
    if (!editor || editorText === value) return
    const doc = editor.state.doc
    const current = doc.toString()
    const next = value.replaceAll('\r\n', '\n')
    if (current !== next) {
      const from = next.startsWith(current) ? doc.length : 0
      editor.dispatch({changes: {from, to: doc.length, insert: next.slice(from)}})
    }
  }
)
watch(
  () => s.active.id,
  id => {
    currentNode.value = id
  }
)
watch(() => [s.codeFocus, s.mode], locate)
onBeforeUnmount(() => {
  editor?.destroy()
  editor = null
})
</script>
