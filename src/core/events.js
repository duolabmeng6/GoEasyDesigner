import {parse} from 'acorn'
import {pinyin} from 'pinyin-pro'
import {eventLabels, isIdentifier} from '../../window/src/model.js'

export function parseCode(code) {
  return parse(code, {ecmaVersion: 'latest', sourceType: 'module', locations: true})
}

export function functionsIn(code) {
  const found = new Map()
  const namedExports = []
  // CodeMirror represents CRLF with one document position. Parse that same
  // logical text, but leave the stored source unchanged.
  for (const node of parseCode(code.replaceAll('\r\n', '\n')).body) {
    const exported = node.type === 'ExportNamedDeclaration'
    if (exported && !node.source) namedExports.push(...node.specifiers)
    const declaration = exported ? node.declaration : node
    if (!declaration) continue
    if (declaration.type === 'FunctionDeclaration') {
      found.set(declaration.id.name, {exported, callable: true, offset: declaration.id.start})
    }
    if (declaration.type === 'VariableDeclaration') {
      for (const {id, init} of declaration.declarations) {
        if (id.type !== 'Identifier') continue
        const fn = ['ArrowFunctionExpression', 'FunctionExpression'].includes(init?.type)
        found.set(id.name, {exported: exported && fn, callable: fn, offset: id.start})
      }
    }
  }
  for (const {local, exported} of namedExports) {
    const info = found.get(local.name)
    const name = exported.name ?? exported.value
    if (info?.callable && isIdentifier(name)) found.set(name, {...info, exported: true})
  }
  return found
}

// Keep every character of the user's source. A binding is an exported JS
// function, never a substring match in a comment or a string.
export function ensureHandler(code, item, event) {
  const name = item.events[event] ?? item.name + eventLabels[event]
  if (!isIdentifier(name) || !eventLabels[event]) throw new Error('请先为控件设置有效名称')
  const existing = functionsIn(code).get(name)
  if (existing) {
    if (!existing.exported) throw new Error('已有同名定义，请将 ' + name + ' 导出为事件函数')
    return {code, offset: existing.offset, name}
  }
  const newline = code.includes('\r\n') ? '\r\n' : '\n'
  const prefix =
    code +
    (code.endsWith(newline) ? newline : newline + newline) +
    'export async function ' +
    name +
    '(事件) {' +
    newline +
    '  '
  const updated = prefix + newline + '}' + newline
  parseCode(updated)
  return {code: updated, offset: prefix.replaceAll('\r\n', '\n').length, name}
}

export function missingHandlers(design, code) {
  const found = functionsIn(code)
  return [
    ...new Set(
      [design.window, ...design.controls]
        .flatMap(item => Object.values(item.events))
        .filter(name => !found.get(name)?.exported)
    )
  ]
}

export function initials(word) {
  return pinyin(word, {toneType: 'none', type: 'array', pattern: 'first', nonZh: 'consecutive'})
    .join('')
    .toLowerCase()
}

export function fullPinyin(word) {
  return pinyin(word, {toneType: 'none', type: 'array', nonZh: 'consecutive'}).join('').toLowerCase()
}

export const apiHelp = [
  ['弹窗', "弹窗('祖国 你好')", '显示系统消息框，可指定第二个参数作为标题'],
  ['确认框', "确认框('是否继续？')", '返回确认结果，搭配 await 使用'],
  ['输出', "输出('调试内容')", '在设计器的运行日志中打印内容'],
  ['取时间', '取时间()', '读取当前时间'],
  ['关闭窗口', '关闭窗口()', '关闭当前应用窗口'],
  ['窗口', '窗口.标题', '读取或修改应用窗口标题'],
  ['组件', '组件.', '通过控件名称读写属性'],
  ['事件', '事件.值', '本次输入或选中项的值']
]

const properties = {
  text: '文本',
  disabled: '禁用',
  hidden: '可见',
  checked: '选中',
  value: '值',
  items: '选项',
  rows: '数据',
  width: '宽度',
  height: '高度',
  x: '左边',
  y: '顶边'
}

export function suggestions(design, before, query = '') {
  const prefix = query.toLowerCase()
  const result = []
  function add(label, apply, info, type = 'property') {
    const key = initials(label)
    if (
      !label.toLowerCase().startsWith(prefix) &&
      !key.startsWith(prefix) &&
      !fullPinyin(label).startsWith(prefix)
    )
      return
    result.push({label, apply, detail: key === label.toLowerCase() ? undefined : key, info, type})
  }

  const component = before.match(/组件\.([$_\p{ID_Continue}]+)\.$/u)
  if (component) {
    const item = design.controls.find(node => node.name === component[1])
    if (item) {
      for (const [key, name] of Object.entries(properties)) {
        if (Object.hasOwn(item, key)) add(name, name, item.name + ' 的' + name)
      }
      if ('items' in item || 'rows' in item) add('选中项', '选中项', '当前选中的数据，只读')
    }
  } else if (before.endsWith('组件.')) {
    for (const item of design.controls) add(item.name, item.name, '当前窗口的控件', 'variable')
  } else if (before.endsWith('窗口.')) {
    add('标题', '标题', '当前窗口的标题')
  } else if (before.endsWith('事件.')) {
    for (const key of ['值', '名称', '类型', '标识']) add(key, key, '当前事件的' + key)
  } else if (!before.endsWith('.')) {
    for (const [name, example, info] of apiHelp)
      add(name, example, info, example.includes('(') ? 'function' : 'variable')
    for (const item of design.controls) add(item.name, '组件.' + item.name, '当前窗口的控件', 'variable')
    for (const node of [design.window, ...design.controls]) {
      for (const handler of Object.values(node.events)) add(handler, handler, '已绑定事件', 'function')
    }
  }
  return [...new Map(result.map(s => [s.label, s])).values()]
}
