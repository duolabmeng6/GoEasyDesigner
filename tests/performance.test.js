import test from 'node:test'
import assert from 'node:assert/strict'
import {computed, reactive, toRaw} from 'vue'
import {pinyin} from 'pinyin-pro'
import {expandedRows, rowRange, treeNodes} from '../window/src/rows.js'
import {
  ROOT,
  MAX_DEPTH,
  indexDesign,
  subtreeIds,
  makeControl,
  newWindow,
  validateDesign
} from '../window/src/model.js'
import {
  addControl,
  changeParent,
  collect,
  paste,
  reorder,
  snapshotHistory,
  setFrame
} from '../src/core/editing.js'
import {suggestions, ensureHandler, missingHandlers, searchKeys} from '../src/core/events.js'

test('可见范围在首尾和数据缩减时保留总高度，嵌套折叠保留原始下标', () => {
  for (const length of [0, 1, 20, 10000]) {
    for (const top of [-4, 0, 55, 13753, 300000]) {
      const {start, end, before, after} = rowRange(length, 30, 410, top)
      assert.ok(start >= 0 && end >= start && end <= length)
      assert.ok(end - start <= 27)
      assert.equal(before + (end - start) * 30 + after, length * 30)
      if (top >= 30 * length) assert.equal(end, length)
      if (top <= 0) assert.equal(start, 0)
    }
  }
  const tree = treeNodes(['文件', '  中文', '    目录', '  英文', '帮助', '  关于'])
  const expanded = (...ids) => expandedRows(tree, new Set(ids)).map(row => row.index)
  assert.deepEqual(expanded(0, 1), [0, 4, 5])
  assert.deepEqual(expanded(1, 4), [0, 1, 3, 4])
  assert.deepEqual(expanded(), [0, 1, 2, 3, 4, 5])
  assert.equal(tree[2].text, '目录')
  assert.equal(tree[2].depth, 2)
})

test('剪贴板不共享表格单元格、树节点和自定义字段', () => {
  const doc = reactive(newWindow())
  addControl(doc, 'table')
  addControl(doc, 'tree')
  doc.controls[0].extra = {a: [1, 2]}
  const clips = collect(
    doc,
    doc.controls.map(item => item.id)
  )
  paste(doc, clips)
  doc.controls[2].rows[0][0] = '修改'
  doc.controls[2].extra.a.pop()
  doc.controls[3].items[0] = '折叠'
  assert.equal(doc.controls[0].rows[0][0], '笔记本')
  assert.deepEqual(clips[0].extra.a, [1, 2])
  assert.deepEqual(doc.controls[0].extra.a, [1, 2])
  assert.equal(doc.controls[1].items[0], '项目')
  assert.equal(clips[1].items[0], '项目')
})

test('只有层级变更才重建索引，换父级、排序与反序子节点均保持正确', () => {
  const raw = newWindow()
  const group = addControl(raw, 'container')
  const first = addControl(raw, 'button')
  const second = addControl(raw, 'button')
  const design = reactive(raw)
  const tree = computed(() => indexDesign(design))
  const before = tree.value
  const item = before.byId.get(second.id)
  item.text = '改名'
  item.name = '发送'
  item.events.click = '发送消息'
  item.hidden = true
  setFrame(design, item, {x: 42}, tree.value)
  assert.equal(tree.value, before)
  changeParent(design, item, group.id, tree.value)
  assert.notEqual(tree.value, before)
  reorder(design, tree.value.byId.get(group.id), true)
  assert.deepEqual(
    tree.value.byParent.get(ROOT).map(item => item.id),
    [first.id, group.id]
  )
  assert.deepEqual([...subtreeIds(tree.value, [item.id, group.id])], [item.id, group.id])
  const nodes = collect(design, [group.id, item.id], tree.value)
  assert.deepEqual(
    nodes.map(item => item.id),
    [second.id, group.id]
  )
  const [copy] = paste(design, nodes)
  const [child] = tree.value.byParent.get(copy)
  assert.deepEqual(child.events, {})
  assert.equal(child.text, '改名')
  assert.equal(child.hidden, true)
  child.text = '只改副本'
  assert.equal(item.text, '改名')
  assert.equal(nodes[0].text, '改名')
  assert.equal(validateDesign(design), design)
})

