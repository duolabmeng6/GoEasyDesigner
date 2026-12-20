import assert from 'node:assert/strict'
import test from 'node:test'
import {addControl, snapshotHistory} from '../src/core/editing.js'
import {renameReferences} from '../src/core/references.js'
import {newWindow, validateDesign, copy, TAB_STRIP} from '../window/src/model.js'
import {changedLines, mergeCode, externalReview, mergeProject} from '../src/assistant/merge.js'
import {samplePlan} from '../src/assistant/recipes.js'
import {prepareChange, checkProject} from '../src/assistant/changes.js'
import {initialData} from '../desktop/projects.cjs'

test('合并两端的不同属性、事件、图层追加和互不相交的代码段', () => {
  const design = newWindow('文档')
  const item = addControl(design, 'button')
  const base = {design, code: 'export function 点击(){}\n// 保留此行\nexport function 双击(){}\n'}
  const local = copy(base),
    disk = copy(base)
  local.design.controls[0].text = '本地'
  local.design.controls[0].events.click = '点击'
  local.code = local.code.replace('点击(){}', '点击(){return 1}')
  disk.design.controls[0].x = 78
  disk.design.controls[0].events.doubleClick = '双击'
  disk.code = disk.code.replace('双击(){}', '双击(){return 2}')
  const a = addControl(local.design, 'input'),
    b = addControl(disk.design, 'label')
  const review = externalReview(base, local, disk, ['a', 'b'])
  assert.deepEqual(review.conflicts, [])
  assert.equal(
    review.after.code,
    'export function 点击(){return 1}\n// 保留此行\nexport function 双击(){return 2}\n'
  )
  assert.deepEqual(
    review.after.design.controls.map(n => n.id),
    [item.id, a.id, b.id]
  )
  assert.equal(review.after.design.controls[0].text, '本地')
  assert.equal(review.after.design.controls[0].x, 78)
  assert.deepEqual(review.after.design.controls[0].events, {click: '点击', doubleClick: '双击'})
  assert.equal(item.text, '按钮')
  assert.equal(local.design.controls.length, 2)
  assert.equal(disk.design.controls.length, 2)
  assert.equal(review.rows[0].kind, 'updated')
  assert.equal(review.rows[1].kind, 'added')
})

test('同一属性和同一代码段均提示选择来源，保留其他改动', () => {
  const base = {design: newWindow(), code: 'let 次数 = 0\n'}
  addControl(base.design, 'button')
  const local = copy(base),
    disk = copy(base)
  Object.assign(local.design.controls[0], {text: '加', x: 24})
  Object.assign(disk.design.controls[0], {text: '减', y: 48})
  local.code = 'let 次数 = 3\n'
  disk.code = 'let 次数 = 4\n'
  for (const side of ['local', 'disk']) {
    const result = mergeProject(base, local, disk, side)
    assert.deepEqual(result.conflicts, ['按钮1 · text', 'event.js'])
    assert.equal(result.replace, false)
    assert.equal(result.next.code, side === 'local' ? local.code : disk.code)
    assert.equal(result.next.design.controls[0].text, side === 'local' ? '加' : '减')
    assert.equal(result.next.design.controls[0].x, 24)
    assert.equal(result.next.design.controls[0].y, 48)
  }
})

test('删除与编辑、无效父级与重复命名不能静默覆盖任一侧', () => {
  const base = {design: newWindow(), code: ''}
  const parent = addControl(base.design, 'container')
  const local = copy(base),
    disk = copy(base)
  disk.design.controls = []
  local.design.controls[0].x = 32
  const kept = mergeProject(base, local, disk, 'local')
  assert.deepEqual(kept.conflicts, ['容器1'])
  assert.equal(kept.next.design.controls.length, 1)
  assert.equal(mergeProject(base, local, disk, 'disk').next.design.controls.length, 0)
  addControl(local.design, 'button', null, parent.id)
  const invalid = mergeProject(base, local, disk)
  assert.ok(invalid.replace && invalid.conflicts.length)
  assert.equal(invalid.next, disk)
  const empty = {design: newWindow(), code: ''}
  const left = copy(empty),
    right = copy(empty)
  addControl(left.design, 'button')
  addControl(right.design, 'button')
  assert.equal(mergeProject(empty, left, right).replace, true)
})

