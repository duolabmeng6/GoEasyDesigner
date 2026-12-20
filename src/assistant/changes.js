import {
  controls,
  ROOT,
  makeControl,
  validateDesign,
  isIdentifier,
  copy,
  MAX_CONTROLS
} from '../../window/src/model.js'
import {missingHandlers} from '../core/handlers.js'
import {componentReferences} from '../core/references.js'

export const planVersion = 1
const limit = 8 * 1024 * 1024
const bytes = new TextEncoder()
const fields = ['op', 'name', 'type', 'parent', 'props', 'events']
const layout = ['x', 'y', 'page', 'disabled', 'hidden']

function object(value, label, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(label + ' 应为对象')
  if (allowed) {
    for (const key of Object.keys(value))
      if (!allowed.includes(key)) throw new Error(label + ' 不支持 ' + key)
  }
}

function text(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(label + ' 不能为空')
  return value
}

export function catalog(type) {
  if (type && !Object.hasOwn(controls, type)) throw new Error('未知控件 ' + type)
  return Object.fromEntries(
    Object.entries(controls)
      .filter(([key]) => !type || type === key)
      .map(([key, {label, width, height, events, defaults}]) => [
        key,
        {label, props: {width, height, ...defaults}, events}
      ])
  )
}

// Normalize JSON indentation but include every character of the user's script.
export async function revision({design, code}) {
  const input = bytes.encode(JSON.stringify(design) + '\n' + code)
  const hash = await crypto.subtle.digest('SHA-256', input)
  return Array.from(new Uint8Array(hash).slice(0, 10), b => b.toString(16).padStart(2, '0')).join('')
}

export function parsePlan(input) {
  if (typeof input !== 'string' || bytes.encode(input).length > limit)
    throw new Error('方案必须是小于 8 MB 的 JSON 文本')
  const json = input.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1')
  let plan
  try {
    plan = JSON.parse(json)
  } catch {
    throw new Error('无法读取方案。请提供一个完整的 JSON 对象，不要附带解释。')
  }
  object(plan, '方案', ['version', 'base', 'title', 'changes', 'edits', 'append'])
  if (plan.version !== planVersion) throw new Error('仅支持版本 1 的修改方案')
  text(plan.base, '方案的 base')
  if (plan.title !== undefined && (typeof plan.title !== 'string' || plan.title.length > 150))
    throw new Error('方案标题最多 150 个字符')
  for (const key of ['changes', 'edits']) {
    if (plan[key] !== undefined && (!Array.isArray(plan[key]) || plan[key].length > 2 * MAX_CONTROLS))
      throw new Error(key + ' 应为不超过 ' + 2 * MAX_CONTROLS + ' 项的数组')
  }
  if (plan.append !== undefined && typeof plan.append !== 'string')
    throw new Error('append 应为 JavaScript 文本')
  return plan
}

function changeDesign(design, changes) {
  const nodes = new Map([design.window, ...design.controls].map(item => [item.name, item]))
  const removed = new Set()
  for (const step of changes) {
    object(step, '控件操作', fields)
    const {op, name, type, parent, props = {}, events = {}} = step
    if (!isIdentifier(name)) throw new Error('需要有效的控件名称')
    let node = nodes.get(name)
    if (op === 'add') {
      if (node) throw new Error('已存在同名控件 ' + name)
      if (typeof type !== 'string' || !Object.hasOwn(controls, type) || type === ROOT)
        throw new Error('未知控件类型 ' + type)
      node = makeControl(type, name, 0, 0)
      nodes.set(name, node)
      design.controls.push(node)
    } else {
      if (!node || removed.has(node.id)) throw new Error('找不到控件 ' + name)
      if (op === 'remove') {
        object(step, name, ['name', 'op'])
        if (node.id === ROOT) throw new Error('不能删除主窗口')
        removed.add(node.id)
        continue
      }
      if (op !== 'set' || type !== undefined) throw new Error('请使用 set 更新属性，不能修改控件的类型')
    }
    const spec = controls[node.type]
    const keys = ['width', 'height', ...Object.keys(spec.defaults)]
    if (node.id !== ROOT) keys.push(...layout)
    object(props, name, keys)
    object(events, name + ' 的事件', spec.events)
    Object.assign(node, props)
    if (parent !== undefined) {
      if (node.id === ROOT || !nodes.has(parent)) throw new Error(name + ' 的父容器无效，请先创建容器')
      node.parent = nodes.get(parent).id
    }
    for (const [event, handler] of Object.entries(events)) {
      if (handler === null) delete node.events[event]
      else node.events[event] = handler
    }
  }
  if (removed.size) design.controls = design.controls.filter(node => !removed.has(node.id))
}

