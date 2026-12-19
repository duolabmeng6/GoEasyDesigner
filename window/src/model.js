// The designer, the Electron host and every generated window use this schema.
export const FORMAT = 'electron-designer'
export const VERSION = 1
export const ROOT = 'window'
export const MAX_CONTROLS = 2000
export const MAX_DEPTH = 32
export const TAB_STRIP = 38

export const eventLabels = {
  click: '被单击',
  doubleClick: '被双击',
  change: '值改变',
  input: '输入内容',
  submit: '按下回车',
  focus: '获得焦点',
  blur: '失去焦点',
  select: '选中项改变',
  load: '创建完毕',
  close: '即将关闭'
}
const click = ['click', 'doubleClick']
const change = ['change', 'click']
const input = ['input', 'change', 'submit', 'focus', 'blur']
const select = ['select', 'click']
const options = ['选项一', '选项二', '选项三']

function define(label, width, height, events, defaults = {}, minWidth = 24, minHeight = 20) {
  return {label, width, height, events, defaults, minWidth, minHeight}
}

export const controls = {
  window: define(
    '窗口',
    600,
    420,
    ['load', 'close'],
    {
      text: '新窗口',
      theme: 'system',
      accent: '#007aff',
      background: '',
      resizable: true
    },
    280,
    180
  ),
  button: define('按钮', 112, 32, click, {text: '按钮', variant: 'primary', icon: ''}, 44, 24),
  label: define(
    '标签',
    120,
    26,
    click,
    {text: '标签', size: 14, weight: 400, color: '', align: 'left'},
    20,
    16
  ),
  input: define('输入框', 200, 32, input, {text: '', placeholder: '请输入内容', password: false}, 50, 24),
  textarea: define(
    '多行文本',
    220,
    98,
    input.filter(name => name !== 'submit'),
    {text: '', placeholder: '请输入内容'},
    72,
    42
  ),
  checkbox: define('复选框', 118, 28, change, {text: '复选框', checked: true}, 22),
  radio: define('单选框', 118, 28, change, {text: '单选框', group: '选择组1', checked: false}, 22),
  toggle: define('开关', 48, 28, change, {text: '', checked: true}, 38, 22),
  select: define('下拉框', 154, 32, change, {items: options, value: 0}, 60, 24),
  slider: define('滑块', 184, 28, ['change', 'input'], {value: 50, min: 0, max: 100, step: 1}, 50, 18),
  progress: define('进度条', 184, 20, click, {value: 65, min: 0, max: 100}, 44, 8),
  segmented: define('分段控件', 234, 32, change, {items: ['日', '周', '月'], value: 1}, 72, 24),
  menu: define('菜单', 116, 32, select, {text: '操作', items: ['新建', '共享', '收藏'], value: -1}, 48, 24),
  toolbar: define('工具栏', 318, 42, select, {items: ['新增', '编辑', '分享', '删除'], value: -1}, 80, 28),
  container: define('容器', 286, 162, click, {background: '', radius: 12, border: true}, 60, 40),
  tabs: define('选项卡', 330, 188, change, {items: ['概览', '详情'], value: 0}, 120, 76),
  table: define(
    '表格',
    336,
    168,
    select,
    {
      columns: ['名称', '类别', '数量'],
      rows: [
        ['笔记本', '文具', '2'],
        ['马克杯', '生活', '1'],
        ['文件夹', '办公', '5']
      ],
      value: -1
    },
    120,
    72
  ),
  tree: define(
    '树形框',
    212,
    172,
    select,
    {items: ['项目', '  窗口', '    主窗口', '  资源', '  文档'], value: -1},
    100,
    70
  ),
  picture: define('插图', 268, 116, click, {art: 'morning', radius: 10}, 36, 28)
}

export const groups = [
  {
    name: '基础控件',
    types: [
      'button',
      'label',
      'input',
      'textarea',
      'checkbox',
      'radio',
      'toggle',
      'select',
      'slider',
      'progress',
      'segmented',
      'picture'
    ]
  },
  {name: '布局与导航', types: ['container', 'tabs', 'menu', 'toolbar']},
  {name: '数据展示', types: ['table', 'tree']}
]

export const isParent = type => ['window', 'container', 'tabs'].includes(type)
export const isIdentifier = value =>
  typeof value === 'string' && /^[$_\p{ID_Start}][$_\u200c\u200d\p{ID_Continue}]*$/u.test(value)
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
export const copy = value => JSON.parse(JSON.stringify(value))

