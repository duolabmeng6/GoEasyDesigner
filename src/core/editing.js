import {toRaw} from 'vue'
import {
  ROOT,
  controls,
  clamp,
  constrain,
  isParent,
  nextName,
  makeControl,
  getControl,
  indexDesign,
  subtreeIds,
  nameAllocator,
  absolutePosition,
  copy,
  children,
  MAX_CONTROLS,
  MAX_DEPTH
} from '../../window/src/model.js'

// Keep compact native inputs for short lists. Creating thousands of options
// and laying out a multiline editor is deferred until the user asks to edit.
export const LONG_LIST = 200

function checkDepth(index, parent, height = 1) {
  for (let n = parent; n && n.id !== ROOT; n = index.byId.get(n.parent)) height++
  if (height > MAX_DEPTH) throw new Error('容器嵌套最多 ' + MAX_DEPTH + ' 层')
}

export function addControl(design, type, position, parentId = ROOT) {
  const parent = getControl(design, parentId)
  if (!parent || !isParent(parent.type)) throw new Error('请选择窗口或容器')
  if (design.controls.length >= MAX_CONTROLS) throw new Error('窗口最多容纳 ' + MAX_CONTROLS + ' 个控件')
  if (parent.id !== ROOT) checkDepth(indexDesign(design), parent)
  const defaults = controls[type]
  const offset = position ? 0 : (children(toRaw(design), parentId).length % 6) * 12
  const x = position?.x ?? (parent.width - defaults.width) / 2 + offset
  const y = position?.y ?? (parent.height - defaults.height) / 2 + offset
  const item = makeControl(
    type,
    nextName(toRaw(design), type),
    x,
    y,
    parentId,
    parent.type === 'tabs' ? parent.value : 0
  )
  constrain(item, parent)
  design.controls.push(item)
  return item
}

function resizeChildren(index, parent) {
  const items = index.byParent.get(parent.id)
  if (!items) return
  for (const node of items) {
    constrain(node, parent)
    if (isParent(node.type)) resizeChildren(index, node)
  }
}

export function setFrame(design, item, values, index) {
  Object.assign(item, values)
  if (item.id === ROOT) {
    item.width = clamp(Math.round(item.width), 280, 4096)
    item.height = clamp(Math.round(item.height), 180, 4096)
  } else {
    constrain(item, index ? index.byId.get(item.parent) : getControl(design, item.parent))
  }
  if (isParent(item.type) && (item.id === ROOT || 'width' in values || 'height' in values)) {
    resizeChildren(index ?? indexDesign(design), item)
  }
}

function subtreeHeight(index, node) {
  let height = 1
  for (const child of index.byParent.get(node.id) ?? []) {
    height = Math.max(height, 1 + subtreeHeight(index, child))
  }
  return height
}

export function changeParent(design, item, id, index = indexDesign(design)) {
  const parent = index.byId.get(id)
  if (!parent || !isParent(parent.type) || subtreeIds(index, [item.id]).has(id))
    throw new Error('不能把容器放到它自身的子级')
  checkDepth(index, parent, subtreeHeight(index, item))
  const source = absolutePosition(design, item, index)
  const target = absolutePosition(design, parent, index)
  item.parent = id
  item.page = parent.type === 'tabs' ? parent.value : 0
  setFrame(design, item, {x: source.x - target.x, y: source.y - target.y, width: item.width}, index)
}

// Most controls only contain scalar properties and a flat event map. Clone
// lists and any extra structured fields separately to keep the clipboard detached.
function cloneControl(item) {
  const result = {...item, events: {...item.events}}
  for (const key of Object.keys(item)) {
    if (key !== 'events' && item[key] && typeof item[key] === 'object') result[key] = copy(item[key])
  }
  return result
}

export function collect(design, ids, index) {
  const source = toRaw(design)
  const selected = subtreeIds(index ?? indexDesign(source), toRaw(ids))
  return source.controls.filter(item => selected.has(item.id)).map(cloneControl)
}