test('事件改动分段显示，合并保留 CRLF 和末行。冲突或大文件回退至人工核对', () => {
  const base = '甲\r\n乙\r\n丙\r\n丁'
  const a = '甲\r\n乙2\r\n丙\r\n丁'
  const b = '甲\r\n乙\r\n丙\r\n丁2'
  const result = mergeCode(base, a, b)
  assert.equal(result, '甲\r\n乙2\r\n丙\r\n丁2')
  assert.deepEqual(
    changedLines(base, result).map(p => [p.removed, p.start, p.end]),
    [
      [true, 2, 2],
      [false, 2, 2],
      [true, 4, 4],
      [false, 4, 4]
    ]
  )
  assert.equal(mergeCode(base, a, a), a)
  assert.equal(mergeCode(base, base + 'a', base + 'b'), undefined)
  assert.equal(mergeCode('', 'a', 'b'), undefined)
  const large = '甲'.repeat(1000001)
  assert.equal(mergeCode(large, large + 'a', large + 'b'), undefined)
  assert.equal(changedLines(large, large + 'c')[0].text.length, large.length)
})

test('按控件属性和事件冲突段分别选择，不丢弃冲突之外的任何一端', () => {
  const code = [1, 2, 3, 4, 5, 6, 7].map(n => '// 行' + n).join('\r\n')
  const base = {design: newWindow(), code}
  const item = addControl(base.design, 'button')
  const local = copy(base),
    disk = copy(base)
  Object.assign(local.design.controls[0], {text: '手动', x: 10})
  Object.assign(disk.design.controls[0], {text: '脚本', x: 20})
  local.code = code.replace(/行[137]/g, part => part + '本地')
  disk.code = code.replace(/行[357]/g, part => part + '外部')
  const review = decisions => externalReview(base, local, disk, [], decisions)
  const original = review()
  assert.equal(original.resolution, '')
  assert.equal(original.choices.length, 4)
  assert.deepEqual(
    original.choices.filter(c => c.key.startsWith('code:')).map(c => c.label),
    ['event.js · 原第 3 行起', 'event.js · 原第 7 行起']
  )
  const decisions = new Map()
  for (const choice of original.choices) {
    assert.equal(review(decisions).resolution, '')
    const keep = choice.label.endsWith('text') || choice.label.includes('第 3 行')
    decisions.set(choice.key, keep ? 'local' : 'disk')
  }
  const result = review(decisions)
  assert.equal(result.resolution, 'mixed')
  assert.deepEqual(result.after.design.controls[0], {...item, text: '手动', x: 20})
  assert.equal(
    result.after.code,
    '// 行1本地\r\n// 行2\r\n// 行3本地\r\n// 行4\r\n// 行5外部\r\n// 行6\r\n// 行7外部'
  )
})

test('长替换跨越多处编辑时整段选择，保留公共相同行和段外追加', () => {
  const base = '一\n二\n三\n四\n五\n六\n七\n'
  const local = '一\n大段\n六\n七\n仅本地'
  const disk = '仅外部\n一\n二甲\n三\n四乙\n五\n六\n七\n'
  let calls = 0
  const merged = mergeCode(base, local, disk, (a, b) => {
    assert.equal(a, '大段\n')
    assert.equal(b, '二甲\n三\n四乙\n五\n')
    calls++
    return b
  })
  assert.equal(calls, 1)
  assert.equal(merged, disk + '仅本地')
  const common = '一\n共同\n三\n四\n五\n六\n七\n'
  assert.equal(mergeCode(base, '前\n' + common, common + '后'), '前\n' + common + '后')
  const conflict = (a, b) => {
    assert.equal(a, '插入\n二\n')
    assert.equal(b, '')
    return a
  }
  assert.equal(mergeCode('一\n二\n', '一\n插入\n二\n', '一\n', conflict), '一\n插入\n二\n')
})

