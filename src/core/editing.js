import {
  ROOT,
  controls,
  clamp,
  constrain,
  isParent,
  nextName,
  makeControl,
  getControl,
  descendants,
  absolutePosition,
  copy,
  children,
  MAX_CONTROLS,
  MAX_DEPTH
} from '../../window/src/model.js'

function checkDepth(design, parent, height = 1) {
  for (let n = parent; n && n.id !== ROOT; n = getControl(design, n.parent)) height++
  if (height > MAX_DEPTH) throw new Error('容器嵌套最多 ' + MAX_DEPTH + ' 层')
}

export function addControl(design, type, position, parentId = ROOT) {
  const parent = getControl(design, parentId)
  if (!parent || !isParent(parent.type)) throw new Error('请选择窗口或容器')
  if (design.controls.length >= MAX_CONTROLS) throw new Error('窗口最多容纳 ' + MAX_CONTROLS + ' 个控件')
  checkDepth(design, parent)
  const defaults = controls[type]
  const offset = (children(design, parentId).length % 6) * 12
  const x = position?.x ?? (parent.width - defaults.width) / 2 + offset
  const y = position?.y ?? (parent.height - defaults.height) / 2 + offset
  const item = makeControl(
    type,
    nextName(design, type),
    x,
    y,
    parentId,
    parent.type === 'tabs' ? parent.value : 0
  )
  constrain(item, parent)
  design.controls.push(item)
  return item
}

export function resizeChildren(design, parent) {
  for (const node of children(design, parent.id)) {
    constrain(node, parent)
    if (isParent(node.type)) resizeChildren(design, node)
  }
}

export function setFrame(design, item, values) {
  Object.assign(item, values)
  if (item.id === ROOT) {
    item.width = clamp(Math.round(item.width), 280, 4096)
    item.height = clamp(Math.round(item.height), 180, 4096)
  } else {
    constrain(item, getControl(design, item.parent))
  }
  if (item.id === ROOT || 'width' in values || 'height' in values) resizeChildren(design, item)
}

function subtreeHeight(design, node) {
  return 1 + Math.max(0, ...children(design, node.id).map(child => subtreeHeight(design, child)))
}

export function changeParent(design, item, id) {
  const parent = getControl(design, id)
  if (!parent || !isParent(parent.type) || descendants(design, item.id).has(id))
    throw new Error('不能把容器放到它自身的子级')
  checkDepth(design, parent, subtreeHeight(design, item))
  const source = absolutePosition(design, item)
  const target = absolutePosition(design, parent)
  item.parent = id
  item.page = parent.type === 'tabs' ? parent.value : 0
  setFrame(design, item, {x: source.x - target.x, y: source.y - target.y, width: item.width})
}

export function collect(design, ids) {
  const selected = new Set(ids)
  const result = []
  for (const item of design.controls) {
    if (selected.has(item.id)) {
      for (const id of descendants(design, item.id)) selected.add(id)
    }
  }
  for (const item of design.controls) if (selected.has(item.id)) result.push(copy(item))
  return result
}

export function paste(design, nodes) {
  if (design.controls.length + nodes.length > MAX_CONTROLS)
    throw new Error('窗口最多容纳 ' + MAX_CONTROLS + ' 个控件')
  const remap = new Map(nodes.map(item => [item.id, crypto.randomUUID()]))
  const roots = []
  const previous = design.controls.length
  for (const source of nodes) {
    const item = copy(source)
    item.id = remap.get(source.id)
    item.name = nextName(design, source.type)
    if (remap.has(source.parent)) {
      item.parent = remap.get(source.parent)
    } else {
      const parent = getControl(design, source.parent) || design.window
      item.parent = parent.id
      item.page = parent.type === 'tabs' ? parent.value : 0
      item.x += 16
      item.y += 16
      constrain(item, parent)
      roots.push(item.id)
    }
    item.events = {}
    design.controls.push(item)
  }
  try {
    for (const id of roots) {
      const root = getControl(design, id)
      resizeChildren(design, root)
      checkDepth(design, getControl(design, root.parent), subtreeHeight(design, root))
    }
  } catch (error) {
    design.controls.length = previous
    throw error
  }
  return roots
}

export function reorder(design, item, front) {
  const index = design.controls.indexOf(item)
  if (index < 0) return
  design.controls.splice(index, 1)
  if (front) design.controls.push(item)
  else design.controls.unshift(item)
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

export function snapshotHistory(initial, limit = 80) {
  let list = [JSON.stringify(initial)]
  let current = 0
  let lastKey
  let lastTime = 0
  return {
    commit(value, key) {
      const text = JSON.stringify(value)
      if (text === list[current]) return
      list = list.slice(0, current + 1)
      if (key && key === lastKey && Date.now() - lastTime < 550) list[current] = text
      else {
        list.push(text)
        if (list.length > limit) list.shift()
        current = list.length - 1
      }
      lastTime = Date.now()
      lastKey = key
    },
    step(offset) {
      current = clamp(current + offset, 0, list.length - 1)
      lastKey = undefined
      return JSON.parse(list[current])
    },
    get undoable() {
      return current > 0
    },
    get redoable() {
      return current + 1 < list.length
    }
  }
}