export function newWindow(text = '新窗口') {
  const {width, height, defaults} = controls.window
  return {
    format: FORMAT,
    version: VERSION,
    window: {id: ROOT, name: '主窗口', type: ROOT, width, height, ...defaults, text, events: {}},
    controls: []
  }
}

export function makeControl(type, name, x, y, parent = ROOT, page = 0) {
  const spec = controls[type]
  if (!Object.hasOwn(controls, type) || type === ROOT) throw new Error('未知控件')
  return {
    id: crypto.randomUUID(),
    type,
    name,
    parent,
    page,
    x: Math.round(x),
    y: Math.round(y),
    width: spec.width,
    height: spec.height,
    disabled: false,
    hidden: false,
    ...copy(spec.defaults),
    events: {}
  }
}

// Keep indexes outside the serialized design. A Vue computed can track just the
// hierarchy; changing text, frames, visibility or events does not rebuild it.
export function indexDesign(design) {
  const byId = new Map([[ROOT, design.window]])
  const byParent = new Map()
  const parents = [design.window]
  for (const item of design.controls) {
    byId.set(item.id, item)
    let siblings = byParent.get(item.parent)
    if (!siblings) byParent.set(item.parent, (siblings = []))
    siblings.push(item)
    if (isParent(item.type)) parents.push(item)
  }
  return {byId, byParent, parents}
}

// Reuse the occupied names and next free suffix throughout a paste operation.
export function nameAllocator(design) {
  const names = new Set([design.window.name, ...design.controls.map(item => item.name)])
  const next = new Map()
  return type => {
    const base = controls[type].label
    let i = next.get(base) ?? 1
    while (names.has(base + i)) i++
    const name = base + i
    next.set(base, i + 1)
    names.add(name)
    return name
  }
}

export function nextName(design, type) {
  return nameAllocator(design)(type)
}

export function getControl(design, id) {
  return id === ROOT ? design.window : design.controls.find(item => item.id === id)
}

export function children(design, parent, page = null) {
  return design.controls.filter(item => item.parent === parent && (page === null || item.page === page))
}

// Coordinates are local to the parent, including the tab strip.
export function absolutePosition(design, item, index) {
  let x = 0,
    y = 0
  let current = item
  while (current && current.id !== ROOT) {
    x += current.x
    y += current.y
    current = index ? index.byId.get(current.parent) : getControl(design, current.parent)
  }
  return {x, y}
}

// Set iteration also visits newly added IDs, once each, even when several
// selected roots share descendants. Never mutate the index's sibling lists.
export function subtreeIds(index, roots) {
  const ids = new Set(roots)
  for (const current of ids) {
    const list = index.byParent.get(current)
    if (list) for (const item of list) ids.add(item.id)
  }
  return ids
}

export function visibleOnPage(item, parent) {
  return parent.type !== 'tabs' || parent.value === item.page
}

export function controlBounds(item, parent) {
  const spec = controls[item.type]
  const top = parent.type === 'tabs' ? Math.min(TAB_STRIP, parent.height - 1) : 0
  return {
    minWidth: Math.min(parent.width, spec.minWidth),
    minHeight: Math.min(parent.height - top, spec.minHeight),
    top,
    right: parent.width,
    bottom: parent.height
  }
}

export function constrain(item, parent) {
  const {minWidth, minHeight, top, right, bottom} = controlBounds(item, parent)
  item.width = clamp(Math.round(item.width), minWidth, right)
  item.height = clamp(Math.round(item.height), minHeight, bottom - top)
  item.x = clamp(Math.round(item.x), 0, right - item.width)
  item.y = clamp(Math.round(item.y), top, bottom - item.height)
}

const choices = {
  theme: ['system', 'light', 'dark'],
  variant: ['primary', 'secondary', 'plain', 'destructive'],
  icon: ['', 'send', 'plus', 'check', 'heart', 'star', 'share'],
  align: ['left', 'center', 'right'],
  weight: [400, 500, 600, 700],
  art: ['morning', 'night', 'forest']
}