test('方案可以只改代码，撤销和重做都携带原版本且后续编辑不会合并到方案里', () => {
  const doc = newWindow()
  const history = snapshotHistory(doc)
  const code = {before: '旧', after: '新'}
  history.commit(doc, undefined, undefined, code)
  assert.deepEqual(history.transition(-1), {from: '新', to: '旧'})
  assert.equal(history.dirty, false)
  const item = addControl(doc, 'button')
  history.commit(doc, '移动')
  item.x++
  history.commit(doc, '移动')
  assert.equal(history.transition(-1), undefined)
  assert.equal(history.step(-1).controls.length, 0)
  assert.deepEqual(history.transition(-1), {from: '新', to: '旧'})
  history.step(-1)
  assert.equal(history.transition(-1), undefined)
  assert.deepEqual(history.transition(1), {from: '旧', to: '新'})
  history.step(1)
  history.setSaved(doc)
  assert.equal(history.dirty, true)
  history.step(1)
  assert.equal(history.dirty, false)
})

test('点击添加在当前页面上找空位，拖放保持显式坐标', () => {
  const design = newWindow()
  const items = Array.from({length: 12}, () => addControl(design, 'button'))
  for (const [i, a] of items.entries()) {
    for (const b of items.slice(i + 1))
      assert.ok(
        a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
      )
  }
  const drag = addControl(design, 'button', {x: items[0].x, y: items[0].y})
  assert.equal(drag.x, items[0].x)
  assert.equal(drag.y, items[0].y)
  const tabs = addControl(design, 'tabs')
  const first = addControl(design, 'button', null, tabs.id)
  tabs.value = 1
  const second = addControl(design, 'button', null, tabs.id)
  assert.ok(first.y >= TAB_STRIP)
  assert.equal(first.y, second.y)
  assert.equal(first.x, second.x)
  validateDesign(design)
})

test('按语法树同步直接组件引用。忽略字符串、注释、相似名称和有歧义的作用域', () => {
  const line = "import {组件} from './api.js'\r\n"
  const code =
    line +
    [
      "const x = '组件.按钮1'",
      '// 组件.按钮1',
      '组件.按钮1.文本 = 组件.按钮10.文本',
      "组件['按钮1'].文本 = 组件?.按钮1.文本"
    ].join('\r\n')
  const result = renameReferences(code, '按钮1', '问候按钮')
  assert.equal(result.count, 3)
  assert.equal(
    result.code,
    code
      .replace('组件.按钮1.文本', '组件.问候按钮.文本')
      .replace("['按钮1']", "['问候按钮']")
      .replace('?.按钮1', '?.问候按钮')
  )
  for (const unsafe of ['组件[i]', 'function f(组件){return 组件.按钮1}', 'const {按钮1}=组件', '(() => {']) {
    const src = code + '\r\n' + unsafe
    assert.deepEqual(renameReferences(src, '按钮1', '问候按钮'), {code: src, count: 0, manual: true})
  }
})

test('所有本地方案可叠加于三种模板，支持窄窗口并保留原有函数', async () => {
  for (const name of ['hello', 'gallery', 'blank', 'ledger']) {
    const source = await initialData(name)
    const previous = copy(source)
    let step = source
    for (const kind of ['counter', 'counter', 'form']) {
      step = await prepareChange(step, await samplePlan(step, kind))
      checkProject(step)
    }
    assert.ok(step.code.startsWith(source.code))
    assert.deepEqual(source, previous)
  }
  const small = await initialData('blank')
  Object.assign(small.design.window, {width: 280, height: 180})
  const item = addControl(small.design, 'button')
  const bound = await prepareChange(small, await samplePlan(small, 'greet', item.id))
  assert.match(bound.code, /祖国 你好/)
  await assert.rejects(samplePlan(bound, 'greet', item.id), /尚未绑定/)
  const form = await prepareChange(bound, await samplePlan(bound, 'form'))
  assert.ok(form.design.window.width >= 356)
})

test('星夜案例只对应原始问候卡片，保留旧事件并可清零', async () => {
  const {matchesNightExample} = await import('../src/assistant/recipes.js')
  const source = await initialData('hello')
  const raw = await samplePlan(source, 'night')
  assert.equal(await matchesNightExample(source), true)
  const night = await prepareChange(source, raw)
  const button = night.design.controls.find(n => n.name === '清零按钮')
  assert.equal(button.events.click, '清零按钮被单击')
  assert.ok(night.code.startsWith(source.code))
  assert.ok(night.code.includes('次数 = 0'))
  assert.equal(await matchesNightExample(night), false)
  source.code += '\n// 草稿'
  assert.equal(await matchesNightExample(source), false)
  await assert.rejects(prepareChange(source, raw), /版本/)
})
