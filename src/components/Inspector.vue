<template>
  <aside class="sidebar right-panel" aria-label="检查器">
    <div class="side-tabs">
      <div class="segmented">
        <button :aria-pressed="s.inspector === 'properties'" @click="s.inspector = 'properties'">属性</button>
        <button :aria-pressed="s.inspector === 'events'" @click="s.inspector = 'events'">事件</button>
      </div>
    </div>
    <!-- List controls own an expandable editor. Other controls of the same
         type can reuse their field elements when selection moves. -->
    <div :key="item.rows || item.items ? 'list-' + item.id : item.type" class="side-scroll inspector">
      <header class="inspector-heading">
        <span class="type-icon"><component :is="typeIcons[item.type]" :size="17" /></span>
        <strong>{{ s.ids.length > 1 ? '已选择 ' + s.ids.length + ' 项' : controls[item.type].label }}</strong>
        <div class="spacer"></div>
        <template v-if="!isWindow">
          <button class="icon-button small" title="创建副本" aria-label="创建副本" @click="s.duplicate()">
            <Copy :size="15" />
          </button>
          <button class="icon-button small" title="删除" aria-label="删除控件" @click="s.remove()">
            <Trash2 :size="15" />
          </button>
        </template>
      </header>
      <template v-if="s.inspector === 'properties'">
        <div v-if="s.ids.length === 1" class="inspector-section identity">
          <Field prop="name" label="名称" />
          <Field
            v-if="'text' in item && !['input', 'textarea'].includes(item.type)"
            prop="text"
            :label="isWindow ? '标题' : '文本'"
            :area="item.type === 'label' ? 2 : 0"
          />
        </div>
        <section class="inspector-section">
          <h3>布局</h3>
          <div v-if="s.ids.length === 1" class="frame-grid">
            <template v-if="!isWindow">
              <Field label="X" prop="x" :min="0" />
              <Field label="Y" prop="y" :min="0" />
            </template>
            <Field label="宽" prop="width" :min="1" />
            <Field label="高" prop="height" :min="1" />
          </div>
          <div v-if="!isWindow" class="align-group">
            <button
              v-for="[name, title, icon] in alignments"
              :key="name"
              :title="title"
              :aria-label="title"
              @click="s.arrange(name)"
            >
              <component :is="icon" :size="15" />
            </button>
          </div>
          <template v-if="!isWindow && s.ids.length === 1">
            <Field v-if="parents.length > 1" prop="parent" label="父容器" :options="parents" />
            <Field
              v-if="parent?.type === 'tabs'"
              prop="page"
              label="所在页"
              :options="choices(parent.items)"
            />
          </template>
        </section>
        <template v-if="s.ids.length === 1">
          <section v-if="isWindow" class="inspector-section">
            <h3>窗口外观</h3>
            <Field prop="theme" label="外观" :options="Object.entries(themes)" />
            <div class="field">
              <span>强调色</span>
              <div class="swatches">
                <button
                  v-for="color in accents"
                  :key="color"
                  :style="{backgroundColor: color}"
                  :aria-label="color"
                  :aria-pressed="color === item.accent"
                  @click="s.change('accent', color)"
                >
                  <Check v-if="color === item.accent" :size="12" :stroke-width="3" />
                </button>
                <input
                  type="color"
                  aria-label="自定义强调色"
                  :value="item.accent"
                  @input="s.change('accent', $event.target.value)"
                />
              </div>
            </div>
            <Field prop="resizable" label="允许调整窗口大小" />
          </section>
          <section v-if="hasAppearance" class="inspector-section">
            <h3>{{ item.type === 'input' || item.type === 'textarea' ? '输入' : '外观' }}</h3>
            <template v-if="item.type === 'button'">
              <Field
                label="样式"
                prop="variant"
                :options="[
                  ['primary', '主要'],
                  ['secondary', '标准'],
                  ['plain', '无边框'],
                  ['destructive', '危险操作']
                ]"
              />
              <Field
                label="图标"
                prop="icon"
                :options="[
                  ['', '无'],
                  ['send', '纸飞机'],
                  ['plus', '添加'],
                  ['heart', '心形'],
                  ['check', '勾选'],
                  ['star', '星标'],
                  ['share', '分享']
                ]"
              />
            </template>
            <template v-if="item.type === 'label'">
              <Field prop="size" label="字号" :min="9" :max="120" />
              <Field
                prop="weight"
                label="字重"
                :options="[
                  [400, '常规'],
                  [500, '中等'],
                  [600, '半粗'],
                  [700, '粗体']
                ]"
              />
              <Field
                prop="align"
                label="对齐"
                :options="[
                  ['left', '左对齐'],
                  ['center', '居中'],
                  ['right', '右对齐']
                ]"
              />
              <div class="field">
                <span>文字颜色</span>
                <ColorWell prop="color" label="文字颜色" />
              </div>
            </template>
            <template v-if="'placeholder' in item">
              <Field prop="text" label="内容" :area="item.type === 'textarea' ? 4 : 0" />
              <Field prop="placeholder" label="占位文字" />
              <Field v-if="'password' in item" prop="password" label="密码显示" />
            </template>
            <Field
              v-if="item.type === 'picture'"
              prop="art"
              label="插图"
              :options="[
                ['morning', '山湖晨曦'],
                ['night', '静谧夜色'],
                ['forest', '青山湖畔']
              ]"
            />
            <Field v-if="'radius' in item" prop="radius" label="圆角" :min="0" :max="100" />
            <Field v-if="'border' in item" prop="border" label="边框" />
            <div v-if="'background' in item" class="field">
              <span>背景颜色</span>
              <ColorWell prop="background" label="背景颜色" />
            </div>
          </section>
          <section
            v-if="item.items || item.rows || 'checked' in item || 'min' in item"
            class="inspector-section"
          >
            <h3>数据</h3>
            <Field v-if="item.type === 'radio'" prop="group" label="分组名称" />
            <Field v-if="'checked' in item" prop="checked" label="默认选中" />
            <template v-if="'min' in item">
              <Field prop="min" label="最小值" />
              <Field prop="max" label="最大值" />
              <Field v-if="'step' in item" prop="step" label="步长" :min="0.01" />
              <Field prop="value" label="当前值" />
            </template>
            <template v-if="item.items">
              <Field
                prop="items"
                :label="item.type === 'tree' ? '节点 · 两个空格表示下一级' : '项目 · 每行一项'"
                :area="5"
              />
              <ListSelection
                v-if="item.items.length > LONG_LIST"
                label="选中项"
                :items="item.items"
                :allow-none="['tree', 'menu', 'toolbar'].includes(item.type)"
              />
              <Field
                v-else
                prop="value"
                label="选中项"
                :options="choices(item.items, ['tree', 'menu', 'toolbar'].includes(item.type))"
              />
            </template>
            <template v-if="item.type === 'table'">
              <Field prop="columns" label="列标题 · 每行一列" :area="3" />
              <Field prop="rows" label="行数据 · 使用 | 分隔各列" :area="5" />
              <ListSelection
                v-if="item.rows.length > LONG_LIST"
                label="选中行"
                :items="item.rows"
                :allow-none="true"
              />
              <Field
                v-else
                prop="value"
                label="选中行"
                :options="
                  choices(
                    item.rows.map(row => row.join(' · ')),
                    true
                  )
                "
              />
            </template>
          </section>
          <section v-if="!isWindow" class="inspector-section">
            <h3>状态</h3>
            <Field prop="hidden" label="隐藏" />
            <Field prop="disabled" label="禁用" />
          </section>
          <section class="inspector-section">
            <h3>默认事件</h3>
            <button class="event-link" @click="s.editEvent(item)">
              <Zap :size="14" />
              {{ eventLabels[defaultEvent] }}
              <span class="spacer"></span>
              <span>{{ item.events[defaultEvent] ? '查看代码' : '添加事件' }}</span>
              <ChevronRight :size="13" />
            </button>
          </section>
        </template>
      </template>
      <template v-else>
        <section class="inspector-section">
          <h3>{{ item.name }}</h3>
          <div v-for="key in controls[item.type].events" :key="key" class="event-row">
            <button class="event-link" :data-event="key" @click="s.editEvent(item, key)">
              <span>{{ eventLabels[key] }}</span>
              <span class="spacer"></span>
              <component :is="item.events[key] ? CodeXml : Plus" :size="15" />
            </button>
            <div v-if="item.events[key]" class="handler-row">
              <button class="handler-name" :title="item.events[key]" @click="s.editEvent(item, key)">
                {{ item.events[key] }}
              </button>
              <button class="icon-button small" title="解除绑定，保留函数" @click="s.setBinding(key, '')">
                <Unlink :size="13" />
              </button>
            </div>
            <select
              v-else-if="handlers.length"
              :aria-label="eventLabels[key] + '绑定已有函数'"
              value=""
              @change="s.setBinding(key, $event.target.value)"
            >
              <option value="">选择已有函数</option>
              <option v-for="name in handlers" :key="name" :value="name">{{ name }}</option>
            </select>
          </div>
        </section>
      </template>
    </div>
  </aside>
