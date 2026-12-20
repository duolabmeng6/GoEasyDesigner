import {toRaw} from 'vue'
import {
  ROOT,
  clamp,
  constrain,
  controlBounds,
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

// A library click has no pointer target. Look for the closest free space
// to the centre, preferring a small gap. Drag-and-drop always uses its point.
function placeByClick(parent, item, siblings) {
  const {top, right, bottom} = controlBounds(item, parent)
  const maxX = right - item.width
  const maxY = bottom - item.height
  const cx = Math.round(maxX / 2)
  const cy = Math.round((top + maxY) / 2)
  const byLeft = siblings.filter(node => !node.hidden).sort((a, b) => a.x - b.x)
  for (const gap of [12, 0]) {
    const rows = new Set([cy, top, maxY])
    for (const node of byLeft) {
      rows.add(node.y + node.height + gap)
      rows.add(node.y - item.height - gap)
    }
    let best,
      score = Infinity
    // For each possible row, sweep the occupied horizontal intervals once.
    // Between two edges moving closer to the centre can only improve the fit.
    for (const y of rows) {
      const dy = (y - cy) ** 2
      if (y < top || y > maxY || dy >= score) continue
      let left = 0
      function tryGap(end) {
        if (end < left) return
        const x = clamp(cx, left, end)
        const distance = dy + (x - cx) ** 2
        if (distance < score) {
          score = distance
          best = {x, y}
        }
      }
      for (const node of byLeft) {
        if (node.y >= y + item.height + gap || node.y + node.height + gap <= y) continue
        tryGap(node.x - item.width - gap)
        left = Math.max(left, node.x + node.width + gap)
        if (left > maxX) break
      }
      tryGap(maxX)
    }
    if (best) {
      Object.assign(item, best)
      return
    }
  }
  // No free rectangle fits. Offset the new selection to keep it reachable.
  const offset = ((byLeft.length % 7) + 1) * 10
  item.x = Math.min(maxX, cx + offset)
  item.y = Math.min(maxY, cy + offset)
}

export function addControl(design, type, position, parentId = ROOT) {
  const parent = getControl(design, parentId)
  if (!parent || !isParent(parent.type)) throw new Error('请选择窗口或容器')
  if (design.controls.length >= MAX_CONTROLS) throw new Error('窗口最多容纳 ' + MAX_CONTROLS + ' 个控件')
  if (parent.id !== ROOT) checkDepth(indexDesign(design), parent)
  const {x, y} = position ?? {x: 0, y: 0}
  const item = makeControl(
    type,
    nextName(toRaw(design), type),
    x,
    y,
    parentId,
    parent.type === 'tabs' ? parent.value : 0
  )
  constrain(item, parent)
  if (!position) placeByClick(parent, item, children(toRaw(design), parentId, item.page))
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
    commit(value, key, single, codeChange) {
      const entry = capture(value, list[current], single)
      if (!codeChange && matches(entry, list[current])) return
      if (codeChange) entry.codeChange = codeChange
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
    // Only a reviewed multi-file edit owns a code transition. Regular text
    // edits stay in CodeMirror's history and must never be silently discarded.
    transition(offset) {
      if (offset < 0 && current === 0) return
      const code = list[offset < 0 ? current : current + 1]?.codeChange
      if (!code) return
      return offset < 0 ? {from: code.after, to: code.before} : {from: code.before, to: code.after}
    },
    setSaved(value) {
      saved = capture(value)
      lastKey = undefined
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