export function paste(design, nodes) {
  if (design.controls.length + nodes.length > MAX_CONTROLS)
    throw new Error('窗口最多容纳 ' + MAX_CONTROLS + ' 个控件')
  // Prepare and validate a detached batch. No partial edits or reactive pushes
  // while assigning names and resolving children that precede their parents.
  const source = toRaw(design)
  const existing = indexDesign(source)
  const allocate = nameAllocator(source)
  const batch = toRaw(nodes).map(cloneControl)
  const remap = new Map(batch.map(item => [item.id, crypto.randomUUID()]))
  const roots = []
  for (const item of batch) {
    item.id = remap.get(item.id)
    item.name = allocate(item.type)
    if (remap.has(item.parent)) {
      item.parent = remap.get(item.parent)
    } else {
      const parent = existing.byId.get(item.parent) ?? source.window
      item.parent = parent.id
      item.page = parent.type === 'tabs' ? parent.value : 0
      item.x += 16
      item.y += 16
      constrain(item, parent)
      roots.push(item)
    }
    item.events = {}
  }
  const added = indexDesign({window: source.window, controls: batch})
  for (const root of roots) {
    checkDepth(existing, existing.byId.get(root.parent), subtreeHeight(added, root))
    resizeChildren(added, root)
  }
  design.controls.push(...batch)
  return roots.map(item => item.id)
}

export function reorder(design, item, front) {
  const index = design.controls.indexOf(item)
  if (index < 0) return
  design.controls.splice(index, 1)
  if (front) design.controls.push(toRaw(item))
  else design.controls.unshift(toRaw(item))
}

// Align the nearest edge or centre within four screen pixels. Values remain
// integral in the document at any canvas zoom.
export function snapCoordinate(start, size, targets, tolerance) {
  let best = Infinity
  let guide = null
  let value = start
  for (const edge of [start, start + size / 2, start + size]) {
    for (const point of targets) {
      const distance = Math.abs(edge - point)
      if (distance <= tolerance && distance < best) {
        best = distance
        guide = point
        value = start + point - edge
      }
    }
  }
  return {value: Math.round(value), guide}
}

// Store an immutable string per control. Ordinary property edits share all the
// other strings (including large tables) with the previous undo entry.
function capture(value, previous, single) {
  const design = toRaw(value)
  const nodes = design.controls
  if (single && previous && nodes.length === previous.items.length) {
    const index = nodes.indexOf(toRaw(single))
    if (index >= 0) {
      const text = JSON.stringify(nodes[index])
      if (text === previous.items[index]) return previous
      const items = previous.items.slice()
      items[index] = text
      return {header: previous.header, items}
    }
  }
  const header = JSON.stringify({...design, controls: []})
  const items = nodes.map((item, i) => {
    const text = JSON.stringify(item)
    const old = previous?.items[i]
    return old === text ? old : text
  })
  return {header, items}
}

function matches(left, right) {
  return (
    left === right ||
    (left.header === right.header &&
      left.items.length === right.items.length &&
      left.items.every((item, i) => item === right.items[i]))
  )
}

export function snapshotHistory(initial, limit = 80) {
  const list = [capture(initial)]
  let saved = list[0]
  let current = 0
  let lastKey
  let lastTime = 0
  return {
    // Only supply single when NO other control, order or parent can change.
    commit(value, key, single) {
      const entry = capture(value, list[current], single)
      if (matches(entry, list[current])) return
      list.length = current + 1
      if (key && key === lastKey && Date.now() - lastTime < 550) list[current] = entry
      else {
        list.push(entry)
        if (list.length > limit) list.shift()
        current = list.length - 1
      }
      lastTime = Date.now()
      lastKey = key
    },
    step(offset) {
      current = clamp(current + offset, 0, list.length - 1)
      lastKey = undefined
      const {header, items} = list[current]
      const design = JSON.parse(header)
      design.controls = items.map(item => JSON.parse(item))
      return design
    },
    // The user can keep typing while an asynchronous save is in flight. Mark
    // only the version actually sent, and keep it as a distinct undo point.
    beginSave() {
      const entry = list[current]
      lastKey = undefined
      return () => {
        saved = entry
      }
    },
    get dirty() {
      return !matches(saved, list[current])
    },
    get undoable() {
      return current > 0
    },
    get redoable() {
      return current + 1 < list.length
    }
  }
}
