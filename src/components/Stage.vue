<template>
  <section class="stage-column">
    <div class="canvas-bar">
      <button class="crumb" :disabled="preview" @click="s.select(ROOT)">
        <AppWindow :size="15" />
        {{ s.design.window.name }}
      </button>
      <template v-if="!preview && s.active.id !== ROOT">
        <ChevronRight :size="12" class="subtle" />
        <span>{{ s.ids.length === 1 ? s.active.name : '已选择 ' + s.ids.length + ' 项' }}</span>
      </template>
      <div class="spacer"></div>
      <template v-if="!preview">
        <button
          class="icon-button small"
          title="显示网格"
          aria-label="显示网格"
          :aria-pressed="s.grid"
          @click="s.grid = !s.grid"
        >
          <Grid3x3 :size="16" />
        </button>
        <button
          class="icon-button small"
          title="智能吸附，按住 Alt 临时关闭"
          aria-label="智能吸附"
          :aria-pressed="s.snap"
          @click="s.snap = !s.snap"
        >
          <Magnet :size="16" />
        </button>
      </template>
      <span v-else>交互预览 · 运行项目可触发代码</span>
    </div>
    <div
      ref="viewport"
      class="stage-viewport"
      :class="{dotted: s.grid && !preview}"
      @pointerdown.self="s.select(ROOT)"
      @dragover.prevent
    >
      <div
        class="scaled-board"
        :style="{width: win.width * s.zoom + 'px', height: (win.height + 40) * s.zoom + 'px'}"
      >
        <div class="board-meta">
          <button title="选择窗口" @click="s.select(ROOT)">
            <PanelsTopLeft :size="13" />
            {{ win.name }}
          </button>
          <span>{{ win.width }} × {{ win.height }}</span>
        </div>
        <div
          class="artboard"
          :style="{width: win.width + 'px', transform: 'scale(' + s.zoom + ')'}"
          :class="{selected: s.active.id === ROOT && !preview}"
          :data-theme="win.theme"
        >
          <div class="window-chrome" @pointerdown="s.select(ROOT)" @dblclick="!preview && s.editEvent(win)">
            <span class="traffic-lights" aria-hidden="true">
              <i></i>
              <i></i>
              <i></i>
            </span>
            <span class="window-caption">{{ win.text }}</span>
          </div>
          <div
            ref="surface"
            class="surface-wrap"
            data-testid="canvas"
            :class="{'is-dragging': dragging}"
            @pointerdown="pointerDown"
            @dblclick.capture="doubleClick"
            @dragover="dragOver"
            @drop="drop"
            @dragleave="leave"
            @contextmenu="showMenu"
          >
            <KitSurface v-if="preview" :design="s.preview" key="preview" />
            <KitSurface
              v-else
              :design="s.design"
              :editing="true"
              :is-active="isActive"
              :tree="s.tree"
              key="design"
            />
            <template v-if="!preview">
              <div v-if="!s.design.controls.length && !ghost" class="empty-canvas">
                <MousePointer2 :size="25" />
                <span>拖入或点击左侧控件</span>
                <button v-if="!s.ai.open" @pointerdown.stop @dblclick.stop @click.stop="s.ai.toggle(true)">
                  <Sparkles :size="15" />
                  用 AI 设计
                </button>
              </div>
              <div v-if="ghost" class="drop-ghost" :style="styleRect(ghost)">
                {{ controls[ghost.type].label }}
              </div>
              <svg v-if="s.selected.length > 1" class="group-outline" aria-hidden="true">
                <path :d="groupPath" />
              </svg>
              <div v-else-if="s.active.id !== ROOT" :style="styleRect(outline)" class="selection-outline">
                <span
                  v-for="edge in handles"
                  :key="edge"
                  class="handle"
                  :class="'handle-' + edge"
                  :data-resize="edge"
                  @pointerdown.stop.prevent="startResize($event, edge)"
                ></span>
                <span v-if="dragging" class="frame-hint">{{ frameHint }}</span>
              </div>
              <i v-if="guides.x != null" class="guide vertical" :style="{left: guides.x + 'px'}"></i>
              <i v-if="guides.y != null" class="guide horizontal" :style="{top: guides.y + 'px'}"></i>
              <div v-if="marquee" class="marquee" :style="styleRect(marquee)"></div>
            </template>
          </div>
        </div>
      </div>
    </div>
    <div class="canvas-footer">
      <button title="显示运行日志" @click="s.logOpen = !s.logOpen" :class="{active: s.logOpen}">
        <SquareTerminal :size="15" />
        运行日志
        <ChevronUp :size="12" :class="{flipped: s.logOpen}" />
      </button>
      <span v-if="s.running" class="run-state">
        <i></i>
        运行中
      </span>
      <span v-else class="subtle counter">{{ s.design.controls.length }} 个控件</span>
      <div class="spacer"></div>
      <button class="icon-button small" title="缩小" aria-label="缩小" @click="s.zoomTo(s.zoom - 0.1)">
        <Minus :size="14" />
      </button>
      <button class="zoom-value" title="恢复 100%" @click="s.zoomTo(1)">
        {{ Math.round(s.zoom * 100) }}%
      </button>
      <button class="icon-button small" title="放大" aria-label="放大" @click="s.zoomTo(s.zoom + 0.1)">
        <Plus :size="14" />
      </button>
      <i class="divider"></i>
      <button class="icon-button small" title="适合画布" aria-label="适合画布" @click="s.zoomTo('fit')">
        <Scan :size="15" />
      </button>
    </div>
    <div
      v-if="context"
      class="popover context-menu"
      @click="closeMenu"
      :style="{left: context.x + 'px', top: context.y + 'px'}"
      @pointerdown.stop
    >
      <button @click="s.editEvent(s.active)">
        <CodeXml />
        编辑事件
      </button>
      <button :disabled="!!s.ai.busy" @click="s.ai.forSelection()">
        <Sparkles />
        用 AI 调整选区
        <kbd>{{ s.isMac ? '⌘K' : 'Ctrl+K' }}</kbd>
      </button>
      <hr />
      <button @click="s.duplicate()">
        <Copy />
        创建副本
      </button>
      <button @click="s.arrange('front')">
        <BringToFront />
        置于顶层
      </button>
      <button @click="s.arrange('back')">
        <SendToBack />
        置于底层
      </button>
      <hr />
      <button class="danger" @click="s.remove()">
        <Trash2 />
        删除控件
      </button>
    </div>
  </section>