function validateProperties(item, spec, fail) {
  for (const [key, value] of Object.entries(spec.defaults)) {
    const actual = item[key]
    if (Array.isArray(value)) {
      if (!Array.isArray(actual) || (!actual.length && key !== 'rows')) fail(item.name + ' 的列表无效')
      const text = part => typeof part === 'string'
      const ok =
        key === 'rows' ? actual.every(row => Array.isArray(row) && row.every(text)) : actual.every(text)
      if (!ok) fail(item.name + ' 的数据格式有误')
    } else if (typeof actual !== typeof value || (typeof value === 'number' && !Number.isFinite(actual))) {
      fail(item.name + ' 的属性 ' + key + ' 无效')
    }
    if (choices[key] && !choices[key].includes(actual)) fail(item.name + ' 的属性 ' + key + ' 超出可选范围')
    if (
      ['accent', 'color', 'background'].includes(key) &&
      (actual || key === 'accent') &&
      !/^#[0-9a-f]{6}$/i.test(actual)
    ) {
      fail(item.name + ' 的颜色无效')
    }
  }
  if ('min' in spec.defaults && (item.max <= item.min || item.value < item.min || item.value > item.max))
    fail(item.name + ' 的数值范围无效')
  if (item.type === 'slider' && item.step <= 0) fail('滑块步长必须大于零')
  if (item.type === 'label' && (item.size < 9 || item.size > 120)) fail('标签字号超出可选范围')
  if ('radius' in spec.defaults && (item.radius < 0 || item.radius > 100)) fail('圆角超出可选范围')
  if ('items' in spec.defaults || 'rows' in spec.defaults) {
    const min = ['menu', 'toolbar', 'tree', 'table'].includes(item.type) ? -1 : 0
    const count = item.type === 'table' ? item.rows.length : item.items.length
    if (!Number.isInteger(item.value) || item.value < min || item.value >= count)
      fail(item.name + ' 的选中项无效')
  }
}

// Reject malformed data before changing the open project or starting a renderer.
export function validateDesign(doc) {
  const fail = message => {
    throw new Error(message)
  }
  if (doc?.format !== FORMAT || doc.version !== VERSION) fail('请选择 ElectronDesigner 版本 1 的 design.json')
  if (doc.window?.id !== ROOT || doc.window.type !== ROOT || !Array.isArray(doc.controls))
    fail('窗口数据不完整')
  if (doc.controls.length > MAX_CONTROLS) fail('控件数量超过 ' + MAX_CONTROLS)
  const nodes = new Map()
  const names = new Set()
  for (const item of [doc.window, ...doc.controls]) {
    if (
      !item ||
      typeof item.type !== 'string' ||
      !Object.hasOwn(controls, item.type) ||
      typeof item.id !== 'string' ||
      !item.id ||
      nodes.has(item.id) ||
      (item !== doc.window && item.type === ROOT)
    )
      fail('控件类型或标识无效')
    const spec = controls[item.type]
    if (!isIdentifier(item.name) || names.has(item.name)) fail('控件名称无效或重复')
    if (![item.width, item.height].every(n => Number.isInteger(n) && n > 0 && n <= 8192))
      fail(item.name + ' 的尺寸无效')
    if (item !== doc.window) {
      if (![item.x, item.y, item.page].every(Number.isInteger) || item.x < 0 || item.y < 0 || item.page < 0)
        fail(item.name + ' 的位置无效')
      if (typeof item.hidden !== 'boolean' || typeof item.disabled !== 'boolean')
        fail(item.name + ' 的状态无效')
    } else if (
      item.width < spec.minWidth ||
      item.height < spec.minHeight ||
      item.width > 4096 ||
      item.height > 4096
    ) {
      fail('窗口尺寸应在 280 × 180 至 4096 × 4096 之间')
    }
    if (!item.events || typeof item.events !== 'object' || Array.isArray(item.events))
      fail(item.name + ' 的事件数据无效')
    for (const [event, handler] of Object.entries(item.events)) {
      if (!spec.events.includes(event) || !isIdentifier(handler)) fail(item.name + ' 的事件绑定无效')
    }
    validateProperties(item, spec, fail)
    nodes.set(item.id, item)
    names.add(item.name)
  }
  if (!doc.window.text.trim()) fail('窗口标题不能为空')
  for (const item of doc.controls) {
    const parent = nodes.get(item.parent)
    if (!parent || !isParent(parent.type)) fail(item.name + ' 的父容器不存在')
    if (parent.type === 'tabs' ? item.page >= parent.items.length : item.page !== 0)
      fail(item.name + ' 所在的选项卡不存在')
    const {top, right, bottom} = controlBounds(item, parent)
    if (item.y < top || item.x + item.width > right || item.y + item.height > bottom)
      fail(item.name + ' 超出父容器的可用区域')
    let depth = 0
    for (let current = item; current && current !== doc.window; current = nodes.get(current.parent)) {
      if (++depth > MAX_DEPTH) fail('容器循环嵌套或层级超过 ' + MAX_DEPTH)
    }
  }
  return doc
}
