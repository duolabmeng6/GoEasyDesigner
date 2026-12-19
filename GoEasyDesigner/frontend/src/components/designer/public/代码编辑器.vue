<template>
  <div ref="container" class="code-editor" @keydown.capture="pasteOnWebKit" />
</template>

<script setup>
import {onMounted, onBeforeUnmount, ref, watch} from 'vue'
import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import TypescriptWorker from 'monaco-editor/language/typescript/ts.worker?worker'
import {ElMessage} from 'element-plus'
import {clipboardText, isDesktop} from '@/desktop.js'
import {useAppStore} from '@/stores/appStore'
import runtimeDocs from '@/helpDoc/wails3.json'
import keywords from '@/编辑器/编辑器提示数据.js'
import syntax from '@/编辑器/编辑器语法文件.js'

const store = useAppStore()
const value = defineModel('value', {type: String, default: ''})
const container = ref(null)
let editor
let completion
let tokens

self.MonacoEnvironment = {
  getWorker(_, label) {
    return label === 'javascript' || label === 'typescript' ? new TypescriptWorker() : new EditorWorker()
  }
}

function provideCompletionItems(model, position) {
  const word = model.getWordUntilPosition(position)
  const prefix = word.word.toLowerCase()
  const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn)
  const kind = monaco.languages.CompletionItemKind.Function
  const suggestions = []
  for (const [key, item] of Object.entries({...keywords, ...store.keywordMappings})) {
    if (key.toLowerCase().startsWith(prefix)) suggestions.push({...item, range, kind})
  }
  for (const {label, help, doc} of runtimeDocs) {
    if (label.toLowerCase().startsWith(prefix) || help.toLowerCase().startsWith(prefix)) {
      suggestions.push({label, insertText: help, documentation: doc, range, kind})
    }
  }
  return {suggestions}
}

onMounted(() => {
  tokens = monaco.languages.setMonarchTokensProvider('javascript', syntax)
  completion = monaco.languages.registerCompletionItemProvider('javascript', {provideCompletionItems})
  editor = monaco.editor.create(container.value, {
    value: value.value,
    language: 'javascript',
    automaticLayout: true,
    formatOnType: true,
    formatOnPaste: true,
    quickSuggestionsDelay: 0,
    // Wails on WebKitGTK and Chromium both expose the same keyboard input surface.
    editContext: false
  })
  editor.onDidChangeModelContent(() => {
    value.value = editor.getValue()
  })
  store.putPosition = putPosition
})

watch(value, code => {
  if (editor && editor.getValue() !== code) editor.setValue(code)
})

// WebKitGTK can deliver an empty paste to Monaco, erasing the selection.
// Intercept just the user's paste shortcut while the text editor has focus.
async function pasteOnWebKit(event) {
  if (!isDesktop || !navigator.platform.startsWith('Linux') || !editor?.hasTextFocus()) return
  if (!event.ctrlKey || event.altKey || event.key.toLowerCase() !== 'v') return
  event.preventDefault()
  event.stopPropagation()
  const model = editor.getModel()
  const version = model.getVersionId()
  try {
    const text = await clipboardText()
    if (!text || !editor?.hasTextFocus() || model !== editor.getModel() || version !== model.getVersionId()) return
    editor.trigger('keyboard', 'paste', {text, pasteOnNewLine: false})
  } catch (error) {
    ElMessage.error('无法粘贴剪贴板内容，' + error.message)
  }
}

function putPosition(offset, inserted) {
  requestAnimationFrame(() => {
    if (!editor) return
    const model = editor.getModel()
    const start = model.getPositionAt(offset)
    const lineNumber = Math.min(model.getLineCount(), start.lineNumber + (inserted ? 2 : 0))
    const column = inserted ? model.getLineMaxColumn(lineNumber) : start.column
    editor.layout()
    editor.setPosition({lineNumber, column})
    editor.revealLineInCenter(lineNumber)
    editor.focus()
  })
}

onBeforeUnmount(() => {
  store.putPosition = () => {}
  completion?.dispose()
  tokens?.dispose()
  editor?.dispose()
  editor = null
})
</script>

<style scoped>
.code-editor {
  width: 100%;
  height: 100%;
}
</style>