</template>

<script setup>
import {computed, inject, nextTick, onBeforeUnmount, onMounted, ref, toRaw, watch} from 'vue'
import {
  AppWindow,
  BringToFront,
  ChevronRight,
  ChevronUp,
  CodeXml,
  Copy,
  Grid3x3,
  Magnet,
  Minus,
  MousePointer2,
  Sparkles,
  PanelsTopLeft,
  Plus,
  Scan,
  SendToBack,
  SquareTerminal,
  Trash2
} from '@lucide/vue'
import KitSurface from '../../window/src/KitSurface.vue'
import {
  absolutePosition,
  clamp,
  constrain,
  controlBounds,
  controls,
  copy,
  isParent,
  ROOT
} from '../../window/src/model.js'
import {setFrame, snapCoordinate} from '../core/editing.js'
import {studioKey} from '../core/studio.js'

const s = inject(studioKey)
const viewport = ref()
const surface = ref()
const preview = computed(() => s.mode === 'preview')
const win = computed(() => s.design.window)
// A selection change matters to hidden controls only. Passing a stable predicate
// lets Vue track that dependency in those controls instead of updating every node.
const isActive = item => s.active === item
const GROUP_PREVIEW_THRESHOLD = 64
const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const dragging = ref(false)
const frameHint = ref('')
const guides = ref({})
const ghost = ref(null)
const marquee = ref(null)
const context = ref(null)
const outline = computed(() => ({
  width: s.active.width,
  height: s.active.height,
  ...absolutePosition(s.design, s.active, s.tree)
}))
// One path keeps a large marquee from mounting thousands of overlay elements.
const groupPath = computed(() => {
  let path = ''
  const {design, tree} = s
  for (const item of s.selected) {
    const {x, y} = item.parent === ROOT ? item : absolutePosition(design, item, tree)
    path += `M${x} ${y}h${item.width}v${item.height}H${x}Z`
  }
  return path
})
const styleRect = ({x, y, width, height}) => ({
  left: x + 'px',
  top: y + 'px',
  width: width + 'px',
  height: height + 'px'
})

function fit() {
  if (!s.fit || !viewport.value || s.mode === 'code') return
  const {clientWidth, clientHeight} = viewport.value
  if (!clientWidth || !clientHeight) return
  const scale = Math.min(
    1,
    (clientWidth - 90) / win.value.width,
    (clientHeight - 104) / (win.value.height + 40)
  )
  s.zoom = Math.max(0.1, Math.floor(scale * 100) / 100)
}
const observer = new ResizeObserver(fit)
// v-show changes the code pane in its updated hook. Measure after that hook
// so the canvas never fits to half the available height during a mode change.
watch(
  () => [win.value.width, win.value.height, s.fit, s.mode],
  () => nextTick(fit)
)
onMounted(() => {
  observer.observe(viewport.value)
  document.addEventListener('pointerdown', closeMenu)
  document.addEventListener('keydown', closeMenu)
})
onBeforeUnmount(() => {
  observer.disconnect()
  stopTracking()
  document.removeEventListener('pointerdown', closeMenu)
  document.removeEventListener('keydown', closeMenu)
})

