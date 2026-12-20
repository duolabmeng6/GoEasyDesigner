import test from 'node:test'
import assert from 'node:assert/strict'
import {typeIcons} from '../src/core/icons.js'
import {propertyOptions, propertyLabels} from '../src/core/properties.js'
import {
  ROOT,
  MAX_DEPTH,
  absolutePosition,
  children,
  controls,
  groups,
  makeControl,
  newWindow,
  validateDesign,
  visibleOnPage,
  copy,
  getControl
} from '../window/src/model.js'
import {
  addControl,
  changeParent,
  collect,
  paste,
  reorder,
  setFrame,
  snapCoordinate,
  snapshotHistory
} from '../src/core/editing.js'

test('属性面板和改动审阅共用中文选项，默认值与原类型一致', () => {
  const design = newWindow()
  for (const type of Object.keys(controls)) {
    const item = type === ROOT ? design.window : makeControl(type, '示例', 0, 0)
    for (const [key, value] of Object.entries(item)) {
      if (key !== 'id') assert.match(propertyLabels[key], /\p{Script=Han}/u, type + ' 缺少属性名称 ' + key)
      const options = propertyOptions[key]
      if (!options) continue
      assert.ok(
        options.some(([id]) => id === value),
        type + ' 默认值不在选项中 ' + key
      )
      for (const [id, label] of options) {
        assert.equal(typeof id, typeof value)
        assert.match(label, /\p{Script=Han}/u)
      }
    }
  }
})

test('控件库与文档类型一致，所有默认控件可序列化并重开', () => {
  const design = newWindow('测试窗口')
  const types = groups.flatMap(group => group.types)
  assert.deepEqual([...types, ROOT].sort(), Object.keys(controls).sort(), '每种控件应在控件库中出现一次')
  for (const type of Object.keys(controls)) assert.ok(typeIcons[type], '请为 ' + type + ' 提供图层图标')
  for (const type of types) addControl(design, type)
  assert.deepEqual(validateDesign(copy(design)), design)
  assert.equal(new Set(design.controls.map(node => node.id)).size, types.length)
  assert.equal(addControl(design, 'button').name, '按钮2')
  assert.throws(() => makeControl('constructor', '外部', 0, 0), /未知控件/)
})

test('列表与事件使用各自实例值，不污染下一次创建的控件', () => {
  const design = newWindow()
  const first = addControl(design, 'tabs')
  first.items[0] = '第一组'
  first.events.change = '改变'
  const second = addControl(design, 'tabs')
  assert.deepEqual(second.items, ['概览', '详情'])
  assert.deepEqual(second.events, {})
})

test('版本、名称、坐标、展示属性和事件输入受限制', () => {
  const valid = newWindow()
  addControl(valid, 'button')
  const invalid = [
    doc => {
      doc.format = 'other'
    },
    doc => {
      doc.version++
    },
    doc => {
      doc.window.text = ''
    },
    doc => {
      doc.window.width = 1
    },
    doc => {
      doc.window.accent = 'url(file)'
    },
    doc => {
      doc.window.theme = 'day'
    },
    doc => {
      doc.controls[0].variant = 'loading'
    },
    doc => {
      doc.controls[0].disabled = 1
    },
    doc => {
      doc.controls[0].x = -1
    },
    doc => {
      doc.controls[0].width = 1000
    },
    doc => {
      doc.controls[0].name = '不能 含空格'
    },
    doc => {
      doc.controls[0].name = doc.window.name
    },
    doc => {
      doc.controls[0].events.input = '非法输入事件'
    },
    doc => {
      doc.controls[0].events.click = 'alert()'
    },
    doc => {
      doc.controls[0].id = ROOT
    },
    doc => {
      doc.controls[0].parent = '不存在'
    },
    doc => {
      doc.controls[0].page = 1
    },
    doc => {
      doc.controls[0].type = '__proto__'
    }
  ]
  for (const edit of invalid) {
    const doc = copy(valid)
    edit(doc)
    assert.throws(() => validateDesign(doc), String(edit))
  }
})

test('拒绝无效表格、步长、数值与越界选中项', () => {
  const doc = newWindow()
  const table = addControl(doc, 'table')
  table.value = 2
  table.rows = []
  assert.throws(() => validateDesign(doc), /选中项/)
  table.value = -1
  table.rows = [[42]]
  assert.throws(() => validateDesign(doc), /数据格式/)
  table.rows = []
  const slider = addControl(doc, 'slider')
  slider.step = 0
  assert.throws(() => validateDesign(doc), /步长/)
  slider.step = 1
  slider.value = Infinity
  assert.throws(() => validateDesign(doc), /属性/)
  slider.value = 20
  assert.equal(validateDesign(doc), doc)
})

