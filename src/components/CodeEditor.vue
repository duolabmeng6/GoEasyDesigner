<template>
  <section class="code-space">
    <aside class="sidebar left-panel code-nav">
      <h2>事件导航</h2>
      <RowList v-slot="{rows}" :rows="navigation">
        <template v-for="{node, event} in rows" :key="(event || '') + ':' + node.id">
          <button
            v-if="!event"
            class="nav-node"
            :class="{chosen: s.active.id === node.id}"
            :title="node.name + ' · ' + eventLabels[controls[node.type].events[0]]"
            @click="s.editEvent(node)"
          >
            <component :is="typeIcons[node.type]" :size="16" />
            <span>{{ node.name }}</span>
            <Plus v-if="!Object.keys(node.events).length" :size="13" />
          </button>
          <button v-else :title="node.events[event]" class="nav-event" @click="s.editEvent(node, event)">
            <Zap :size="13" />
            {{ eventLabels[event] }}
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
        <button class="icon-button small" aria-label="查找代码" title="查找代码" @click="search">
          <Search :size="15" />
        </button>
        <button
          class="icon-button small"
          aria-label="打开中文 API"
          title="中文 API"
          :aria-pressed="showHelp"
          @click="showHelp = !showHelp"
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
    <aside v-if="showHelp" class="sidebar right-panel code-help">
      <h2>中文 API</h2>
      <div class="side-scroll">
        <p>输入拼音首字母，从候选中选择。点击下方示例可插入光标所在位置。</p>
        <button v-for="[name, example, info] in apiHelp" :key="name" @click="insert(example)">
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
import {BookOpen, ChevronUp, FileCode2, Plus, Search, Sparkles, SquareTerminal, Zap} from '@lucide/vue'
import {EditorState} from '@codemirror/state'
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
import {apiHelp, initials, parseCode, suggestions} from '../core/events.js'
import {studioKey} from '../core/studio.js'
import RowList from './RowList.vue'
import {typeIcons} from '../core/icons.js'

const s = inject(studioKey)
const container = ref()
const line = ref(1)
const column = ref(1)
const problem = ref('')
const showHelp = ref(true)
const navigation = computed(() => {
  const result = []
  for (const node of [s.design.window, ...s.design.controls]) {
    result.push({node})
    for (const event of Object.keys(node.events)) result.push({node, event})
  }
  return result
})
let editor
let editorText = s.code
const lineBreak = s.code.includes('\r\n') ? '\r\n' : '\n'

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
watch(() => [s.codeFocus, s.mode], locate)
onBeforeUnmount(() => {
  editor?.destroy()
  editor = null
})
</script>