function localPoint(event) {
  const rect = surface.value.getBoundingClientRect()
  return {x: (event.clientX - rect.left) / s.zoom, y: (event.clientY - rect.top) / s.zoom}
}
function hit(event) {
  const el = event.target.closest('[data-control-id]')
  return el ? s.get(el.dataset.controlId) : win.value
}
function placement(event) {
  const type = event.dataTransfer.getData('application/x-ed-control') || s.dragType
  if (!Object.hasOwn(controls, type) || type === ROOT) return
  const pt = localPoint(event)
  const item = hit(event)
  const parent = isParent(item.type) ? item : s.get(item.parent)
  const origin = absolutePosition(s.design, parent, s.tree)
  const {width, height} = controls[type]
  const rect = {x: pt.x - origin.x - width / 2, y: pt.y - origin.y - height / 2, type, width, height}
  constrain(rect, parent)
  return {parent, rect, origin}
}
function dragOver(event) {
  event.preventDefault()
  if (preview.value) return
  const data = placement(event)
  if (!data) return
  event.dataTransfer.dropEffect = 'copy'
  const {rect, origin} = data
  ghost.value = {...rect, x: rect.x + origin.x, y: rect.y + origin.y}
}
function leave(event) {
  if (!surface.value.contains(event.relatedTarget)) ghost.value = null
}
function drop(event) {
  event.preventDefault()
  if (preview.value) return
  const data = placement(event)
  ghost.value = null
  s.dragType = null
  if (data) s.add(data.rect.type, data.rect, data.parent.id)
}
watch(
  () => s.dragType,
  value => {
    if (!value) ghost.value = null
  }
)
function doubleClick(event) {
  if (!preview.value && !event.target.closest('[data-resize]')) s.editEvent(hit(event))
}
function closeMenu() {
  context.value = null
}
function showMenu(event) {
  if (preview.value) return
  event.preventDefault()
  const item = hit(event)
  if (!s.ids.includes(item.id)) s.select(item.id)
  else if (s.active !== item) s.ids = [...s.ids.filter(id => id !== item.id), item.id]
  if (item.id !== ROOT)
    context.value = {
      x: Math.min(event.clientX, innerWidth - 200),
      y: Math.min(event.clientY, innerHeight - 244)
    }
}

let stopTracking = () => {}
function track(start, onMove, onEnd) {
  stopTracking()
  const design = s.design
  const id = start.pointerId
  const origin = localPoint(start)
  let moved = false
  const move = event => {
    if (event.pointerId !== id) return
    if (s.design !== design || s.mode !== 'design') return finish()
    const pt = localPoint(event)
    const dx = Math.round(pt.x - origin.x)
    const dy = Math.round(pt.y - origin.y)
    if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return
    moved = true
    onMove(dx, dy, event)
  }
  const up = event => {
    if (event.pointerId !== id) return
    stopTracking()
  }
  function finish() {
    stopTracking = () => {}
    window.removeEventListener('blur', finish)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    guides.value = {}
    dragging.value = false
    marquee.value = null
    s.flushDrag?.()
    if (moved && s.design === design) onEnd()
  }
  stopTracking = finish
  window.addEventListener('blur', finish)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}

watch(
  () => [s.design, s.mode],
  () => stopTracking()
)

// Move the original elements in place, preserving sibling order and moving
// container children with their parent. The outline uses the same canvas units.
function groupPreview() {
  const ids = new Set(toRaw(s.ids))
  const elements = [...surface.value.querySelectorAll('.kit-node')].filter(el =>
    ids.has(el.dataset.controlId)
  )
  const path = surface.value.querySelector('.group-outline path')
  if (path) elements.push(path)
  return offset => {
    for (const el of elements) el.style.translate = offset
  }
}