</template>

<script setup>
import {computed, inject} from 'vue'
import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Check,
  ChevronRight,
  CodeXml,
  Copy,
  Plus,
  Trash2,
  Unlink,
  Zap
} from '@lucide/vue'
import {controls, eventLabels, ROOT} from '../../window/src/model.js'
import {functionsIn} from '../core/events.js'
import {typeIcons} from '../core/icons.js'
import {studioKey, themes} from '../core/studio.js'
import Field from './Field.vue'
import {LONG_LIST} from '../core/editing.js'
import ListSelection from './ListSelection.vue'
import ColorWell from './ColorWell.vue'

const s = inject(studioKey)
const item = computed(() => s.active)
const isWindow = computed(() => item.value.id === ROOT)
const parent = computed(() => s.get(item.value.parent))
const parents = computed(() => s.parentChoices(item.value).map(p => [p.id, p.name]))
const hasAppearance = computed(() =>
  ['button', 'label', 'input', 'textarea', 'picture', 'container', 'window'].includes(item.value.type)
)
const defaultEvent = computed(() => controls[item.value.type].events[0])
const handlers = computed(() => {
  try {
    return [...functionsIn(s.code)].filter(([, info]) => info.exported).map(([name]) => name)
  } catch {
    return []
  }
})
const alignments = [
  ['left', '左对齐', AlignHorizontalJustifyStart],
  ['center', '水平居中', AlignHorizontalJustifyCenter],
  ['right', '右对齐', AlignHorizontalJustifyEnd],
  ['top', '顶边对齐', AlignVerticalJustifyStart],
  ['middle', '垂直居中', AlignVerticalJustifyCenter],
  ['bottom', '底边对齐', AlignVerticalJustifyEnd]
]
const accents = ['#007aff', '#5856d6', '#af52de', '#ff375f', '#ff9500', '#30b357']
function choices(items, allowNone = false) {
  const values = items.map((name, index) => [index, name])
  return allowNone ? [[-1, '未选择'], ...values] : values
}
</script>