test('嵌套容器使用相对坐标，切换父级尽可能保持绝对位置', () => {
  const doc = newWindow()
  const group = addControl(doc, 'container', {x: 70, y: 90})
  const button = addControl(doc, 'button', {x: 86, y: 130})
  changeParent(doc, button, group.id)
  assert.deepEqual([button.x, button.y], [16, 40])
  setFrame(doc, group, {x: 130, y: 115})
  assert.deepEqual(absolutePosition(doc, button), {x: 146, y: 155})
  changeParent(doc, button, ROOT)
  assert.deepEqual([button.x, button.y], [146, 155])
  setFrame(doc, button, {x: 900, y: -4})
  assert.equal(button.x + button.width, doc.window.width)
  assert.equal(button.y, 0)
  assert.equal(validateDesign(doc), doc)
})

test('选项卡内新增、收缩父级、切页与反向嵌套', () => {
  const doc = newWindow()
  const group = addControl(doc, 'container')
  const tabs = addControl(doc, 'tabs', null, group.id)
  tabs.value = 1
  const input = addControl(doc, 'input', {x: 0, y: 0}, tabs.id)
  assert.equal(input.y, 38)
  assert.equal(input.page, 1)
  assert.ok(visibleOnPage(input, tabs))
  tabs.value = 0
  assert.equal(visibleOnPage(input, tabs), false)
  setFrame(doc, group, {width: 112, height: 56})
  assert.ok(input.width <= tabs.width && input.y + input.height <= tabs.height)
  assert.equal(validateDesign(doc), doc)
  assert.throws(() => changeParent(doc, group, tabs.id), /子级/)
  group.parent = group.id
  group.x = group.y = 0
  assert.throws(() => validateDesign(doc), /循环/)
})

test('超过最大层级时编辑器也拒绝创建，原设计仍可保存', () => {
  const doc = newWindow()
  let parent = ROOT
  for (let i = 0; i < MAX_DEPTH; i++) parent = addControl(doc, 'container', null, parent).id
  assert.throws(() => addControl(doc, 'button', null, parent), /层/)
  assert.equal(validateDesign(doc), doc)
})

test('复制容器重建标识和父级、解除副本事件，不依赖数组中父子顺序', () => {
  const doc = newWindow()
  const group = addControl(doc, 'container')
  const button = addControl(doc, 'button', null, group.id)
  button.events.click = '执行'
  reorder(doc, group, true)
  const nodes = collect(doc, [group.id])
  assert.equal(nodes.length, 2)
  assert.equal(nodes[0].id, button.id)
  const [duplicate] = paste(doc, nodes)
  assert.notEqual(duplicate, group.id)
  assert.equal(getControl(doc, duplicate).name, '容器2')
  const [newButton] = children(doc, duplicate)
  assert.notEqual(newButton.id, button.id)
  assert.deepEqual(newButton.events, {})
  assert.equal(button.events.click, '执行')
  assert.equal(validateDesign(doc), doc)
})

test('对齐最近的边或中点，远离阈值时保留原位置', () => {
  assert.deepEqual(snapCoordinate(22, 18, [30, 40, 80], 4), {value: 22, guide: 40})
  assert.deepEqual(snapCoordinate(23, 16, [30, 42, 0], 4), {value: 22, guide: 30})
  assert.deepEqual(snapCoordinate(8, 5, [0, 18], 3), {value: 8, guide: null})
})

test('设计历史合并连续输入，撤销后新操作会清除重做分支', () => {
  const doc = newWindow()
  const history = snapshotHistory(doc, 3)
  doc.window.text = '一'
  history.commit(doc, 'title')
  doc.window.text = '一起'
  history.commit(doc, 'title')
  addControl(doc, 'button')
  history.commit(doc)
  const previous = history.step(-1)
  assert.equal(previous.window.text, '一起')
  assert.equal(previous.controls.length, 0)
  assert.ok(history.redoable)
  assert.equal(history.step(-1).window.text, '新窗口')
  assert.equal(history.undoable, false)
  history.commit(previous)
  assert.equal(history.redoable, false)
})