function pointerDown(event) {
  if (preview.value || event.button !== 0) return
  event.preventDefault()
  document.activeElement?.blur()
  const item = hit(event)
  const start = localPoint(event)
  if (item.id === ROOT) {
    s.select(ROOT)
    track(
      event,
      (dx, dy) => {
        const rect = {
          x: Math.min(start.x, start.x + dx),
          y: Math.min(start.y, start.y + dy),
          width: Math.abs(dx),
          height: Math.abs(dy)
        }
        marquee.value = rect
        // Hit testing is a one-off read. Avoid creating subscriptions to every frame.
        const selection = []
        for (const node of toRaw(s.design).controls) {
          if (
            node.parent === ROOT &&
            !node.hidden &&
            node.x < rect.x + rect.width &&
            node.x + node.width > rect.x &&
            node.y < rect.y + rect.height &&
            node.y + node.height > rect.y
          )
            selection.push(node.id)
        }
        if (!selection.length) selection.push(ROOT)
        const current = toRaw(s.ids)
        if (selection.length !== current.length || selection.some((id, i) => id !== current[i]))
          s.ids = selection
      },
      () => {}
    )
    return
  }
  if (event.shiftKey || event.metaKey || event.ctrlKey) {
    s.select(item.id, true)
    return
  }
  if (!s.ids.includes(item.id)) s.select(item.id)
  if (item.type === 'tabs') {
    const origin = absolutePosition(s.design, item, s.tree)
    if (start.y < origin.y + 38) {
      const index = Math.floor(((start.x - origin.x) / item.width) * item.items.length)
      s.change('value', clamp(index, 0, item.items.length - 1))
    }
  }
  const group = s.selected.map(node => ({node, x: node.x, y: node.y}))
  const design = s.design
  let shift = group.length >= GROUP_PREVIEW_THRESHOLD ? groupPreview() : null
  function moveGroup(dx, dy) {
    for (const {node, x, y} of group) {
      node.x = x + dx
      node.y = y + dy
    }
    frameHint.value = `X ${item.x}  Y ${item.y}`
  }
  const parent = s.get(item.parent)
  const origin = absolutePosition(s.design, parent, s.tree)
  const left = Math.min(...group.map(v => v.x))
  const right = Math.max(...group.map(v => v.x + v.node.width))
  const top = Math.min(...group.map(v => v.y))
  const bottom = Math.max(...group.map(v => v.y + v.node.height))
  let lines
  function snapLines() {
    const x = [0, parent.width / 2, parent.width]
    const y = [0, parent.height / 2, parent.height]
    for (const node of s.tree.byParent.get(parent.id) ?? []) {
      if (node === item || node.page !== item.page || node.hidden) continue
      x.push(node.x, node.x + node.width / 2, node.x + node.width)
      y.push(node.y, node.y + node.height / 2, node.y + node.height)
    }
    return {x, y}
  }
  track(
    event,
    (dx, dy, cursor) => {
      dragging.value = true
      s.transforming = true
      guides.value = {}
      if (s.snap && !cursor.altKey && group.length === 1) {
        lines ??= snapLines()
        const x = snapCoordinate(group[0].x + dx, item.width, lines.x, 4 / s.zoom)
        const y = snapCoordinate(group[0].y + dy, item.height, lines.y, 4 / s.zoom)
        if (x.guide !== null) guides.value.x = origin.x + x.guide
        if (y.guide !== null) guides.value.y = origin.y + y.guide
        dx = x.value - group[0].x
        dy = y.value - group[0].y
      }
      dx = clamp(dx, -left, parent.width - right)
      dy = clamp(dy, (parent.type === 'tabs' ? 38 : 0) - top, parent.height - bottom)
      if (!shift) return moveGroup(dx, dy)
      shift(`${dx}px ${dy}px`)
      // Release or a command such as Save needs the current model. Continue
      // any remaining moves normally so the same offset isn't applied twice.
      s.flushDrag = () => {
        shift('')
        shift = null
        s.flushDrag = null
        if (s.design === design) moveGroup(dx, dy)
      }
    },
    () => s.commit()
  )
}

function startResize(event, edge) {
  const item = s.active
  const start = copy(item)
  const {top, right, bottom, minWidth, minHeight} = controlBounds(item, s.get(item.parent))
  track(
    event,
    (dx, dy) => {
      dragging.value = true
      s.transforming = true
      let {x, y, width, height} = start
      if (edge.includes('e')) width = clamp(width + dx, minWidth, right - x)
      if (edge.includes('s')) height = clamp(height + dy, minHeight, bottom - y)
      if (edge.includes('w')) {
        x = clamp(x + dx, 0, start.x + width - minWidth)
        width = start.x + width - x
      }
      if (edge.includes('n')) {
        y = clamp(y + dy, top, start.y + height - minHeight)
        height = start.y + height - y
      }
      setFrame(s.design, item, {x, y, width, height}, s.tree)
      frameHint.value = `${width} × ${height}`
    },
    () => s.commit()
  )
}
</script>
