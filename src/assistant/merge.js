import {diffLines} from 'diff'
import {copy} from '../../window/src/model.js'
import {checkProject, compareControls} from './changes.js'

const equal = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)
const index = doc => new Map(doc.controls.map(node => [node.id, node]))
const order = doc => doc.controls.map(node => node.id)

// Bound worst-case work on a large replacement. The review can always display
// the complete files even if computing a fine-grained diff is too expensive.
function lines(before, after) {
  if (before.length + after.length > 2000000) return
  return diffLines(before, after, {timeout: 80, maxEditLength: 1500})
}

export function changedLines(before, after) {
  const diff = lines(before, after)
  if (!diff)
    return [
      {text: before, removed: true},
      {text: after, removed: false}
    ]
  const changes = []
  let old = 1,
    next = 1
  for (const {added, removed, value, count} of diff) {
    if (added || removed) {
      const start = removed ? old : next
      changes.push({removed, start, end: start + count - 1, text: value})
    }
    if (!added) old += count
    if (!removed) next += count
  }
  return changes
}

function edits(base, text) {
  const diff = lines(base, text)
  if (!diff) return
  const result = []
  let offset = 0
  let line = 1
  let current
  for (const part of diff) {
    if (!part.added && !part.removed) current = null
    else {
      if (!current) {
        current = {from: offset, to: offset, line, text: ''}
        result.push(current)
      }
      if (part.removed) current.to += part.value.length
      else current.text += part.value
    }
    if (!part.added) {
      offset += part.value.length
      line += part.count
    }
  }
  return result
}

function applyRange(base, start, end, edits) {
  const parts = []
  for (const change of edits) {
    parts.push(base.slice(start, change.from), change.text)
    start = change.to
  }
  return parts.join('') + base.slice(start, end)
}

// Group edits in the ancestor's coordinates. An insertion at the start of a
// replacement competes with it, one just past its end is independent. A long
// replacement may span several edits on the other side of the merge.
export function mergeCode(base, local, disk, resolve) {
  if (local === base) return disk
  if (local === disk || disk === base) return local
  const left = edits(base, local),
    right = edits(base, disk)
  if (!left || !right) return resolve?.(local, disk, 'file', 'event.js · 整个文件')
  const pending = [
    ...left.map(edit => ({...edit, side: 'local'})),
    ...right.map(edit => ({...edit, side: 'disk'}))
  ].sort((a, b) => a.from - b.from)
  let offset = 0
  const parts = []
  for (let i = 0; i < pending.length;) {
    const {from, line} = pending[i]
    let end = from
    const group = {local: [], disk: []}
    while (i < pending.length && (pending[i].from === from || pending[i].from < end)) {
      const change = pending[i++]
      end = Math.max(end, change.to)
      group[change.side].push(change)
    }
    let text
    if (!group.local.length || !group.disk.length) {
      text = applyRange(base, from, end, group.local.length ? group.local : group.disk)
    } else {
      const a = applyRange(base, from, end, group.local)
      const b = applyRange(base, from, end, group.disk)
      text = a === b ? a : resolve?.(a, b, 'code:' + from + '-' + end, 'event.js · 原第 ' + line + ' 行起')
      if (text === undefined) return
    }
    parts.push(base.slice(offset, from), text)
    offset = end
  }
  return parts.join('') + base.slice(offset)
}

// Keep order changes independent of deletions and ordinary appends. A move
// into a deleted parent or another invalid combination fails validation.
function mergeOrder(base, local, disk, resolved, choose) {
  const common = new Set([...base.keys()].filter(id => local.has(id) && disk.has(id) && resolved.has(id)))
  const ids = map => [...map.keys()].filter(id => common.has(id))
  const shared = choose(ids(base), ids(local), ids(disk), '图层顺序')
  const result = new Map(shared.map(id => [id, []]))
  const first = []
  for (const map of [local, disk]) {
    let group = first
    for (const id of map.keys()) {
      if (common.has(id)) group = result.get(id)
      else if (resolved.has(id)) group.push(id)
    }
  }
  return [...new Set([...first, ...shared.flatMap(id => [id, ...result.get(id)])])]
}

export function mergeProject(base, local, disk, resolution = '') {
  const conflicts = []
  const choices = []
  function side(key) {
    return typeof resolution === 'string' ? resolution : resolution.get(key) || ''
  }
  function decide(key, label, left, right, description = label) {
    const selected = side(key)
    conflicts.push(label)
    choices.push({key, label: description, local: left, disk: right, selected})
    return selected === 'local' ? left : right
  }
  function choose(a, b, c, label, key = 'order') {
    if (equal(a, b)) return c
    if (equal(a, c) || equal(b, c)) return b
    return decide(key, label, b, c)
  }
  function fields(a, b, c, label, id) {
    const props = []
    for (const key of new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(c)])) {
      const name = label + ' · ' + key
      const value =
        key === 'events' && a[key] && b[key] && c[key]
          ? fields(a[key], b[key], c[key], name, id)
          : choose(a[key], b[key], c[key], name, JSON.stringify([id, name]))
      if (value !== undefined) props.push([key, value])
    }
    return Object.fromEntries(props)
  }
  const [a, b, c] = [base.design, local.design, disk.design]
  const win = fields(a.window, b.window, c.window, '主窗口', a.window.id)
  const [previous, left, right] = [a, b, c].map(index)
  const resolved = new Map()
  for (const id of new Set([...previous.keys(), ...left.keys(), ...right.keys()])) {
    const old = previous.get(id),
      own = left.get(id),
      other = right.get(id)
    const label = (own ?? other ?? old).name
    const node =
      old && own && other ? fields(old, own, other, label, id) : choose(old, own, other, label, 'node:' + id)
    if (node) resolved.set(id, node)
  }
  const ids = mergeOrder(previous, left, right, resolved, choose)
  const code = mergeCode(base.code, local.code, disk.code, (left, right, key, label) =>
    decide(key, 'event.js', left, right, label)
  )
  const design = {...c, window: win, controls: ids.map(id => resolved.get(id))}
  try {
    checkProject({design, code})
  } catch (error) {
    conflicts.push(error.message)
    const selected = side('project')
    return {
      conflicts,
      choices: [{key: 'project', label: error.message, selected}],
      next: selected === 'local' ? local : disk,
      replace: true
    }
  }
  return {conflicts, choices, next: {design: copy(design), code}, replace: false}
}

export function reviewRecord(title, before, after, extra = {}) {
  const rows = compareControls(before.design, after.design)
  const existing = new Set(before.design.controls.map(n => n.id))
  const kept = new Set(after.design.controls.map(n => n.id))
  const reordered = !equal(
    order(before.design).filter(id => kept.has(id)),
    order(after.design).filter(id => existing.has(id))
  )
  return {title, before, after, rows, reordered, ...extra}
}

export function externalReview(base, before, disk, raw, resolution = '') {
  const {next, conflicts, choices, replace} = mergeProject(base, before, disk, resolution)
  const selected = new Set(choices.map(choice => choice.selected))
  return reviewRecord('外部改动', before, next, {
    base,
    disk,
    raw,
    conflicts,
    choices,
    resolution:
      selected.has('') || !choices.length ? '' : selected.size === 1 ? choices[0].selected : 'mixed',
    replace,
    kind: 'external'
  })
}
