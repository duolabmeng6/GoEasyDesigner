<template>
  <dialog ref="dialog" class="review" aria-labelledby="review-title" @cancel.prevent="back">
    <header class="review-heading">
      <div>
        <small>
          <component :is="external ? Files : Sparkles" :size="14" />
          {{ source }}
        </small>
        <h2 id="review-title" :title="item.title">{{ item.title }}</h2>
      </div>
      <div class="segmented" aria-label="审阅内容">
        <button :aria-pressed="!code" @click="code = false">
          <PanelsTopLeft :size="14" />
          界面预览
        </button>
        <button :aria-pressed="code" @click="code = true">
          <CodeXml :size="15" />
          事件代码
          <i v-if="hasCode" class="modified-dot"></i>
        </button>
      </div>
    </header>
    <section class="review-content">
      <aside class="review-list">
        <details v-if="warnings.length" class="layout-warnings">
          <summary>
            <CircleAlert :size="14" />
            <span>检查控件重叠</span>
            <small>{{ warnings.length }}</small>
            <ChevronRight :size="12" />
          </summary>
          <p v-for="warning in warnings" :key="warning">{{ warning }}</p>
        </details>
        <ReviewChanges
          :rows="item.rows"
          :before="item.before.design"
          :after="item.after.design"
          :focused="focused"
          @locate="locate"
        />
        <p v-if="item.reordered">图层顺序有改动</p>
        <p v-if="!item.rows.length && !item.reordered">控件没有变化</p>
        <button v-if="hasCode" class="review-code-item" :aria-pressed="code" @click="code = true">
          <FileCode2 :size="15" />
          event.js
          <span>已修改</span>
        </button>
      </aside>
      <div class="review-pane">
        <div class="review-bar">
          <div class="segmented" aria-label="选择版本">
            <button v-if="code && hasCode" :aria-pressed="!full" @click="full = false">改动对比</button>
            <button :aria-pressed="!useAfter && (!code || full || !hasCode)" @click="chooseVersion(false)">
              {{ external ? '编辑器' : '修改前' }}
            </button>
            <button :aria-pressed="useAfter && (!code || full || !hasCode)" @click="chooseVersion(true)">
              {{
                item.replace
                  ? item.resolution === 'local'
                    ? '保留本地'
                    : '磁盘版本'
                  : external
                    ? '合并后'
                    : '修改后'
              }}
            </button>
          </div>
          <span class="spacer"></span>
          <template v-if="code">
            <span v-if="hasCode">{{ full ? '完整代码' : 'event.js' }}</span>
            <span v-else>代码没有变化</span>
          </template>
          <template v-else>
            <span>{{ win.width }} × {{ win.height }} · {{ Math.round(scale * 100) }}%</span>
            <button
              v-if="fit < 1"
              class="icon-button small"
              :aria-label="zoomLabel"
              :title="zoomLabel"
              @click="actual = scale !== 1"
            >
              <Maximize v-if="scale === 1" :size="15" />
              <ZoomIn v-else :size="15" />
            </button>
          </template>
        </div>
        <div v-if="code" :key="full + '-' + useAfter" class="review-script">
          <template v-if="full || !hasCode">
            <pre>{{ doc.code }}</pre>
          </template>
          <template v-else>
            <template v-for="(block, index) in diff" :key="index">
              <h4>{{ block.removed ? '移除' : '加入' }} · {{ lineRange(block) }}</h4>
              <pre :class="block.removed ? 'deleted' : 'inserted'">{{ block.text }}</pre>
            </template>
          </template>
        </div>
        <div v-show="!code" ref="preview" class="review-preview">
          <div
            class="review-canvas"
            :style="{
              width: Math.ceil(win.width * scale) + 44 + 'px',
              height: Math.ceil((win.height + 40) * scale) + 44 + 'px'
            }"
          >
            <div
              :style="{
                width: win.width + 'px',
                height: win.height + 40 + 'px',
                transform: 'translate(-50%, -50%) scale(' + scale + ')'
              }"
              class="review-window"
              inert
            >
              <div class="window-chrome">
                <span class="traffic-lights" aria-hidden="true">
                  <i></i>
                  <i></i>
                  <i></i>
                </span>
                <span class="window-caption">{{ win.text }}</span>
              </div>
              <KitSurface
                :key="String(useAfter)"
                :design="view.design"
                :editing="true"
                :is-active="isActive"
              />
              <div v-if="view.outline" class="review-outline" :style="view.outline"></div>
            </div>
          </div>
        </div>
      </div>
    </section>
    <ReviewConflicts v-if="conflict" :item="item" :busy="!!s.busy" :localize="localize" @resolve="resolve" />
    <footer>
      <button v-if="!external" class="ai-link danger" :disabled="!!s.busy" @click="ai.dismiss(true)">
        丢弃方案
      </button>
      <p :class="{danger: reason}" role="status">{{ reason || hint }}</p>
      <button
        v-if="!external && ai.agents?.[ai.provider] && !reason"
        class="ai-link"
        :disabled="!!s.busy || !!ai.busy"
        @click="ai.refine()"
      >
        继续调整
      </button>
      <button class="action" :disabled="!!s.busy" @click="back">返回</button>
      <button
        :class="['action', item.replace && item.resolution === 'disk' ? 'destructive' : 'primary']"
        data-testid="accept-plan"
        :disabled="!!s.busy || !!reason"
        @click="apply"
      >
        {{ item.replace ? '确认选择' : external ? '合并改动' : '采用方案' }}
      </button>
    </footer>
  </dialog>
