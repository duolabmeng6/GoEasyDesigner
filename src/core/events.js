import {computed, isReactive} from 'vue'
import {pinyin} from 'pinyin-pro'
import {eventLabels, isIdentifier} from '../../window/src/model.js'

import {handlerIndex} from './handlers.js'
export {parseCode, functionsIn, missingHandlers} from './handlers.js'

// Keep every character of the user's source. A binding is an exported JS
// function, never a substring match in a comment or a string.
export function ensureHandler(code, item, event) {
  const name = item.events[event] ?? item.name + eventLabels[event]
  if (!isIdentifier(name) || !eventLabels[event]) throw new Error('请先为控件设置有效名称')
  const existing = handlerIndex(code).get(name)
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
  handlerIndex(updated)
  return {code: updated, offset: prefix.replaceAll('\r\n', '\n').length, name}
}

// Generated names share phrases on either side of a numeric suffix (按钮42被单击).
// Keep phrases intact for polyphonic text like 银行, and bound retention across projects.
const phrases = new Map()
function pronunciation(text) {
  const cached = phrases.get(text)
  if (cached) return cached
  const options = {toneType: 'none', type: 'array', nonZh: 'consecutive'}
  const result = {
    short: pinyin(text, {...options, pattern: 'first'})
      .join('')
      .toLowerCase(),
    full: pinyin(text, options).join('').toLowerCase()
  }
  if (text.length < 256) {
    if (phrases.size >= 512) phrases.delete(phrases.keys().next().value)
    phrases.set(text, result)
  }
  return result
}

export function searchKeys(label) {
  let short = ''
  let full = ''
  for (const part of label.split(/(\d+)/u)) {
    if (!part) continue
    if (/^[0-9]+$/.test(part)) {
      short += part
      full += part
    } else {
      const keys = pronunciation(part)
      short += keys.short
      full += keys.full
    }
  }
  return {lower: label.toLowerCase(), short, full}
}

export const initials = word => searchKeys(word).short
export const fullPinyin = word => searchKeys(word).full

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

export const windowCalls = [
  ['读取数据', '读取数据()', '读取本机存档，首次返回 null'],
  ['保存数据', '保存数据(数据)', '先读取再保存，传入 JSON 对象或数组'],
  ['导出表格', "导出表格(行数组, '明细')", '传入带表头的二维数组，取消返回 false']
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

function candidate(label, apply, info, type = 'property', keys = searchKeys(label)) {
  const detail = keys.short === keys.lower ? undefined : keys.short
  return {...keys, option: {label, apply, detail, info, type}}
}

function buildSymbols(design) {
  const named = new Map()
  const components = []
  const all = apiHelp.map(([label, sample, info]) =>
    candidate(label, sample, info, sample.includes('(') ? 'function' : 'variable')
  )
  for (const item of design.controls) {
    const label = item.name
    named.set(label, item)
    const keys = searchKeys(label)
    components.push(candidate(label, label, '当前窗口的控件', 'variable', keys))
    all.push(candidate(label, '组件.' + label, '当前窗口的控件', 'variable', keys))
  }
  for (const item of [design.window, ...design.controls]) {
    for (const name of Object.values(item.events)) all.push(candidate(name, name, '已绑定事件', 'function'))
  }
  // Keep the last definition of duplicate names, preserving the original order.
  const unique = [...new Map(all.map(c => [c.option.label, c])).values()]
  return {named, components, all: unique}
}

// Only changes to names, order or event bindings invalidate this per-project list.
// Plain model callers can mutate data without Vue, so never cache those inputs.
const indexes = new WeakMap()
function symbols(design) {
  if (!isReactive(design)) return buildSymbols(design)
  if (!indexes.has(design))
    indexes.set(
      design,
      computed(() => buildSymbols(design))
    )
  return indexes.get(design).value
}

export function suggestions(design, before, query = '') {
  const prefix = query.toLowerCase()
  let options = []
  const component = before.match(/组件\.([$_\p{ID_Continue}]+)\.$/u)
  if (component) {
    const item = symbols(design).named.get(component[1])
    if (item) {
      for (const [key, name] of Object.entries(properties)) {
        if (Object.hasOwn(item, key)) options.push(candidate(name, name, item.name + ' 的' + name))
      }
      if ('items' in item || 'rows' in item)
        options.push(candidate('选中项', '选中项', '当前选中的数据，只读'))
    }
  } else if (before.endsWith('组件.')) {
    options = symbols(design).components
  } else if (before.endsWith('窗口.')) {
    options.push(candidate('标题', '标题', '当前窗口的标题'))
    options.push(
      candidate('有未保存内容', '有未保存内容', '设为 true 后关闭时询问是否放弃，保存后设为 false')
    )
    for (const [name, sample, info] of windowCalls)
      options.push(candidate(name, sample, 'await 窗口.' + sample + ' · ' + info, 'function'))
  } else if (before.endsWith('事件.')) {
    for (const key of ['值', '名称', '类型', '标识']) options.push(candidate(key, key, '当前事件的' + key))
  } else if (!before.endsWith('.')) {
    options = symbols(design).all
  }
  const result = []
  for (const {lower, short, full, option} of options) {
    if (lower.startsWith(prefix) || short.startsWith(prefix) || full.startsWith(prefix)) {
      result.push({...option})
    }
  }
  return result
}