test('批量粘贴填补命名空缺，超限和嵌套过深时保持原项目不变', () => {
  const design = newWindow()
  for (let i = 0; i < 1000; i++) design.controls.push(makeControl('button', '按钮' + (2 * i + 1), 0, 0))
  const all = collect(
    design,
    design.controls.map(item => item.id)
  )
  const ids = paste(design, all)
  assert.equal(ids.length, 1000)
  assert.equal(design.controls[1000].name, '按钮2')
  assert.equal(design.controls.at(-1).name, '按钮2000')
  validateDesign(design)
  const text = JSON.stringify(design)
  assert.throws(() => paste(design, [all[0]]), /最多容纳/)
  assert.equal(JSON.stringify(design), text)
  const deep = newWindow()
  let parent = ROOT
  for (let i = 0; i < MAX_DEPTH; i++) parent = addControl(deep, 'container', null, parent).id
  const start = JSON.stringify(deep)
  assert.throws(() => paste(deep, [all[0], {...all[1], parent}]), /层/)
  assert.equal(JSON.stringify(deep), start)
})

test('单项历史保留嵌套数据，合并输入不会覆盖异步保存点', () => {
  const design = reactive(newWindow())
  addControl(design, 'button')
  addControl(design, 'table')
  const [item, table] = design.controls
  const history = snapshotHistory(design)
  assert.equal(history.dirty, false)
  item.text = '第一版'
  history.commit(design, 'text', item)
  const finish = history.beginSave()
  item.text = '第二'
  history.commit(design, 'text', item)
  item.text = '第二版'
  history.commit(design, 'text', item)
  finish()
  assert.equal(history.dirty, true)
  const saved = history.step(-1)
  assert.equal(saved.controls[0].text, '第一版')
  assert.equal(history.dirty, false)
  saved.controls[1].rows[0][0] = '副本'
  assert.equal(history.step(1).controls[1].rows[0][0], '笔记本')
  const restored = history.step(-1)
  restored.controls[0].events.click = '发送'
  history.commit(restored, 'event', restored.controls[0])
  assert.equal(history.redoable, false)
  assert.equal(history.step(-1).controls[0].events.click, undefined)
  assert.equal(history.dirty, false)
  assert.equal(table.rows[0][0], '笔记本')
  item.text = '第一版'
  history.commit(design, 'text', item)
  assert.equal(history.dirty, false)
})

test('拼音索引响应改名、事件重绑、增删，保留中文词组、数字与混合标识符', () => {
  const doc = reactive(newWindow())
  addControl(doc, 'button')
  const labels = q => suggestions(doc, '', q).map(option => option.label)
  assert.deepEqual(labels('anniu1'), ['按钮1'])
  const item = doc.controls[0]
  item.name = '银行2开户ABC'
  item.events.click = '提交申请'
  assert.deepEqual(labels('anniu1'), [])
  assert.deepEqual(labels('yh2khabc'), ['银行2开户ABC'])
  assert.ok(labels('tjsq').includes('提交申请'))
  const cached = suggestions(doc, '组件.', 'yh')
  cached[0].label = '不应污染下一次查询'
  assert.deepEqual(labels('yinHang2'), ['银行2开户ABC'])
  item.events.click = '重新提交'
  assert.ok(!labels('tjsq').includes('提交申请'))
  delete item.events.click
  assert.ok(!labels('重新').includes('重新提交'))
  addControl(doc, 'button')
  assert.deepEqual(labels('an1'), ['按钮1'])
  doc.controls.pop()
  assert.deepEqual(labels('an1'), [])
  const plain = toRaw(doc)
  plain.controls[0].name = '新名称'
  assert.equal(suggestions(plain, '组件.', 'xmc')[0].label, '新名称')
  for (const word of ['重庆8银行1', '按钮12被单击', '处理XML2文件', '窗口_1', 'A汉字3a3B', '计数器０１']) {
    const {short, full} = searchKeys(word)
    const expected = pattern =>
      pinyin(word, {pattern, toneType: 'none', type: 'array', nonZh: 'consecutive'}).join('').toLowerCase()
    assert.equal(short, expected('first'))
    assert.equal(full, expected('pinyin'))
  }
})

test('定位已有函数的缓存不会掩盖语法错误、偏移变化或事件被删除', () => {
  const doc = newWindow()
  const button = addControl(doc, 'button')
  button.events.click = '问候'
  const code = 'export async function 问候() {}'
  const first = ensureHandler(code, button, 'click')
  assert.equal(ensureHandler(code, button, 'click').offset, first.offset)
  assert.throws(() => ensureHandler(code + '{', button, 'click'), SyntaxError)
  assert.equal(ensureHandler('// 注释\r\n' + code, button, 'click').offset, first.offset + 6)
  assert.deepEqual(missingHandlers(doc, code), [])
  assert.deepEqual(missingHandlers(doc, '// 无函数'), ['问候'])
})