</template>

<script setup>
import {computed, inject, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {
  ChevronRight,
  CircleAlert,
  CodeXml,
  FileCode2,
  Files,
  PanelsTopLeft,
  Sparkles,
  Maximize,
  ZoomIn
} from '@lucide/vue'
import {studioKey} from '../core/studio.js'
import ReviewChanges from './ReviewChanges.vue'
import {propertyLabels as labels} from '../core/properties.js'
import {ROOT, indexDesign, absolutePosition, eventLabels} from '../../window/src/model.js'
import KitSurface from '../../window/src/KitSurface.vue'
import '../review.css'
import {layoutWarnings} from '../assistant/changes.js'
import {changedLines, externalReview, reviewRecord} from '../assistant/merge.js'
import ReviewConflicts from './ReviewConflicts.vue'

const s = inject(studioKey)
const ai = s.ai
const item = s.modal.item
const dialog = ref()
const error = ref('')
const external = !!item.disk
const conflict = computed(() => !!item.conflicts?.length)
const hasCode = computed(() => item.before.code !== item.after.code)
const code = ref(hasCode.value && !item.rows.length && !item.reordered)
const full = ref(false)
const useAfter = ref(true)
const preview = ref()
const area = ref([500, 330])
const doc = computed(() => (useAfter.value ? item.after : item.before))
const focused = ref('')
const actual = ref(null)
function locate(row) {
  focused.value = row?.node.id ?? ''
  actual.value = null
  if (!row) return
  useAfter.value = row.kind !== 'removed'
  code.value = false
}
function isActive(node) {
  return view.value.reveal.has(node.id)
}
const view = computed(() => {
  const design = doc.value.design
  const reveal = new Set()
  if (!focused.value || focused.value === ROOT) return {design, reveal}
  const tree = indexDesign(design)
  const item = tree.byId.get(focused.value)
  if (!item) return {design, reveal}
  const pages = new Map()
  for (let n = item; n.parent;) {
    reveal.add(n.id)
    const parent = tree.byId.get(n.parent)
    if (parent.type === 'tabs' && n.page !== parent.value) pages.set(parent.id, n.page)
    n = parent
  }
  const {x, y} = absolutePosition(design, item, tree)
  const outline = {left: x + 'px', top: y + 40 + 'px', width: item.width + 'px', height: item.height + 'px'}
  // Review an inactive tab in a view-only copy. Never change the proposed tab.
  const display = pages.size
    ? {...design, controls: design.controls.map(n => (pages.has(n.id) ? {...n, value: pages.get(n.id)} : n))}
    : design
  return {design: display, reveal, outline}
})
const win = computed(() => doc.value.design.window)
const fit = computed(() =>
  Math.max(
    0.01,
    Math.min(1, (area.value[0] - 44) / win.value.width, (area.value[1] - 44) / (win.value.height + 40))
  )
)
// A full window is useful for orientation. At small scales locate a change
// at 1:1, without altering the editor zoom or the actual tab selection.
const scale = computed(() => ((actual.value ?? (view.value.outline && fit.value < 0.7)) ? 1 : fit.value))
const zoomLabel = computed(() => (scale.value === 1 ? '适合窗口' : '原始大小'))
watch(
  [view, scale, code, area],
  () => {
    const pane = preview.value
    if (!pane || code.value) return
    const indicator = pane.querySelector('.review-outline')
    if (scale.value !== 1 || !indicator) {
      pane.scrollTo(0, 0)
      return
    }
    const bounds = pane.getBoundingClientRect()
    const box = indicator.getBoundingClientRect()
    pane.scrollBy(
      box.left - bounds.left + (box.width - pane.clientWidth) / 2,
      box.top - bounds.top + (box.height - pane.clientHeight) / 2
    )
  },
  {flush: 'post'}
)
const warnings = computed(() => layoutWarnings(item.after.design))
const diff = computed(() => changedLines(item.before.code, item.after.code))
const source = external
  ? '对比外部变更'
  : item.kind === 'generate'
    ? (item.provider === 'codex' ? 'Codex' : 'Claude Code') + ' · 审阅方案'
    : item.kind === 'read' || item.kind === 'paste'
      ? '审阅项目方案'
      : '本地示例 · 审阅方案'
const hint = external
  ? '可在设计页撤销本次更改。'
  : hasCode.value
    ? '请检查事件代码。采用后可撤销，保存时写入文件。'
    : '采用后可撤销，保存时写入文件。'
const reason = computed(
  () =>
    error.value ||
    (conflict.value && !item.resolution ? '请选择冲突处理方式。' : '') ||
    (s.running
      ? '请先停止正在运行的项目'
      : ai.stale(item)
        ? '当前内容已经变化，请返回并重新生成。'
        : !external && s.external
          ? '请先对比磁盘上的外部改动。'
          : '')
)
function localize(label) {
  return label
    .split(' · ')
    .map((word, i) => (i ? labels[word] || eventLabels[word] || word : word))
    .join(' · ')
}
function chooseVersion(after) {
  useAfter.value = after
  full.value = code.value
}
function resolve(decisions, key) {
  const {base, before, disk, raw} = item
  if (item.replace) {
    const side = decisions.get('project')
    // A full-version choice must never silently retry a different partial merge.
    Object.assign(
      item,
      reviewRecord(item.title, before, side === 'disk' ? disk : before, {
        resolution: side,
        choices: [{...item.choices[0], selected: side}]
      })
    )
  } else {
    Object.assign(item, externalReview(base, before, disk, raw, decisions))
    if (key) code.value = key.startsWith('code:') || key === 'file'
  }
  useAfter.value = true
  full.value = false
}
function lineRange({start, end}) {
  if (start === undefined) return '完整文件'
  if (end < start) return '无'
  return start === end ? '第 ' + start + ' 行' : '第 ' + start + ' 至 ' + end + ' 行'
}
function back() {
  if (!s.busy) ai.dismiss(false)
}
async function apply() {
  try {
    await ai.accept(item)
  } catch (err) {
    error.value = err.message
  }
}
const observer = new ResizeObserver(([entry]) => {
  if (entry.contentRect.width) area.value = [entry.contentRect.width, entry.contentRect.height]
})
onMounted(() => {
  dialog.value.showModal()
  observer.observe(preview.value)
})
onBeforeUnmount(() => {
  observer.disconnect()
  dialog.value.close()
})
</script>