function changeCode(code, edits, append) {
  const eol = code.includes('\r\n') ? '\r\n' : '\n'
  const normalize = s => s.replace(/\r?\n/g, eol)
  for (const step of edits) {
    object(step, '代码替换', ['find', 'replace'])
    if (typeof step.replace !== 'string') throw new Error('代码替换缺少 replace 文本')
    const find = normalize(text(step.find, '查找的代码'))
    const pos = code.indexOf(find)
    if (pos < 0 || code.indexOf(find, pos + 1) >= 0)
      throw new Error('替换片段需要在 event.js 中恰好出现一次，请增加上下文')
    code = code.slice(0, pos) + normalize(step.replace) + code.slice(pos + find.length)
  }
  if (append?.trim()) {
    if (code && !code.endsWith('\n')) code += eol
    code += eol + normalize(append) + (!append.endsWith('\n') ? eol : '')
  }
  return code
}

// A proposal never imports the project. Only direct component references
// are statically knowable and dynamic lookups belong to the runtime.
export function checkProject({design, code}) {
  validateDesign(design)
  if (
    typeof code !== 'string' ||
    bytes.encode(code).length > limit ||
    bytes.encode(JSON.stringify(design, null, 2) + '\n').length > limit
  )
    throw new Error('项目文件必须为文本且不能超过 8 MB')
  const missing = missingHandlers(design, code)
  if (missing.length) throw new Error('缺少导出的事件函数 ' + missing.join('、'))
  const names = new Set(design.controls.map(node => node.name))
  for (const {name} of componentReferences(code).references)
    if (!names.has(name)) throw new Error('event.js 引用了不存在的控件 组件.' + name)
}

export async function prepareChange(source, input) {
  const plan = parsePlan(input)
  const base = await revision(source)
  if (plan.base !== base) throw new Error('方案与当前项目版本不同。请保留现有修改，用最新的项目重新生成。')
  const design = copy(source.design)
  changeDesign(design, plan.changes ?? [])
  const code = changeCode(source.code, plan.edits ?? [], plan.append)
  const next = {design, code}
  checkProject(next)
  if (JSON.stringify(source.design) === JSON.stringify(design) && source.code === code)
    throw new Error('方案没有改变界面或事件代码')
  return next
}

export function compareControls(before, after) {
  const source = [before.window, ...before.controls]
  const dest = [after.window, ...after.controls]
  const old = new Map(source.map(n => [n.id, n]))
  const rows = []
  for (const node of dest) {
    const prev = old.get(node.id)
    if (!prev) rows.push({kind: 'added', node, keys: []})
    else {
      old.delete(node.id)
      const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(node)])).filter(
        key => JSON.stringify(prev[key]) !== JSON.stringify(node[key])
      )
      if (keys.length) rows.push({kind: 'updated', node, prev, keys})
    }
  }
  for (const node of old.values()) rows.push({kind: 'removed', node, keys: []})
  return rows
}

// Overlap can be intentional, for example a label over artwork. Report the
// affected siblings to the agent and reviewer without blocking such designs.
export function layoutWarnings(design, limit = 12) {
  const siblings = new Map(),
    warnings = []
  for (const node of design.controls) {
    if (node.hidden) continue
    const key = node.parent + '#' + node.page
    const others = siblings.get(key) ?? []
    for (const other of others) {
      const width = Math.min(node.x + node.width, other.x + other.width) - Math.max(node.x, other.x)
      if (width <= 0) continue
      const height = Math.min(node.y + node.height, other.y + other.height) - Math.max(node.y, other.y)
      if (height <= 0) continue
      warnings.push(other.name + ' 与 ' + node.name + ' 重叠 ' + width + ' × ' + height + ' 像素')
      if (warnings.length >= limit) return warnings
    }
    others.push(node)
    siblings.set(key, others)
  }
  return warnings
}
